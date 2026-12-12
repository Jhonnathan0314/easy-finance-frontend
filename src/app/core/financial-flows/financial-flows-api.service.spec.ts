import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiClient } from '../http/api-client';
import { FinancialFlowsApiService } from './financial-flows-api.service';

describe('FinancialFlowsApiService (EF-09)', () => {
  let service: FinancialFlowsApiService;
  let http: HttpTestingController;
  const base = 'http://localhost:8080/api/v1/accounts/4/analytics';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [FinancialFlowsApiService, ApiClient, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(FinancialFlowsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests financial-flows with from, to and groupBy and omits periodType for calendar months', () => {
    service.getFlows(4, { from: '2026-12-01', to: '2026-12-12', groupBy: 'TOTAL', periodType: 'CALENDAR_MONTH' }).subscribe();
    const req = http.expectOne((r) => r.url === `${base}/financial-flows`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('from')).toBe('2026-12-01');
    expect(req.request.params.get('to')).toBe('2026-12-12');
    expect(req.request.params.get('groupBy')).toBe('TOTAL');
    expect(req.request.params.has('periodType')).toBeFalse();
    expect(req.request.params.has('cycleStartDay')).toBeFalse();
    req.flush({});
  });

  it('sends periodType (and cycleStartDay only for the retrospective cycle) and participantId', () => {
    service.getFlows(4, { from: '2026-09-15', to: '2026-12-12', groupBy: 'PERIOD', periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 15, participantId: 7 }).subscribe();
    const retro = http.expectOne((r) => r.url === `${base}/financial-flows`);
    expect(retro.request.params.get('periodType')).toBe('RETROSPECTIVE_CYCLE');
    expect(retro.request.params.get('cycleStartDay')).toBe('15');
    expect(retro.request.params.get('participantId')).toBe('7');
    retro.flush({});

    service.getFlows(4, { from: '2026-09-15', to: '2026-12-12', groupBy: 'PERIOD', periodType: 'FINANCIAL_CYCLE', cycleStartDay: 15 }).subscribe();
    const cycle = http.expectOne((r) => r.url === `${base}/financial-flows`);
    expect(cycle.request.params.get('periodType')).toBe('FINANCIAL_CYCLE');
    expect(cycle.request.params.has('cycleStartDay')).toBeFalse();
    cycle.flush({});
  });

  it('reads the financial position with or without asOf', () => {
    service.getPosition(4, '2026-12-10').subscribe();
    const dated = http.expectOne((r) => r.url === `${base}/financial-position`);
    expect(dated.request.params.get('asOf')).toBe('2026-12-10');
    dated.flush({});
    service.getPosition(4).subscribe();
    const today = http.expectOne((r) => r.url === `${base}/financial-position`);
    expect(today.request.params.has('asOf')).toBeFalse();
    today.flush({});
  });

  it('reads the classified events paginated with an optional economicClass filter', () => {
    service.getEvents(4, { from: '2026-12-01', to: '2026-12-12', economicClass: 'FINANCIAL_COST', page: 2, size: 25 }).subscribe();
    const req = http.expectOne((r) => r.url === `${base}/financial-events`);
    expect(req.request.params.get('economicClass')).toBe('FINANCIAL_COST');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('size')).toBe('25');
    req.flush({});
    service.getEvents(4, { from: '2026-12-01', to: '2026-12-12' }).subscribe();
    const defaults = http.expectOne((r) => r.url === `${base}/financial-events`);
    expect(defaults.request.params.has('economicClass')).toBeFalse();
    expect(defaults.request.params.get('page')).toBe('0');
    expect(defaults.request.params.get('size')).toBe('50');
    defaults.flush({});
  });
});
