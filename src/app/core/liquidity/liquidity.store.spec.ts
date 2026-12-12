import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { allAccounts, liquidityProviders, liquidityView } from '../../features/liquidity/liquidity.fixtures';
import { LiquidityStore } from './liquidity.store';

describe('LiquidityStore (EF-08)', () => {
  function setup(options: Parameters<typeof liquidityProviders>[0] = {}) {
    const ctx = liquidityProviders(options);
    TestBed.configureTestingModule({ providers: [LiquidityStore, ...ctx.providers] });
    return { store: TestBed.inject(LiquidityStore), api: ctx.api };
  }

  it('ADMIN of an ACTIVE account can write; MEMBER and archived cannot', () => {
    expect(setup().store.canWrite()).toBeTrue();
    TestBed.resetTestingModule();
    expect(setup({ role: 'ACCOUNT_MEMBER' }).store.canWrite()).toBeFalse();
    TestBed.resetTestingModule();
    const archived = setup({ archived: true }).store;
    expect(archived.canWrite()).toBeFalse();
    expect(archived.canCreateTransfers()).toBeFalse();
  });

  it('MEMBER only transfers between own accounts; ADMIN between any', () => {
    const { store } = setup({ role: 'ACCOUNT_MEMBER' });
    store.financialAccounts.set(allAccounts);
    expect(store.transferableAccounts().map((a) => a.id)).toEqual([15, 16]);
    expect(store.canTransfer(store.accountById(15), store.accountById(16))).toBeTrue();
    expect(store.canTransfer(store.accountById(15), store.accountById(11))).toBeFalse();
    TestBed.resetTestingModule();
    const admin = setup().store;
    admin.financialAccounts.set(allAccounts);
    expect(admin.transferableAccounts().length).toBe(allAccounts.length);
    expect(admin.canTransfer(admin.accountById(11), admin.accountById(15))).toBeTrue();
  });

  it('keeps credit cards out of the active liquid accounts list', () => {
    const { store } = setup();
    store.financialAccounts.set(allAccounts);
    expect(store.activeLiquidAccounts().some((a) => a.kind === 'CREDIT_CARD')).toBeFalse();
    expect(store.activeFinancialAccounts().some((a) => a.kind === 'CREDIT_CARD')).toBeTrue();
  });

  it('loads liquidity and exposes load errors with consistent loading flag', () => {
    const { store, api } = setup();
    api.getLiquidity.and.returnValue(of(liquidityView));
    store.loadLiquidity(1, { view: 'FAMILY', asOf: '2026-12-10' }).subscribe();
    expect(store.liquidity()).toEqual(liquidityView);
    expect(store.isLoading()).toBeFalse();

    const error = { status: 500 };
    api.getLiquidity.and.returnValue(throwError(() => error));
    let received: unknown;
    store.loadLiquidity(1, {}).subscribe({ error: (e) => (received = e) });
    expect(received).toBe(error);
    expect(store.loadError()).toBe(error);
    expect(store.liquidity()).toBeNull();
    expect(store.isLoading()).toBeFalse();
  });

  it('creates and updates financial accounts, rethrowing write errors unchanged', () => {
    const { store, api } = setup();
    store.financialAccounts.set([allAccounts[0]]);
    api.createFinancialAccount.and.returnValue(of(allAccounts[1]));
    store.createFinancialAccount(1, { name: 'Efectivo', kind: 'CASH' }).subscribe();
    expect(store.financialAccounts().length).toBe(2);
    api.updateFinancialAccount.and.returnValue(of({ ...allAccounts[0], name: 'Nuevo' }));
    store.updateFinancialAccount(1, 11, { name: 'Nuevo' }).subscribe();
    expect(store.accountById(11)?.name).toBe('Nuevo');
    const error = { status: 422, error: { code: 'FINANCIAL_ACCOUNT_HAS_BALANCE' } };
    api.updateFinancialAccount.and.returnValue(throwError(() => error));
    let received: unknown;
    store.updateFinancialAccount(1, 11, { status: 'INACTIVE' }).subscribe({ error: (e) => (received = e) });
    expect(received).toBe(error);
    expect(store.isSaving()).toBeFalse();
  });
});
