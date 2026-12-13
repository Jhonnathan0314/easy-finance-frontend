import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiClient } from '../http/api-client';
import { CardsApiService } from './cards-api.service';

describe('CardsApiService (EF-11)', () => {
  let service: CardsApiService;
  let http: HttpTestingController;
  const base = 'http://localhost:8080/api/v1/accounts/4';
  const card = `${base}/card-accounts/13`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [CardsApiService, ApiClient, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CardsApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('reads overview, obligations, summary and billing periods with their query params', () => {
    service.overview(4, '2026-12-12').subscribe();
    http.expectOne(`${base}/cards/overview?asOf=2026-12-12`).flush({});
    service.obligations(4, { from: '2026-12-01', to: '2026-12-31' }).subscribe();
    http.expectOne(`${base}/cards/obligations?from=2026-12-01&to=2026-12-31`).flush({});
    service.summary(4, 13).subscribe();
    http.expectOne(`${card}/summary`).flush({});
    service.billingPeriods(4, 13, { asOf: '2026-12-12' }).subscribe();
    http.expectOne(`${card}/billing-periods?asOf=2026-12-12`).flush({});
  });

  it('terms: current, history and create with idempotencyKey', () => {
    service.currentTerms(4, 13).subscribe();
    http.expectOne(`${card}/terms`).flush({});
    service.termsHistory(4, 13).subscribe();
    http.expectOne(`${card}/terms/history`).flush({});
    service.createTerms(4, 13, { effectiveFrom: '2026-01-01', cutRule: 'FIXED_DAY', cutDay: 15, dueRule: 'DAYS_AFTER_CUT', dueDays: 20, idempotencyKey: 'key-12345678' }).subscribe();
    const create = http.expectOne(`${card}/terms`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body.idempotencyKey).toBe('key-12345678');
    create.flush({});
  });

  it('opening composition: GET and PUT', () => {
    service.getOpeningComposition(4, 13).subscribe();
    http.expectOne(`${card}/opening-composition`).flush({});
    service.setOpeningComposition(4, 13, { declaredTotal: 3_000_000, idempotencyKey: 'key-12345678' }).subscribe();
    const put = http.expectOne(`${card}/opening-composition`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.declaredTotal).toBe(3_000_000);
    put.flush({});
  });

  it('statements: list, declare, cancel with reason, replace, comparison and reconciliations', () => {
    service.listStatements(4, 13, 'ACTIVE').subscribe();
    http.expectOne(`${card}/statements?status=ACTIVE`).flush({});
    service.declareStatement(4, 13, { periodStart: '2026-10-16', cutDate: '2026-11-15', statementTotal: 10, idempotencyKey: 'key-12345678' }).subscribe();
    http.expectOne(`${card}/statements`).flush({});
    service.cancelStatement(4, 13, 9, 'Error de digitación').subscribe();
    const cancel = http.expectOne(`${card}/statements/9/cancel`);
    expect(cancel.request.body).toEqual({ reason: 'Error de digitación' });
    cancel.flush({});
    service.replaceStatement(4, 13, 9, { periodStart: '2026-10-16', cutDate: '2026-11-15', statementTotal: 11, reason: 'Corrección', idempotencyKey: 'key-12345678' }).subscribe();
    http.expectOne(`${card}/statements/9/replace`).flush({});
    service.comparison(4, 13, 9).subscribe();
    http.expectOne(`${card}/statements/9/comparison`).flush({});
    service.reconcile(4, 13, 9, { causes: [{ component: 'PURCHASES', causeCode: 'UNRECORDED_PURCHASE', explainedAmount: 5 }], idempotencyKey: 'key-12345678' }).subscribe();
    const reconcile = http.expectOne(`${card}/statements/9/reconciliations`);
    expect(reconcile.request.method).toBe('POST');
    reconcile.flush({});
    service.listReconciliations(4, 13, 9).subscribe();
    http.expectOne(`${card}/statements/9/reconciliations`).flush([]);
  });

  it('movements: list with filters, create and cancel', () => {
    service.listMovements(4, 13, { kind: 'INTEREST', status: 'ACTIVE' }).subscribe();
    http.expectOne(`${card}/movements?kind=INTEREST&status=ACTIVE&page=0&size=50`).flush({});
    service.createMovement(4, 13, { kind: 'REFUND', recordingMode: 'NEW_CHARGE', amount: 5, movementDate: '2026-12-01', expenseId: 7, idempotencyKey: 'key-12345678' }).subscribe();
    const create = http.expectOne(`${card}/movements`);
    expect(create.request.body.expenseId).toBe(7);
    create.flush({});
    service.cancelMovement(4, 13, 30, 'Duplicado').subscribe();
    expect(http.expectOne(`${card}/movements/30/cancel`).request.body).toEqual({ reason: 'Duplicado' });
  });
});
