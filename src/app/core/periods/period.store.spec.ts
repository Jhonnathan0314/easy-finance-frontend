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
