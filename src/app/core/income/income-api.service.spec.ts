import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiClient } from '../http/api-client';
import { IncomeApiService } from './income-api.service';

describe('IncomeApiService', () => {
  let service: IncomeApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [IncomeApiService, ApiClient, provideHttpClient(), provideHttpClientTesting()]
    });

    service = TestBed.inject(IncomeApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  function expectGet(url: string) {
    const request = httpTesting.expectOne(url);
    expect(request.request.method).toBe('GET');
    return request;
  }


  it('builds list endpoint with query params', () => {
    service
      .listIncomes(3, {
        from: '2026-05-01',
        to: '2026-05-31',
        search: '  salary  ',
        categoryIds: [1, 5],
        participantId: 7,
        status: 'ACTIVE',
        page: 1,
        size: 10,
        sort: 'incomeDate,desc'
      })
      .subscribe();

    const request = httpTesting.expectOne(
      'http://localhost:8080/api/v1/accounts/3/incomes?from=2026-05-01&to=2026-05-31&search=salary&categoryIds=1&categoryIds=5&participantId=7&status=ACTIVE&page=1&size=10&sort=incomeDate,desc'
    );
    expect(request.request.method).toBe('GET');
    request.flush({ content: [], page: 1, size: 10, totalElements: 0, totalPages: 0 });
  });

  it('ignores blank search when building list query params', () => {
    service.listIncomes(3, { search: '   ' }).subscribe();

    const request = httpTesting.expectOne(
      'http://localhost:8080/api/v1/accounts/3/incomes?status=ACTIVE&page=0&size=20&sort=incomeDate,desc'
    );

    expect(request.request.method).toBe('GET');
    request.flush({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  });

  it('builds mutation endpoints', () => {
    service.createIncome(4, { categoryId: 1, description: 'Salary', amount: 1000000, incomeDate: '2026-05-12' }).subscribe();
    service.getIncome(4, 9).subscribe();
    service.updateIncome(4, 9, { categoryId: 1, description: 'Salary updated', amount: 1200000, incomeDate: '2026-05-13' }).subscribe();
    service.cancelIncome(4, 9).subscribe();

    expect(httpTesting.expectOne('http://localhost:8080/api/v1/accounts/4/incomes').request.method).toBe('POST');

    const requests = httpTesting.match('http://localhost:8080/api/v1/accounts/4/incomes/9');
    expect(requests.map((request) => request.request.method)).toEqual(['GET', 'PUT']);
    requests[0].flush({});
    requests[1].flush({});

    expect(httpTesting.expectOne('http://localhost:8080/api/v1/accounts/4/incomes/9/cancel').request.method).toBe('PATCH');
  });

  it('builds duplicate income endpoint', () => {
    service
      .duplicateIncome(4, 9, {
        incomeDate: '2026-06-30',
        amount: 5200000,
        description: 'Nomina junio'
      })
      .subscribe();

    const request = httpTesting.expectOne('http://localhost:8080/api/v1/accounts/4/incomes/9/duplicate');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      incomeDate: '2026-06-30',
      amount: 5200000,
      description: 'Nomina junio'
    });
    request.flush({});
  });
  it('does not add period params in calendar mode', () => {
    service.listIncomes(3, { year: 2026, month: 5, periodType: 'CALENDAR_MONTH' }).subscribe();

    expectGet('http://localhost:8080/api/v1/accounts/3/incomes?year=2026&month=5&status=ACTIVE&page=0&size=20&sort=incomeDate,desc')
      .flush({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  });

  it('sends periodType for a financial cycle and cycleStartDay for retrospective, only with year and month', () => {
    service.listIncomes(3, { year: 2026, month: 12, periodType: 'FINANCIAL_CYCLE' }).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/3/incomes?year=2026&month=12&periodType=FINANCIAL_CYCLE&status=ACTIVE&page=0&size=20&sort=incomeDate,desc')
      .flush({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });

    service.listIncomes(3, { year: 2026, month: 12, periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 15 }).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/3/incomes?year=2026&month=12&periodType=RETROSPECTIVE_CYCLE&cycleStartDay=15&status=ACTIVE&page=0&size=20&sort=incomeDate,desc')
      .flush({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });

    service.listIncomes(3, { year: 2026, periodType: 'FINANCIAL_CYCLE' }).subscribe();
    expectGet('http://localhost:8080/api/v1/accounts/3/incomes?year=2026&status=ACTIVE&page=0&size=20&sort=incomeDate,desc')
      .flush({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  });

  it('sends basis with the year alone too, so the annual filter honours ASSIGNED and RECEIVED (CICLOS-01 F1)', () => {
    service.listIncomes(3, { year: 2027, basis: 'RECEIVED' }).subscribe();
    const annual = httpTesting.expectOne((r) => r.url.endsWith('/accounts/3/incomes'));
    expect(annual.request.params.get('basis')).toBe('RECEIVED');
    expect(annual.request.params.get('year')).toBe('2027');
    expect(annual.request.params.has('month')).toBeFalse();
    annual.flush({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  });

  it('sends basis only together with a year (CICLOS-01 F1)', () => {
    service.listIncomes(3, { year: 2027, month: 1, basis: 'RECEIVED' }).subscribe();

    const request = httpTesting.expectOne((r) => r.url.endsWith('/accounts/3/incomes'));
    expect(request.request.params.get('basis')).toBe('RECEIVED');
    expect(request.request.params.get('year')).toBe('2027');
    request.flush({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });

    service.listIncomes(3, { basis: 'ASSIGNED' }).subscribe();
    const noPeriod = httpTesting.expectOne((r) => r.url.endsWith('/accounts/3/incomes'));
    expect(noPeriod.request.params.has('basis')).toBeFalse();
    noPeriod.flush({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  });

  it('patches the income period with an idempotency key', () => {
    service.updateIncomePeriod(3, 9, { mode: 'EXPLICIT', year: 2027, month: 1 }).subscribe();

    const request = httpTesting.expectOne('http://localhost:8080/api/v1/accounts/3/incomes/9/period');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ financialPeriod: { mode: 'EXPLICIT', year: 2027, month: 1 } });
    expect(request.request.headers.has('Idempotency-Key')).toBeTrue();
    request.flush({});
  });

  it('posts bulk period assignments', () => {
    let result: unknown;
    service.assignPeriods(3, [1, 2], { mode: 'AUTO' }).subscribe((value) => (result = value));

    const request = httpTesting.expectOne('http://localhost:8080/api/v1/accounts/3/incomes/period-assignments');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ incomeIds: [1, 2], financialPeriod: { mode: 'AUTO' } });
    expect(request.request.headers.has('Idempotency-Key')).toBeTrue();
    request.flush({ updated: 2, totalAmount: 10, byPeriod: [] });
    expect(result).toEqual({ updated: 2, totalAmount: 10, byPeriod: [] });
  });
});
