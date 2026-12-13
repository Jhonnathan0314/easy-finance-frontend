import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { asset, assetsProviders, httpError } from '../../features/assets/assets.fixtures';
import { AssetsStore } from './assets.store';

describe('AssetsStore (EF-12)', () => {
  function setup(options: Parameters<typeof assetsProviders>[0] = {}) {
    const ctx = assetsProviders(options);
    TestBed.configureTestingModule({ providers: [AssetsStore, ...ctx.providers] });
    return { store: TestBed.inject(AssetsStore), ...ctx };
  }
  afterEach(() => TestBed.resetTestingModule());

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

  it('MEMBER only manages own individual assets (ids compared by value)', () => {
    const { store } = setup({ role: 'ACCOUNT_MEMBER' });
    expect(store.canManage(asset({ scope: 'INDIVIDUAL', ownerParticipantId: 9 }))).toBeTrue();
    expect(store.canManage(asset({ scope: 'INDIVIDUAL', ownerParticipantId: 7 }))).toBeFalse();
    expect(store.canManage(asset({ scope: 'FAMILY', ownerParticipantId: null }))).toBeFalse();
  });

  it('loads the list, keeps the load error and clears the list on failure', () => {
    const { store, api } = setup();
    store.load(1, { scope: 'FAMILY' }).subscribe();
    expect(api.list).toHaveBeenCalledWith(1, { scope: 'FAMILY' });
    expect(store.assets().length).toBe(1);
    api.list.and.returnValue(throwError(() => httpError(500, 'X')));
    store.load(1).subscribe({ error: () => undefined });
    expect(store.assets()).toEqual([]);
    expect(store.loadError()).toBeTruthy();
    expect(store.isLoading()).toBeFalse();
  });

  it('create upserts the returned asset, rethrows errors and does not retry', () => {
    const { store, api } = setup();
    const created = asset({ id: 8, name: 'Moto' });
    api.create.and.returnValue(of({ asset: created, replayed: false }));
    store.create(1, { name: 'Moto', kind: 'VEHICLE', scope: 'FAMILY', idempotencyKey: 'key-12345678' }).subscribe();
    expect(store.assets().some((a) => a.id === 8)).toBeTrue();
    api.create.and.returnValue(throwError(() => httpError(422, 'ASSET_KIND_NOT_ALLOWED')));
    let failed = false;
    store.create(1, { name: 'X', kind: 'OTHER', scope: 'FAMILY', idempotencyKey: 'key-22345678' }).subscribe({ error: () => (failed = true) });
    expect(failed).toBeTrue();
    expect(api.create).toHaveBeenCalledTimes(2);
    expect(store.isSaving()).toBeFalse();
  });

  it('resets state when the account changes and resolves participant names', () => {
    const { store } = setup();
    store.loadSupport(1).subscribe();
    store.load(1).subscribe();
    expect(store.participantName(null)).toBe('Hogar');
    expect(store.participantName(9)).toBe('Ana');
    store.load(2).subscribe();
    expect(store.members()).toEqual([]);
  });
});
