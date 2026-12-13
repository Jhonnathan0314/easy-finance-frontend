import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { changes, netWorth, netWorthApiSpy } from '../../features/net-worth/net-worth.fixtures';
import { NetWorthApiService } from './net-worth-api.service';
import { NetWorthStore } from './net-worth.store';

describe('NetWorthStore (EF-12)', () => {
  function setup() {
    const api = netWorthApiSpy();
    TestBed.configureTestingModule({ providers: [NetWorthStore, { provide: NetWorthApiService, useValue: api }] });
    return { store: TestBed.inject(NetWorthStore), api };
  }
  afterEach(() => TestBed.resetTestingModule());

  it('loads the view and the changes and exposes the loading flags', () => {
    const { store, api } = setup();
    store.load(1, '2026-12-01').subscribe();
    expect(api.get).toHaveBeenCalledWith(1, '2026-12-01');
    expect(store.view()?.totalNetWorth).toBe(136_000_000);
    store.loadChanges(1, '2026-12-01', '2026-12-12').subscribe();
    expect(api.changes).toHaveBeenCalledWith(1, '2026-12-01', '2026-12-12');
    expect(store.changes()?.difference).toBe(0);
    expect(store.viewLoading()).toBeFalse();
    expect(store.changesLoading()).toBeFalse();
  });

  it('keeps null totalNetWorth as null (never substituted) and clears on error', () => {
    const { store, api } = setup();
    api.get.and.returnValue(of(netWorth({ totalNetWorth: null })));
    store.load(1).subscribe();
    expect(store.view()?.totalNetWorth).toBeNull();
    api.get.and.returnValue(throwError(() => ({ status: 500 })));
    store.load(1).subscribe({ error: () => undefined });
    expect(store.view()).toBeNull();
    expect(store.viewError()).toBeTruthy();
    api.changes.and.returnValue(throwError(() => ({ status: 422 })));
    store.loadChanges(1, 'a', 'b').subscribe({ error: () => undefined });
    expect(store.changes()).toBeNull();
    expect(store.changesError()).toBeTruthy();
    store.clear();
    expect(store.viewError()).toBeNull();
    expect(changes().difference).toBe(0);
  });
});
