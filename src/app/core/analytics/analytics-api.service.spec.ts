import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiClient } from '../http/api-client';
import { AnalyticsApiService } from './analytics-api.service';

describe('AnalyticsApiService', () => {
  let service: AnalyticsApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AnalyticsApiService, ApiClient, provideHttpClient(), provideHttpClientTesting()]
    });

    service = TestBed.inject(AnalyticsApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  function expectGet(url: string) {
    const request = httpTesting.expectOne(url);
    expect(request.request.method).toBe('GET');
    return request;
  }


  it('builds cashflow summary endpoint with supported filters', () => {
    service
      .getCashflowSummary(3, '2026-05-01', '2026-05-31', {
        participantId: 9,
        expenseCategoryId: 2,
        paymentMethodId: 4
      })
      .subscribe();

    const request = httpTesting.expectOne(
      'http://localhost:8080/api/v1/accounts/3/analytics/cashflow-summary?from=2026-05-01&to=2026-05-31&participantId=9&categoryId=2&paymentMethodId=4&incomeBasis=ASSIGNED'
    );
    expect(request.request.method).toBe('GET');
    request.flush({});
  });

  it('builds expense summary and breakdown endpoints with expense filters', () => {
    const filters = {
      participantId: 9,
      expenseCategoryId: 2,
      paymentMethodId: 4,
      expenseStatus: 'ACTIVE',
      expensePaymentState: 'PAID',
      expenseType: 'SIMPLE'
    };
    service.getExpenseSummary(4, '2026-05-01', '2026-05-31', filters).subscribe();
    service.getExpensesByCategory(4, '2026-05-01', '2026-05-31', filters).subscribe();
    service.getExpensesByPaymentMethod(4, '2026-05-01', '2026-05-31', filters).subscribe();
    service.getExpensesByPaymentMethodType(4, '2026-05-01', '2026-05-31', filters).subscribe();

    const expectedQuery =
      '?from=2026-05-01&to=2026-05-31&categoryId=2&paymentMethodId=4&participantId=9&status=ACTIVE&paymentState=PAID&expenseType=SIMPLE';

    for (const path of [
      'expense-summary',
      'expenses-by-category',
      'expenses-by-payment-method',
      'expenses-by-payment-method-type'
    ]) {
      const request = httpTesting.expectOne(`http://localhost:8080/api/v1/accounts/4/analytics/${path}${expectedQuery}`);
      expect(request.request.method).toBe('GET');
      request.flush({});
    }
  });

  it('builds cashflow timeline and income breakdown endpoints', () => {
    service.getCashflow(5, '2026-05-01', '2026-05-31', 'WEEK', { participantId: 7 }).subscribe();
    service.getIncomesByCategory(5, '2026-05-01', '2026-05-31', {
      participantId: 7,
      incomeCategoryId: 8,
      incomeStatus: 'ACTIVE'
    }).subscribe();

    const cashflow = httpTesting.expectOne(
      'http://localhost:8080/api/v1/accounts/5/analytics/cashflow?from=2026-05-01&to=2026-05-31&groupBy=WEEK&participantId=7'
    );
    expect(cashflow.request.method).toBe('GET');
    cashflow.flush({});

    const incomes = httpTesting.expectOne(
      'http://localhost:8080/api/v1/accounts/5/analytics/incomes-by-category?from=2026-05-01&to=2026-05-31&categoryId=8&participantId=7&status=ACTIVE&incomeBasis=ASSIGNED'
    );
    expect(incomes.request.method).toBe('GET');
    incomes.flush({});
  });

  it('builds budget vs expenses by category endpoint with year and month', () => {
    service.getBudgetVsExpensesByCategory(7, 2026, 5).subscribe();

    const request = httpTesting.expectOne(
      'http://localhost:8080/api/v1/accounts/7/analytics/budget-vs-expenses-by-category?year=2026&month=5'
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      accountId: 7,
      year: 2026,
      month: 5,
      from: '2026-05-01',
      to: '2026-05-31',
      items: []
    });
  });

  it('sends the requested category aggregation level', () => {
    service.getExpensesByCategory(4, '2026-05-01', '2026-05-31', { categoryAggregationLevel: 'TREE' }).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/4/analytics/expenses-by-category?from=2026-05-01&to=2026-05-31&aggregationLevel=TREE').flush({});

    service.getIncomesByCategory(4, '2026-05-01', '2026-05-31', { categoryAggregationLevel: 'ROOT' }).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/4/analytics/incomes-by-category?from=2026-05-01&to=2026-05-31&aggregationLevel=ROOT&incomeBasis=ASSIGNED').flush({});
  });
  it('asks for incomes by category on the assigned basis by default and on the received date when requested (CICLOS-01 F4)', () => {
    service.getIncomesByCategory(4, '2026-05-01', '2026-05-31').subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/4/analytics/incomes-by-category?from=2026-05-01&to=2026-05-31&incomeBasis=ASSIGNED').flush({});

    service.getIncomesByCategory(4, '2026-05-01', '2026-05-31', { incomeBasis: 'RECEIVED' }).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/4/analytics/incomes-by-category?from=2026-05-01&to=2026-05-31&incomeBasis=RECEIVED').flush({});

    // cash-flow summary always asks for the assigned period; received (real cash) comes in the same response
    service.getCashflowSummary(4, '2026-05-01', '2026-05-31', { incomeBasis: 'RECEIVED' }).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/4/analytics/cashflow-summary?from=2026-05-01&to=2026-05-31&incomeBasis=ASSIGNED').flush({});
  });

  it('keeps monthly-summary and budget endpoints unchanged in calendar mode', () => {
    service.getMonthlySummary(3, 2026, 5).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/3/analytics/monthly-summary?year=2026&month=5').flush({});

    service.getBudgetSummary(3, 2026, 5, { periodType: 'CALENDAR_MONTH' }).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/3/analytics/budget-summary?year=2026&month=5').flush({});
  });

  it('adds periodType/cycleStartDay to monthly-summary and budget endpoints (A.3)', () => {
    service.getMonthlySummary(3, 2026, 12, { periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 15 }).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/3/analytics/monthly-summary?year=2026&month=12&periodType=RETROSPECTIVE_CYCLE&cycleStartDay=15')
      .flush({ periodStart: '2026-11-15', periodEnd: '2026-12-14', periodType: 'RETROSPECTIVE_CYCLE' });

    service.getBudgetVsExpensesByCategory(3, 2027, 1, { periodType: 'FINANCIAL_CYCLE' }).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/3/analytics/budget-vs-expenses-by-category?year=2027&month=1&periodType=FINANCIAL_CYCLE')
      .flush({});
  });

  it('sends groupBy=CYCLE with period params and ignores them for other groupings', () => {
    service.getCashflow(3, '2026-12-01', '2027-02-14', 'CYCLE', {}, { periodType: 'FINANCIAL_CYCLE' }).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/3/analytics/cashflow?from=2026-12-01&to=2027-02-14&groupBy=CYCLE&periodType=FINANCIAL_CYCLE')
      .flush({ items: [] });

    service.getCashflow(3, '2026-12-01', '2027-02-14', 'MONTH', {}, { periodType: 'FINANCIAL_CYCLE' }).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/3/analytics/cashflow?from=2026-12-01&to=2027-02-14&groupBy=MONTH')
      .flush({ items: [] });
  });
});
