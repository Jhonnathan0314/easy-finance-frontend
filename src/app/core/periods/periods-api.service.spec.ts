import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PeriodsApiService } from './periods-api.service';

describe('PeriodsApiService', () => {
  const base = 'http://localhost:8080/api/v1/accounts/1';
  let service: PeriodsApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PeriodsApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('gets the period configuration', () => {
    service.getPeriodConfig(1).subscribe();

    const request = httpTesting.expectOne(`${base}/period-config`);
    expect(request.request.method).toBe('GET');
    request.flush({ accountId: 1, configs: [] });
  });

  it('puts the configuration with the exact body', () => {
    service.putPeriodConfig(1, { cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 }).subscribe();

    const request = httpTesting.expectOne(`${base}/period-config`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 });
    request.flush({});
  });

  it('resolves by label and by date, sending cycleStartDay only for retrospective', () => {
    service.resolvePeriod(1, { year: 2027, month: 1, periodType: 'FINANCIAL_CYCLE', cycleStartDay: 15 }).subscribe();
    httpTesting.expectOne(`${base}/periods/resolve?year=2027&month=1&periodType=FINANCIAL_CYCLE`).flush({});

    service.resolvePeriod(1, { year: 2027, month: 1, periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 15 }).subscribe();
    httpTesting
      .expectOne(`${base}/periods/resolve?year=2027&month=1&periodType=RETROSPECTIVE_CYCLE&cycleStartDay=15`)
      .flush({});

    service.resolvePeriod(1, { date: '2026-12-14' }).subscribe();
    const byDate = httpTesting.expectOne(`${base}/periods/resolve?date=2026-12-14`);
    expect(byDate.request.method).toBe('GET');
    byDate.flush({});
  });

  it('lists periods accepting an array or an object envelope', () => {
    const results: unknown[] = [];
    service.listPeriods(1, { count: 3, periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 15 }).subscribe((r) => results.push(r));
    httpTesting
      .expectOne(`${base}/periods?count=3&periodType=RETROSPECTIVE_CYCLE&cycleStartDay=15`)
      .flush([{ year: 2026, month: 11, start: '2026-10-15', end: '2026-11-14' }]);

    service.listPeriods(1).subscribe((r) => results.push(r));
    httpTesting.expectOne(`${base}/periods`).flush({ items: [] });

    expect(results).toEqual([[{ year: 2026, month: 11, start: '2026-10-15', end: '2026-11-14' }], []]);
  });

  it('reads the adaptation proposal (GET only) and normalizes the items', () => {
    let items: unknown;
    service
      .getCycleAdaptationProposal(1, { cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 })
      .subscribe((value) => (items = value));

    const request = httpTesting.expectOne(
      `${base}/budgets/cycle-adaptation-proposal?cycleStartDay=15&effectiveYear=2027&effectiveMonth=1`
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      items: [
        {
          budgetId: 9,
          year: 2027,
          month: 1,
          currentStart: '2027-01-01',
          currentEnd: '2027-01-31',
          proposedStart: '2026-12-15',
          proposedEnd: '2027-01-14',
          hasExecution: false,
          hasManualSubBudgets: true,
          plannedTotal: 1000,
          suggestedAction: 'REVIEW_WITH_PLAN',
          conflicts: ['BUDGET_PERIOD_OVERLAP']
        }
      ]
    });

    expect(items).toEqual([
      jasmine.objectContaining({
        budgetId: 9,
        proposedStart: '2026-12-15',
        hasManualSubBudgets: true,
        suggestedAction: 'REVIEW_WITH_PLAN',
        conflicts: ['BUDGET_PERIOD_OVERLAP']
      })
    ]);
  });
});
