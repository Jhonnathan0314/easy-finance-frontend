import { TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';

import { flowsProviders, flowsView } from '../../features/financial-flows/financial-flows.fixtures';
import { FinancialFlowsStore } from './financial-flows.store';

describe('FinancialFlowsStore (EF-09)', () => {
  function setup() {
    const ctx = flowsProviders();
    TestBed.configureTestingModule({ providers: [FinancialFlowsStore, ...ctx.providers] });
    return { store: TestBed.inject(FinancialFlowsStore), api: ctx.api };
  }

  it('loads flows, position and events into separate signals', () => {
    const { store, api } = setup();
    store.loadFlows(1, { from: '2026-12-01', to: '2026-12-12', groupBy: 'TOTAL' }).subscribe();
    store.loadPosition(1, '2026-12-12').subscribe();
    store.loadEvents(1, { from: '2026-12-01', to: '2026-12-12', page: 0 }).subscribe();

    expect(store.flows()?.scope).toBe('FINANCIAL');
    expect(store.flows()?.totalNetWorth).toBeNull();
    expect(store.position()?.components.otherAssets).toBeNull();
    expect(store.events()?.totalElements).toBe(120);
    expect(api.getFlows).toHaveBeenCalledTimes(1);
    expect(store.flowsLoading()).toBeFalse();
  });

  it('keeps the error, clears stale data and rethrows when a load fails', () => {
    const { store, api } = setup();
    store.loadFlows(1, { from: 'a', to: 'b' }).subscribe();
    api.getFlows.and.returnValue(throwError(() => ({ status: 422, error: { code: 'TO_IN_FUTURE' } })));
    let failed = false;
    store.loadFlows(1, { from: 'a', to: 'b' }).subscribe({ error: () => (failed = true) });

    expect(failed).toBeTrue();
    expect(store.flows()).toBeNull();
    expect((store.flowsError() as { error: { code: string } }).error.code).toBe('TO_IN_FUTURE');
    expect(store.flowsLoading()).toBeFalse();
  });

  it('clears everything when the selected account changes', () => {
    const { store } = setup();
    store.flows.set(flowsView());
    store.loadEvents(1, { from: 'a', to: 'b' }).subscribe();
    store.loadFlows(2, { from: 'a', to: 'b' }).subscribe();

    expect(store.events()).toBeNull();
    expect(store.flows()?.accountId).toBe(1);
  });
});
