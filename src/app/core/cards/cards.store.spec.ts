import { TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';

import { cardsProviders, httpError, overview } from '../../features/cards/cards.fixtures';
import { allAccounts } from '../../features/liquidity/liquidity.fixtures';
import { CardsStore } from './cards.store';

describe('CardsStore (EF-11)', () => {
  function setup(options: Parameters<typeof cardsProviders>[0] = {}) {
    const ctx = cardsProviders(options);
    TestBed.configureTestingModule({ providers: [CardsStore, ...ctx.providers] });
    return { store: TestBed.inject(CardsStore), ...ctx };
  }

  it('ADMIN writes every card; MEMBER only his own; archived nobody', () => {
    const admin = setup().store;
    expect(admin.canWrite({ ownerParticipantId: 9 })).toBeTrue();
    TestBed.resetTestingModule();
    const member = setup({ role: 'ACCOUNT_MEMBER' }).store;
    expect(member.canWrite({ ownerParticipantId: 9 })).toBeTrue();
    expect(member.canWrite({ ownerParticipantId: 7 })).toBeFalse();
    TestBed.resetTestingModule();
    const archived = setup({ archived: true }).store;
    expect(archived.canWrite({ ownerParticipantId: 7 })).toBeFalse();
    expect(archived.archived()).toBeTrue();
  });

  it('loads the overview and exposes the cards', () => {
    const { store, api } = setup();
    store.loadOverview(1).subscribe();
    expect(api.overview).toHaveBeenCalledWith(1);
    expect(store.cards().length).toBe(overview().cards.length);
  });

  it('exposes the load error and clears the overview', () => {
    const { store, api } = setup();
    api.overview.and.returnValue(throwError(() => httpError(500, 'X')));
    store.loadOverview(1).subscribe({ error: () => undefined });
    expect(store.overview()).toBeNull();
    expect(store.loadError()).toBeTruthy();
  });

  it('keeps only credit cards as card accounts and resolves the owner name', () => {
    const { store } = setup();
    store.loadSupport(1).subscribe();
    expect(store.financialAccounts().length).toBe(allAccounts.length);
    expect(store.cardAccounts().map((a) => a.kind)).toEqual(['CREDIT_CARD']);
    expect(store.ownerName(null)).toContain('Hogar');
    expect(store.ownerName(9)).toBe('Ana');
  });

  it('clears when the account changes', () => {
    const { store } = setup();
    store.loadOverview(1).subscribe();
    store.loadOverview(2).subscribe();
    expect(store.cards().length).toBeGreaterThan(0);
  });
});
