import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { fund, fundsProviders } from '../../features/funds/funds.fixtures';
import { allAccounts } from '../../features/liquidity/liquidity.fixtures';
import { FundsStore } from './funds.store';

describe('FundsStore (EF-10)', () => {
  function setup(options: Parameters<typeof fundsProviders>[0] = {}) {
    const ctx = fundsProviders(options);
    TestBed.configureTestingModule({ providers: [FundsStore, ...ctx.providers] });
    return { store: TestBed.inject(FundsStore), ...ctx };
  }

  it('ADMIN creates both scopes; MEMBER only individual; archived accounts nothing', () => {
    const admin = setup().store;
    expect(admin.canCreateFamily()).toBeTrue();
    expect(admin.canCreateIndividual()).toBeTrue();
    TestBed.resetTestingModule();
    const member = setup({ role: 'ACCOUNT_MEMBER' }).store;
    expect(member.canCreateFamily()).toBeFalse();
    expect(member.canCreateIndividual()).toBeTrue();
    TestBed.resetTestingModule();
    const archived = setup({ archived: true }).store;
    expect(archived.canCreateAny()).toBeFalse();
    expect(archived.archived()).toBeTrue();
  });

  it('MEMBER only manages own individual funds', () => {
    const { store } = setup({ role: 'ACCOUNT_MEMBER' });
    expect(store.canManage(fund({ scope: 'INDIVIDUAL', ownerParticipantId: 9 }))).toBeTrue();
    expect(store.canManage(fund({ scope: 'FAMILY' }))).toBeFalse();
  });

  it('holdable accounts: ADMIN all active liquid ones; MEMBER only own; never credit cards', () => {
    const { store } = setup();
    store.financialAccounts.set(allAccounts);
    expect(store.holdableAccounts().some((a) => a.kind === 'CREDIT_CARD')).toBeFalse();
    expect(store.holdableAccounts().length).toBe(5);
    TestBed.resetTestingModule();
    const member = setup({ role: 'ACCOUNT_MEMBER' }).store;
    member.financialAccounts.set(allAccounts);
    expect(member.holdableAccounts().map((a) => a.id)).toEqual([15, 16]);
  });

  it('loads the list and exposes load errors', () => {
    const { store, api } = setup();
    store.load(1, { scope: 'FAMILY' }).subscribe();
    expect(api.list).toHaveBeenCalledWith(1, { scope: 'FAMILY' });
    expect(store.funds().length).toBe(1);
    const error = { status: 500 };
    api.list.and.returnValue(throwError(() => error));
    store.load(1).subscribe({ error: () => undefined });
    expect(store.loadError()).toBe(error);
    expect(store.funds()).toEqual([]);
    expect(store.isLoading()).toBeFalse();
  });

  it('upserts created and updated funds and survives a failed summary', () => {
    const { store, api } = setup();
    api.create.and.returnValue(of(fund({ id: 2, name: 'Imprevistos' })));
    store.create(1, { name: 'Imprevistos', kind: 'CONTINGENCY', scope: 'FAMILY', idempotencyKey: 'abcdefgh' }).subscribe();
    expect(store.funds().map((f) => f.id)).toEqual([2]);
    store.upsert(fund({ id: 2, name: 'Colchón' }));
    expect(store.funds()[0].name).toBe('Colchón');
    api.summary.and.returnValue(throwError(() => ({ status: 500 })));
    let result: unknown = 'x';
    store.loadSummary(1).subscribe((v) => (result = v));
    expect(result).toBeNull();
    expect(store.isSaving()).toBeFalse();
  });

  it('names participants and household', () => {
    const { store } = setup();
    store.loadSupport(1).subscribe();
    expect(store.participantName(7)).toBe('Admin');
    expect(store.participantName(null)).toBe('Hogar');
    expect(store.financialAccountName(11)).toBe('Bancolombia');
  });
});
