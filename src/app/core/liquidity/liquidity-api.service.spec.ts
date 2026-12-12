import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiClient } from '../http/api-client';
import { LiquidityApiService } from './liquidity-api.service';

describe('LiquidityApiService (EF-08)', () => {
  let service: LiquidityApiService;
  let http: HttpTestingController;
  const base = 'http://localhost:8080/api/v1/accounts/4';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [LiquidityApiService, ApiClient, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(LiquidityApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists, creates and patches financial accounts', () => {
    service.listFinancialAccounts(4, 'ACTIVE').subscribe();
    http.expectOne(`${base}/financial-accounts?status=ACTIVE`).flush([]);
    service.createFinancialAccount(4, { name: 'Caja', kind: 'CASH', ownerParticipantId: null }).subscribe();
    const create = http.expectOne(`${base}/financial-accounts`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ name: 'Caja', kind: 'CASH', ownerParticipantId: null });
    create.flush({});
    service.updateFinancialAccount(4, 9, { clearOwner: true }).subscribe();
    const patch = http.expectOne(`${base}/financial-accounts/9`);
    expect(patch.request.method).toBe('PATCH');
    patch.flush({});
  });

  it('sets the opening balance with PUT and idempotencyKey', () => {
    service.setOpeningBalance(4, 9, { balanceDate: '2026-12-14', amount: 100, idempotencyKey: 'key-12345678' }).subscribe();
    const req = http.expectOne(`${base}/financial-accounts/9/opening-balance`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.idempotencyKey).toBe('key-12345678');
    req.flush({});
  });

  it('reads balance and ledger with query params', () => {
    service.getBalance(4, 9, '2026-12-10').subscribe();
    http.expectOne(`${base}/financial-accounts/9/balance?asOf=2026-12-10`).flush({});
    service.getMovements(4, 9, { from: '2026-12-15', page: 2 }).subscribe();
    http.expectOne(`${base}/financial-accounts/9/movements?from=2026-12-15&page=2&size=50`).flush({});
  });

  it('links a payment method without effectiveFrom and reads history', () => {
    service.setPaymentMethodLink(4, 101, { financialAccountId: null }).subscribe();
    const req = http.expectOne(`${base}/payment-methods/101/financial-account`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ financialAccountId: null });
    req.flush({});
    service.getPaymentMethodLinkHistory(4, 101).subscribe();
    http.expectOne(`${base}/payment-methods/101/financial-account/history`).flush([]);
  });

  it('queries liquidity by asOf or by period and data quality', () => {
    service.getLiquidity(4, { asOf: '2026-12-10', view: 'INDIVIDUAL', participantId: 7 }).subscribe();
    http.expectOne(`${base}/liquidity?asOf=2026-12-10&view=INDIVIDUAL&participantId=7`).flush({});
    service.getLiquidity(4, { view: 'FAMILY', periodType: 'FINANCIAL_CYCLE', year: 2027, month: 1 }).subscribe();
    http.expectOne(`${base}/liquidity?view=FAMILY&periodType=FINANCIAL_CYCLE&year=2027&month=1`).flush({});
    service.getDataQuality(4).subscribe();
    http.expectOne(`${base}/liquidity/data-quality`).flush({});
  });

  it('creates, lists and cancels transfers', () => {
    service.createTransfer(4, { fromFinancialAccountId: 1, toFinancialAccountId: 2, amount: 10, transferDate: '2026-12-10', idempotencyKey: 'key-12345678' }).subscribe();
    const create = http.expectOne(`${base}/transfers`);
    expect(create.request.body.idempotencyKey).toBe('key-12345678');
    create.flush({});
    service.listTransfers(4, { kind: 'LIABILITY_PAYMENT', financialAccountId: 2 }).subscribe();
    http.expectOne(`${base}/transfers?financialAccountId=2&kind=LIABILITY_PAYMENT&page=0&size=20`).flush({});
    service.cancelTransfer(4, 3, 'error de digitación').subscribe();
    const cancel = http.expectOne(`${base}/transfers/3/cancel`);
    expect(cancel.request.body).toEqual({ reason: 'error de digitación' });
    cancel.flush({});
  });

  it('previews, creates (planHash + idempotencyKey), explains and cancels reconciliations', () => {
    const rec = `${base}/financial-accounts/9/reconciliations`;
    service.previewReconciliation(4, 9, { asOfDate: '2026-12-10', declaredBalance: 5 }).subscribe();
    http.expectOne(`${rec}/preview`).flush({});
    service.createReconciliation(4, 9, { asOfDate: '2026-12-10', declaredBalance: 5, idempotencyKey: 'key-12345678', planHash: 'h' }).subscribe();
    const create = http.expectOne(rec);
    expect(create.request.body).toEqual({ asOfDate: '2026-12-10', declaredBalance: 5, idempotencyKey: 'key-12345678', planHash: 'h' });
    create.flush({});
    service.explainReconciliation(4, 9, 2, 'PENDING_EF09', 'préstamo').subscribe();
    expect(http.expectOne(`${rec}/2/explain`).request.body).toEqual({ causeCode: 'PENDING_EF09', note: 'préstamo' });
    service.cancelReconciliation(4, 9, 2).subscribe();
    expect(http.expectOne(`${rec}/2/cancel`).request.body).toEqual({ reason: null });
    service.listReconciliations(4, 9).subscribe();
    http.expectOne(rec).flush([]);
  });
});
