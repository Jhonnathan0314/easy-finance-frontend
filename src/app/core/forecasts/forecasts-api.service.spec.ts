import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ForecastsApiService } from './forecasts-api.service';

describe('ForecastsApiService', () => {
  let service: ForecastsApiService; let http: HttpTestingController;
  beforeEach(() => { TestBed.configureTestingModule({ providers: [ForecastsApiService, provideHttpClient(), provideHttpClientTesting()] }); service = TestBed.inject(ForecastsApiService); http = TestBed.inject(HttpTestingController); });
  afterEach(() => http.verify());
  it('requests a stateless scenario with explicit assumptions', () => {
    service.get(1, { scenario: 'CONSERVATIVE', horizon: 6, periodType: 'FINANCIAL_CYCLE', cycleStartDay: 15, incomeFactor: 0.9, expenseFactor: 1.1, expectedIncome: 100, expectedExpense: 40 }).subscribe();
    const req = http.expectOne(r => r.url === 'http://localhost:8080/api/v1/accounts/1/forecasts');
    expect(req.request.params.get('scenario')).toBe('CONSERVATIVE');
    expect(req.request.params.get('horizon')).toBe('6');
    expect(req.request.params.get('periodType')).toBe('FINANCIAL_CYCLE');
    expect(req.request.params.get('cycleStartDay')).toBe('15');
    expect(req.request.params.get('incomeFactor')).toBe('0.9');
    expect(req.request.params.get('expenseFactor')).toBe('1.1');
    expect(req.request.params.get('expectedIncome')).toBe('100');
    expect(req.request.params.get('expectedExpense')).toBe('40');
    req.flush({});
  });
});
