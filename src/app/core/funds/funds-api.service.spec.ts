import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiClient } from '../http/api-client';
import { FundsApiService } from './funds-api.service';

describe('FundsApiService (EF-10)', () => {
  let service: FundsApiService;
  let http: HttpTestingController;
  const base = 'http://localhost:8080/api/v1/accounts/4';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [FundsApiService, ApiClient, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(FundsApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists with filters and reads the detail', () => {
    service.list(4, { kind: 'RECURRING', scope: 'FAMILY', state: 'ACTIVE' }).subscribe();
    http.expectOne(`${base}/funds?kind=RECURRING&scope=FAMILY&state=ACTIVE`).flush([]);
    service.get(4, 9).subscribe();
    http.expectOne(`${base}/funds/9`).flush({});
  });

  it('creates with idempotencyKey and patches with the version', () => {
    service.create(4, { name: 'SOAT', kind: 'FUTURE_EXPENSE', scope: 'FAMILY', idempotencyKey: 'key-12345678' }).subscribe();
    const create = http.expectOne(`${base}/funds`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body.idempotencyKey).toBe('key-12345678');
    create.flush({});
    service.update(4, 9, { version: 3, name: 'Nuevo' }).subscribe();
    const patch = http.expectOne(`${base}/funds/9`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ version: 3, name: 'Nuevo' });
    patch.flush({});
  });

  it('close, reopen and archive post to their own routes; renew sends the key and target', () => {
    for (const action of ['close', 'reopen', 'archive'] as const) {
      service.changeState(4, 9, action, 'motivo').subscribe();
      const req = http.expectOne(`${base}/funds/9/${action}`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ reason: 'motivo' });
      req.flush({});
    }
    service.renew(4, 9, { targetAmount: 2_000_000, targetDate: '2027-12-01', targetDatePrecision: 'EXACT', reason: 'Nuevo año', idempotencyKey: 'renew-1234' }).subscribe();
    const renew = http.expectOne(`${base}/funds/9/renew`);
    expect(renew.request.body.idempotencyKey).toBe('renew-1234');
    renew.flush({});
    service.targetHistory(4, 9).subscribe();
    http.expectOne(`${base}/funds/9/target-history`).flush([]);
  });

  it('registers, cancels and replaces movements', () => {
    const request = { movementType: 'CONTRIBUTION' as const, amount: 100, movementDate: '2026-12-01', fundingMode: 'VIRTUAL' as const, idempotencyKey: 'mov-12345678' };
    service.registerMovement(4, 9, request).subscribe();
    http.expectOne(`${base}/funds/9/movements`).flush({});
    service.listMovements(4, 9, 'ACTIVE', 1).subscribe();
    http.expectOne(`${base}/funds/9/movements?status=ACTIVE&page=1&size=50`).flush({});
    service.cancelMovement(4, 9, 10, 'Error de captura').subscribe();
    const cancel = http.expectOne(`${base}/funds/9/movements/10/cancel`);
    expect(cancel.request.body).toEqual({ reason: 'Error de captura' });
    cancel.flush({});
    service.replaceMovement(4, 9, 10, request).subscribe();
    http.expectOne(`${base}/funds/9/movements/10/replace`).flush({});
  });

  it('close with confirmation sends confirmReleaseBalance; eligible-transfers sends replacingMovementId', () => {
    service.changeState(4, 9, 'close', 'Compra cancelada', true).subscribe();
    const close = http.expectOne(`${base}/funds/9/close`);
    expect(close.request.body).toEqual({ reason: 'Compra cancelada', confirmReleaseBalance: true });
    close.flush({});
    service.eligibleTransfers(4, 9).subscribe();
    http.expectOne(`${base}/funds/9/eligible-transfers`).flush({});
    service.eligibleTransfers(4, 9, 12).subscribe();
    http.expectOne(`${base}/funds/9/eligible-transfers?replacingMovementId=12`).flush({});
  });

  it('summary and list do not send periodType or cycleStartDay unless asked', () => {
    service.summary(4).subscribe();
    const req = http.expectOne(`${base}/funds/summary`);
    expect(req.request.params.has('periodType')).toBeFalse();
    expect(req.request.params.has('cycleStartDay')).toBeFalse();
    req.flush({});
    service.get(4, 9).subscribe();
    http.expectOne(`${base}/funds/9`).flush({});
  });

  it('reads availability, summary and the expense coverage', () => {
    service.availability(4, '2026-12-10', 7).subscribe();
    http.expectOne(`${base}/funds/availability?asOf=2026-12-10&participantId=7`).flush({});
    service.availability(4).subscribe();
    http.expectOne(`${base}/funds/availability`).flush({});
    service.summary(4).subscribe();
    http.expectOne(`${base}/funds/summary`).flush({});
    service.expenseCoverage(4, 5).subscribe();
    http.expectOne(`${base}/expenses/5/fund-coverage`).flush({});
  });
});
