import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { AlertsApiService } from './alerts-api.service';

describe('AlertsApiService (EF-18)', () => {
  let service: AlertsApiService; let http: HttpTestingController;
  beforeEach(() => { TestBed.configureTestingModule({ providers: [AlertsApiService, provideHttpClient(), provideHttpClientTesting()] }); service = TestBed.inject(AlertsApiService); http = TestBed.inject(HttpTestingController); });
  afterEach(() => http.verify());
  it('keeps alert filters and pagination independent', () => {
    service.list(1, 'UNREAD', 2, 25).subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/accounts/1/alerts') && r.params.get('state') === 'UNREAD' && r.params.get('page') === '2' && r.params.get('size') === '25');
    req.flush({ items: [], total: 0, page: 2, size: 25 });
  });
  it('sends the stable idempotency key for recurrence creation', () => {
    const request = { kind: 'INCOME' as const, description: 'Salary', amount: 100, participantId: 1, categoryId: null, paymentMethodId: null, financialAccountId: null, frequency: 'MONTHLY', daySpec: 'DAY_15', startOn: '2026-12-15', endOn: null, idempotencyKey: 'ef18-front-001' };
    service.createRule(1, request).subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/accounts/1/recurrence-rules'));
    expect(req.request.headers.get('Idempotency-Key')).toBe('ef18-front-001');
    req.flush({ id: 1, ...request, currency: 'COP', state: 'ACTIVE', version: 0 });
  });
  it('confirms an occurrence with an idempotency key and supports pause/snooze actions', () => {
    service.confirm(1, 9, 'ef18-confirm-9', 125).subscribe();
    const confirm = http.expectOne(r => r.url.endsWith('/api/v1/accounts/1/recurrence-occurrences/9/confirm'));
    expect(confirm.request.headers.get('Idempotency-Key')).toBe('ef18-confirm-9');
    expect(confirm.request.body).toEqual({ amount: 125 }); confirm.flush(44);
    service.changeRuleState(1, 3, 'PAUSED').subscribe();
    const pause = http.expectOne(r => r.url.endsWith('/api/v1/accounts/1/recurrence-rules/3/paused')); pause.flush({});
    service.change(1, 5, 'SNOOZED').subscribe();
    const snooze = http.expectOne(r => r.url.endsWith('/api/v1/accounts/1/alerts/5/snoozed')); snooze.flush(null);
  });
});
