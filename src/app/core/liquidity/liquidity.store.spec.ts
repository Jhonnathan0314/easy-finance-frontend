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

  describe('isMethodForeign (EF-09 D4)', () => {
    const link = (account: number, from = '2026-01-01', to: string | null = null) => [{ id: 1, financialAccountId: account, effectiveFrom: from, effectiveTo: to, status: 'ACTIVE', backdated: false, createdAt: '' }];

    it('MEMBER: foreign or ownerless accounts are blocked; own, unlinked and unknown methods are allowed', () => {
      const { store } = setup({ role: 'ACCOUNT_MEMBER' });
      store.financialAccounts.set(allAccounts);
      store.methodLinks.set({ 1: link(11), 2: link(14), 3: link(15), 4: [], 5: link(15, '2026-06-01', '2026-06-30') });
      expect(store.isMethodForeign(1, '2026-12-10')).toBeTrue();
      expect(store.isMethodForeign(2, '2026-12-10')).toBeTrue();
      expect(store.isMethodForeign(3, '2026-12-10')).toBeFalse();
      expect(store.isMethodForeign(4, '2026-12-10')).toBeFalse();
      expect(store.isMethodForeign(99, '2026-12-10')).toBeFalse();
      expect(store.isMethodForeign(null, '2026-12-10')).toBeFalse();
      // vínculo vigente a la fecha: antes de que empiece o después de que termine no hay cuenta
      expect(store.isMethodForeign(1, '2025-12-31')).toBeFalse();
      expect(store.isMethodForeign(5, '2026-12-10')).toBeFalse();
    });

    it('ADMIN is never restricted and does not load link data', () => {
      const { store, api } = setup();
      store.financialAccounts.set(allAccounts);
      store.methodLinks.set({ 1: link(11) });
      expect(store.isMethodForeign(1, '2026-12-10')).toBeFalse();
      store.loadMethodAccess(1, [1]);
      expect(api.getPaymentMethodLinkHistory).not.toHaveBeenCalled();
    });

    it('loads the accounts and link history once for the same methods (MEMBER)', () => {
      const { store, api } = setup({ role: 'ACCOUNT_MEMBER' });
      api.listFinancialAccounts.and.returnValue(of(allAccounts));
      api.getPaymentMethodLinkHistory.and.returnValue(of(link(11)));
      store.loadMethodAccess(1, [101, 102]);
      store.loadMethodAccess(1, [102, 101]);
      expect(api.getPaymentMethodLinkHistory).toHaveBeenCalledTimes(2);
      expect(store.isMethodForeign(101, '2026-12-10')).toBeTrue();
    });
  });
});
