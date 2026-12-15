import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { FeatureFilterStorageService } from '../filters/feature-filter-storage.service';
import { PeriodStore } from './period.store';

describe('PeriodStore', () => {
  const base = 'http://localhost:8080/api/v1/accounts/1';
  let store: PeriodStore;
  let httpTesting: HttpTestingController;

  const configResponse = {
    accountId: 1,
    mode: 'FINANCIAL_CYCLE',
    businessDate: '2026-12-10',
    currentPeriod: { year: 2026, month: 12, start: '2026-12-01', end: '2026-12-14', periodType: 'FINANCIAL_CYCLE', transition: true },
    configs: [{ id: 1, cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1, createdAt: '2026-12-10T00:00:00Z' }],
    pendingConfig: null
  };

  beforeEach(() => {
    localStorage.clear();
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 11, 10, 12, 0, 0));
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(PeriodStore);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    httpTesting.verify();
    localStorage.clear();
  });

  it('works in calendar mode before loading and exposes the current month range', () => {
    expect(store.usesCycles()).toBeFalse();
    expect(store.currentRange()).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(store.signature()).toBe('calendar');
  });

  it('treats a 404 from period-config as calendar mode (backend not deployed)', () => {
    let loaded = false;
    store.ensureLoaded(1).subscribe(() => (loaded = true));
    httpTesting.expectOne(`${base}/period-config`).flush({ message: 'nf' }, { status: 404, statusText: 'Not Found' });

    expect(loaded).toBeTrue();
    expect(store.usesCycles()).toBeFalse();
    expect(store.currentRange()).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('treats a 500 as calendar mode and never fails', () => {
    let error: unknown = null;
    store.ensureLoaded(1).subscribe({ error: (e) => (error = e) });
    httpTesting.expectOne(`${base}/period-config`).flush({}, { status: 500, statusText: 'Server Error' });

    expect(error).toBeNull();
    expect(store.usesCycles()).toBeFalse();
  });

  it('tolerates a response without optional fields', () => {
    store.ensureLoaded(1).subscribe();
    httpTesting.expectOne(`${base}/period-config`).flush({ accountId: 1 });

    expect(store.usesCycles()).toBeFalse();
    expect(store.entries()).toEqual([]);
  });

  it('loads the configuration, resolves the transition cycle and caches per account', () => {
    store.ensureLoaded(1).subscribe();
    httpTesting.expectOne(`${base}/period-config`).flush(configResponse);

    expect(store.usesCycles()).toBeTrue();
    expect(store.currentRange()).toEqual({ from: '2026-12-01', to: '2026-12-14' });
    expect(store.currentPeriod().transition).toBeTrue();
    expect(store.previousPeriod().end).toBe('2026-11-30');
    expect(store.lastPeriodsRange(3)).toEqual({ from: '2026-10-01', to: '2026-12-14' });

    store.ensureLoaded(1).subscribe();
    httpTesting.expectNone(`${base}/period-config`);
  });

  it('enables Presupuesto vs gastos for a resolved cycle range and for a calendar month', () => {
    store.ensureLoaded(1).subscribe();
    httpTesting.expectOne(`${base}/period-config`).flush(configResponse);

    expect(store.periodForRange('2026-12-15', '2027-01-14')?.month).toBe(1);
    expect(store.periodForRange('2026-12-01', '2026-12-14')?.transition).toBeTrue();
    expect(store.periodForRange('2026-11-01', '2026-11-30')?.periodType).toBe('CALENDAR_MONTH');
    expect(store.periodForRange('2026-12-10', '2027-01-09')).toBeNull();
  });

  it('versions the persisted filters signature when the configuration changes', () => {
    const storage = TestBed.inject(FeatureFilterStorageService);
    storage.setFilters('analytics', 1, { from: '2026-12-01', to: '2026-12-31' });

    store.ensureLoaded(1).subscribe();
    httpTesting.expectOne(`${base}/period-config`).flush(configResponse);

    expect(store.signature()).toBe('15-202701');
    expect(storage.getFilters('analytics', 1)).toBeNull();
    expect(localStorage.getItem('easyFinance.filters.analytics.1')).not.toBeNull();
  });

  it('resolves the operative cycle through periods/resolve and falls back locally on error', () => {
    store.ensureLoaded(1).subscribe();
    httpTesting.expectOne(`${base}/period-config`).flush(configResponse);
    const selection = { periodType: 'FINANCIAL_CYCLE' as const, year: 2027, month: 1, cycleStartDay: 15 };
    const results: unknown[] = [];

    store.resolve$(1, selection).subscribe((period) => results.push(period));
    httpTesting
      .expectOne(`${base}/periods/resolve?year=2027&month=1&periodType=FINANCIAL_CYCLE`)
      .flush({ year: 2027, month: 1, start: '2026-12-15', end: '2027-01-14', days: 31, periodType: 'FINANCIAL_CYCLE', transition: false });

    store.resolve$(1, { ...selection, month: 2 }).subscribe((period) => results.push(period));
    httpTesting
      .expectOne(`${base}/periods/resolve?year=2027&month=2&periodType=FINANCIAL_CYCLE`)
      .flush({}, { status: 500, statusText: 'x' });

    expect(results[0]).toEqual(jasmine.objectContaining({ start: '2026-12-15', end: '2027-01-14' }));
    expect(results[1]).toEqual(jasmine.objectContaining({ start: '2027-01-15', end: '2027-02-14' }));
  });

  it('resolves calendar and retrospective selections locally without HTTP', () => {
    const calendar: unknown[] = [];
    store.resolve$(1, { periodType: 'CALENDAR_MONTH', year: 2026, month: 12, cycleStartDay: 15 }).subscribe((p) => calendar.push(p));
    store.resolve$(1, { periodType: 'RETROSPECTIVE_CYCLE', year: 2026, month: 12, cycleStartDay: 15 }).subscribe((p) => calendar.push(p));

    expect(calendar[0]).toEqual(jasmine.objectContaining({ start: '2026-12-01', end: '2026-12-31' }));
    expect(calendar[1]).toEqual(jasmine.objectContaining({ start: '2026-11-15', end: '2026-12-14' }));
  });

  it('applies the uniform cycle and reloads the configuration; surfaces API errors', () => {
    let saved = false;
    store.applyUniformCycle(1, { cycleStartDay: 15, previewHash: 'h' }).subscribe(() => (saved = true));
    const put = httpTesting.expectOne(`${base}/period-config`);
    expect(put.request.method).toBe('PUT');
    put.flush({});
    httpTesting.expectOne(`${base}/period-config`).flush(configResponse);
    expect(saved).toBeTrue();
    expect(store.usesCycles()).toBeTrue();

    let failure: unknown = null;
    store.applyUniformCycle(1, { cycleStartDay: 15, previewHash: 'stale' }).subscribe({ error: (e) => (failure = e) });
    httpTesting
      .expectOne(`${base}/period-config`)
      .flush({ code: 'PERIOD_PREVIEW_STALE', message: 'x' }, { status: 409, statusText: 'Conflict' });
    expect(failure).not.toBeNull();
    // un PUT rechazado no toca el estado cargado
    expect(store.usesCycles()).toBeTrue();
  });

  it('a failed reload after a successful PUT reports reloaded=false and keeps the previous state (never falls back to calendar)', () => {
    store.ensureLoaded(1).subscribe();
    httpTesting.expectOne(`${base}/period-config`).flush(configResponse);
    expect(store.usesCycles()).toBeTrue();

    let result: { reloaded: boolean } | undefined;
    store.applyUniformCycle(1, { cycleStartDay: 20, previewHash: 'h' }).subscribe((r) => (result = r));
    httpTesting.expectOne(`${base}/period-config`).flush({});
    httpTesting.expectOne(`${base}/period-config`).flush({ code: 'X' }, { status: 500, statusText: 'Server Error' });

    expect(result?.reloaded).toBeFalse();
    expect(store.usesCycles()).toBeTrue();
  });

  it('tracks an uncertain apply per account and clears it on success or a definitive rejection', () => {
    const req = { cycleStartDay: 15, previewHash: 'h' };
    const attempt = (status: number | 'network', accountId = 1) => {
      store.applyUniformCycle(accountId, req).subscribe({ error: () => undefined });
      const call = httpTesting.expectOne(`http://localhost:8080/api/v1/accounts/${accountId}/period-config`);
      status === 'network' ? call.error(new ProgressEvent('error')) : call.flush({ code: 'X' }, { status, statusText: 'x' });
    };

    attempt('network');
    expect(store.unresolvedApplies()).toEqual({ 1: req });
    attempt(503, 2);
    expect(store.unresolvedApplies()).toEqual({ 1: req, 2: req });
    attempt(409);
    expect(store.unresolvedApplies()).toEqual({ 2: req });

    store.applyUniformCycle(2, req).subscribe();
    httpTesting.expectOne('http://localhost:8080/api/v1/accounts/2/period-config').flush({});
    httpTesting.expectOne('http://localhost:8080/api/v1/accounts/2/period-config').flush(configResponse);
    expect(store.unresolvedApplies()).toEqual({});

    attempt('network');
    store.clear();
    expect(store.unresolvedApplies()).toEqual({});
  });

  describe('una operación de aplicación por cuenta', () => {
    const req = { cycleStartDay: 15, previewHash: 'h' };
    const other = { cycleStartDay: 20, previewHash: 'h2' };
    const url = (id: number) => `http://localhost:8080/api/v1/accounts/${id}/period-config`;
    const codeOf = (error: unknown) => (error as { error?: { code?: string } }).error?.code;

    it('registers the PUT as in flight from its start and rejects another application for that account without sending it', () => {
      store.applyUniformCycle(1, req).subscribe();
      const put = httpTesting.expectOne(url(1));
      expect(store.applyOperations()[1]?.status).toBe('IN_FLIGHT');
      expect(store.unresolvedApplies()).toEqual({});

      let failure: unknown;
      store.applyUniformCycle(1, other).subscribe({ error: (e) => (failure = e) });
      store.applyUniformCycle(1, req).subscribe({ error: () => undefined });
      httpTesting.expectNone(url(1));
      expect(codeOf(failure)).toBe('PERIOD_APPLY_PENDING');
      expect(store.applyOperations()[1]?.status).toBe('IN_FLIGHT'); // el rechazo no toca la operación en vuelo

      put.flush({});
      httpTesting.expectOne(url(1)).flush(configResponse);
      expect(store.applyOperations()).toEqual({});
    });

    it('another account is independent of the one in flight', () => {
      store.applyUniformCycle(1, req).subscribe();
      httpTesting.expectOne(url(1));
      store.applyUniformCycle(2, req).subscribe();
      httpTesting.expectOne(url(2));
      expect(Object.keys(store.applyOperations())).toEqual(['1', '2']);
    });

    it('after an uncertain result only the same request may be retried; a different one is rejected until it resolves', () => {
      store.applyUniformCycle(1, req).subscribe({ error: () => undefined });
      httpTesting.expectOne(url(1)).error(new ProgressEvent('error'));
      expect(store.unresolvedApplies()).toEqual({ 1: req });

      let failure: unknown;
      store.applyUniformCycle(1, other).subscribe({ error: (e) => (failure = e) });
      httpTesting.expectNone(url(1));
      expect(codeOf(failure)).toBe('PERIOD_APPLY_PENDING');
      expect(store.unresolvedApplies()).toEqual({ 1: req }); // el rechazo no borra la operación incierta

      store.applyUniformCycle(1, req).subscribe({ error: () => undefined });
      expect(store.applyOperations()[1]?.status).toBe('IN_FLIGHT');
      httpTesting.expectOne(url(1)).flush({ code: 'PERIOD_PREVIEW_STALE' }, { status: 409, statusText: 'Conflict' });
      expect(store.applyOperations()).toEqual({}); // rechazo definitivo: resuelta
    });

    it('the teardown of a finished operation cannot modify the record of the retry started from its own error callback (per-operation id)', () => {
      let retry: ReturnType<typeof store.applyUniformCycle> | null = null;
      store.applyUniformCycle(1, req).subscribe({
        error: () => {
          // el reintento nace dentro del error de la operación 1, antes de que ésta termine su limpieza
          retry = store.applyUniformCycle(1, req);
          retry.subscribe({ error: () => undefined });
        }
      });
      httpTesting.expectOne(url(1)).error(new ProgressEvent('error'));

      expect(retry).not.toBeNull();
      expect(store.applyOperations()[1]?.status).toBe('IN_FLIGHT');
      httpTesting.expectOne(url(1)).flush({});
      httpTesting.expectOne(url(1)).flush(configResponse);
      expect(store.applyOperations()).toEqual({});
    });

    it('cancelling the subscription while in flight leaves the outcome uncertain, never forgotten', () => {
      const subscription = store.applyUniformCycle(1, req).subscribe();
      httpTesting.expectOne(url(1));
      subscription.unsubscribe();

      expect(store.applyOperations()[1]?.status).toBe('UNCERTAIN');
      expect(store.unresolvedApplies()).toEqual({ 1: req });
    });
  });

  it('the reload of account A does not overwrite the state once the store moved to account B', () => {
    store.ensureLoaded(1).subscribe();
    httpTesting.expectOne(`${base}/period-config`).flush(configResponse);

    let result: { reloaded: boolean } | undefined;
    store.applyUniformCycle(1, { cycleStartDay: 20, previewHash: 'h' }).subscribe((r) => (result = r));
    httpTesting.expectOne(`${base}/period-config`).flush({});

    store.ensureLoaded(2).subscribe();
    httpTesting.expectOne('http://localhost:8080/api/v1/accounts/2/period-config').flush({ accountId: 2, mode: 'CALENDAR_MONTH', configs: [] });
    httpTesting.expectOne(`${base}/period-config`).flush(configResponse);

    expect(result?.reloaded).toBeTrue();
    expect(store.usesCycles()).toBeFalse();
    expect(store['state']()?.accountId).toBe(2);
  });

  it('uses the pending vigencia for previews and signature', () => {
    store.ensureLoaded(1).subscribe();
    httpTesting.expectOne(`${base}/period-config`).flush({
      accountId: 1,
      mode: 'CALENDAR_MONTH',
      configs: [],
      pendingConfig: { cycleStartDay: 20, effectiveYear: 2027, effectiveMonth: 3 }
    });

    expect(store.pendingConfig()?.cycleStartDay).toBe(20);
    expect(store.usesCycles()).toBeTrue();
    expect(store.upcomingPeriods(1, { year: 2027, month: 2 })[0].end).toBe('2027-02-19');
  });
});
