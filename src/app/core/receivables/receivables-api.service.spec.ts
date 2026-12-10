import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { MovementBody, TermsBody } from '../../shared/models';
import { ApiClient } from '../http/api-client';
import { ReceivablesApiService } from './receivables-api.service';

describe('ReceivablesApiService (EF-06)', () => {
  let service: ReceivablesApiService;
  let http: HttpTestingController;
  const base = 'http://localhost:8080/api/v1/accounts/4';
  const movement: MovementBody = { type: 'COLLECTION', capitalAmount: 100.25, interestAmount: 0, date: '2026-02-10', datePrecision: 'EXACT', cashEffect: 'NONE', cashNoneReason: 'NON_CASH', notes: 'en especie' };
  const terms: TermsBody = { scope: 'AMENDMENT', scheduleKind: 'UNSPECIFIED', interestPolicy: 'UNKNOWN', effectivePrecision: 'UNKNOWN', reason: 'cambio' };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [ReceivablesApiService, ApiClient, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ReceivablesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function expectReq(url: string, method: string) {
    const req = http.expectOne((r) => r.url === url);
    expect(req.request.method).toBe(method);
    return req;
  }

  it('lists counterparties with optional status', () => {
    service.listCounterparties(4, 'INACTIVE').subscribe();
    const req = http.expectOne(`${base}/counterparties?status=INACTIVE`);
    expect(req.request.method).toBe('GET');
    req.flush([]);
    service.listCounterparties(4).subscribe();
    http.expectOne(`${base}/counterparties`).flush([]);
  });

  it('creates, updates, deactivates and reactivates counterparties; PATCH carries no idempotencyKey', () => {
    service.createCounterparty(4, { idempotencyKey: 'key-12345678', name: 'A' }).subscribe();
    expect(expectReq(`${base}/counterparties`, 'POST').request.body).toEqual({ idempotencyKey: 'key-12345678', name: 'A' });
    service.updateCounterparty(4, 7, { name: 'B' }).subscribe();
    expect(expectReq(`${base}/counterparties/7`, 'PATCH').request.body).toEqual({ name: 'B' });
    service.deactivateCounterparty(4, 7, 'key-12345678').subscribe();
    expect(expectReq(`${base}/counterparties/7/deactivate`, 'POST').request.body).toEqual({ idempotencyKey: 'key-12345678' });
    service.reactivateCounterparty(4, 7, 'key-87654321').subscribe();
    expect(expectReq(`${base}/counterparties/7/reactivate`, 'POST').request.body).toEqual({ idempotencyKey: 'key-87654321' });
  });

  it('lists receivables with filters and omits empty ones', () => {
    service.listReceivables(4, { state: 'ACTIVE', sort: 'outstanding', descending: true, page: 1, size: 20, counterpartyId: null }).subscribe();
    const req = http.expectOne((r) => r.url === `${base}/receivables`);
    expect(req.request.params.get('state')).toBe('ACTIVE');
    expect(req.request.params.get('sort')).toBe('outstanding');
    expect(req.request.params.get('descending')).toBe('true');
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.has('counterpartyId')).toBeFalse();
  });

  it('creates a receivable with idempotencyKey in the body and never an accountId', () => {
    service
      .createReceivable(4, { idempotencyKey: 'key-12345678', counterpartyId: 7, ownerParticipantId: 2, name: 'X', originatedPrecision: 'UNKNOWN', origin: { type: 'OPENING_BALANCE', capitalAmount: 10, datePrecision: 'UNKNOWN', cashEffect: 'NONE' } })
      .subscribe();
    const body = expectReq(`${base}/receivables`, 'POST').request.body;
    expect(body.idempotencyKey).toBe('key-12345678');
    expect('accountId' in body).toBeFalse();
  });

  it('gets, patches and cancels receivables; reads summary with range', () => {
    service.getReceivable(4, 5).subscribe();
    expectReq(`${base}/receivables/5`, 'GET');
    service.updateReceivable(4, 5, { name: 'N' }).subscribe();
    expect(expectReq(`${base}/receivables/5`, 'PATCH').request.body).toEqual({ name: 'N' });
    service.cancelReceivable(4, 5, 'key-12345678', 'motivo válido').subscribe();
    expect(expectReq(`${base}/receivables/5/cancel`, 'POST').request.body).toEqual({ idempotencyKey: 'key-12345678', reason: 'motivo válido' });
    service.getSummary(4, { from: '2026-01-01', to: '2026-06-30' }).subscribe();
    const req = http.expectOne((r) => r.url === `${base}/receivables/summary`);
    expect(req.request.params.get('from')).toBe('2026-01-01');
    expect(req.request.params.get('to')).toBe('2026-06-30');
  });

  it('previews and registers movements with previewHash and the same key', () => {
    service.previewMovement(4, 5, movement).subscribe();
    expect(expectReq(`${base}/receivables/5/movements/preview`, 'POST').request.body).toEqual({ movement });
    service.registerMovement(4, 5, { idempotencyKey: 'key-12345678', movement, previewHash: 'h1' }).subscribe();
    expect(expectReq(`${base}/receivables/5/movements`, 'POST').request.body).toEqual({ idempotencyKey: 'key-12345678', movement, previewHash: 'h1' });
    service.listMovements(4, 5).subscribe();
    expectReq(`${base}/receivables/5/movements`, 'GET');
  });

  it('cancels, previews replacement and replaces movements', () => {
    service.cancelMovement(4, 5, 11, 'key-12345678', 'motivo válido').subscribe();
    expect(expectReq(`${base}/receivables/5/movements/11/cancel`, 'POST').request.body).toEqual({ idempotencyKey: 'key-12345678', reason: 'motivo válido' });
    service.previewReplacement(4, 5, 11, movement, 'motivo válido').subscribe();
    expect(expectReq(`${base}/receivables/5/movements/11/replace/preview`, 'POST').request.body).toEqual({ movement, reason: 'motivo válido' });
    service.replaceMovement(4, 5, 11, { idempotencyKey: 'key-12345678', movement, reason: 'motivo válido', previewHash: 'h2' }).subscribe();
    expect(expectReq(`${base}/receivables/5/movements/11/replace`, 'POST').request.body.previewHash).toBe('h2');
  });

  it('reads, registers (with replacesVersionId) and voids terms', () => {
    service.listTerms(4, 5).subscribe();
    expectReq(`${base}/receivables/5/terms`, 'GET');
    service.registerTerms(4, 5, 'key-12345678', { ...terms, replacesVersionId: 31 }).subscribe();
    const body = expectReq(`${base}/receivables/5/terms`, 'POST').request.body;
    expect(body.terms.replacesVersionId).toBe(31);
    expect(body.idempotencyKey).toBe('key-12345678');
    service.voidTerms(4, 5, 31, 'key-12345678', 'motivo válido').subscribe();
    expect(expectReq(`${base}/receivables/5/terms/31/void`, 'POST').request.body).toEqual({ idempotencyKey: 'key-12345678', reason: 'motivo válido' });
  });
});
