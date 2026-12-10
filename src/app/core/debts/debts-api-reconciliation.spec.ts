import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiClient } from '../http/api-client';
import { DebtsApiService } from './debts-api.service';

describe('DebtsApiService reconciliation endpoints (EF-03)', () => {
  const base = 'http://localhost:8080/api/v1/accounts/5/debts/8/payments';
  let service: DebtsApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DebtsApiService, ApiClient, provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(DebtsApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('lists reconciliation candidates with an explicit date range', () => {
    service.listReconciliationCandidates(5, 8, 13, { from: '2026-05-01', to: '2026-05-31' }).subscribe();

    const request = httpTesting.expectOne(`${base}/13/reconciliation-candidates?from=2026-05-01&to=2026-05-31`);
    expect(request.request.method).toBe('GET');
    request.flush({ paymentBlockingReasons: [], from: '2026-05-01', to: '2026-05-31', candidates: [] });
  });

  it('lists candidates for a payment not yet registered with the proposed data and range', () => {
    service
      .listProposedPaymentReconciliationCandidates(5, 8, { paymentDate: '2026-05-12', capitalAmount: 100, interestAmount: 50, paymentType: 'INSTALLMENT', participantId: 7, from: '2026-05-01', to: '2026-05-31' })
      .subscribe();

    const request = httpTesting.expectOne((r) => r.url === `${base}/reconciliation-candidates`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('paymentDate')).toBe('2026-05-12');
    expect(request.request.params.get('capitalAmount')).toBe('100');
    expect(request.request.params.get('interestAmount')).toBe('50');
    expect(request.request.params.get('paymentType')).toBe('INSTALLMENT');
    expect(request.request.params.get('participantId')).toBe('7');
    expect(request.request.params.get('from')).toBe('2026-05-01');
    expect(request.request.params.get('to')).toBe('2026-05-31');
    request.flush({ paymentBlockingReasons: [], from: '2026-05-01', to: '2026-05-31', candidates: [] });
  });

  it('requests the server preview for an existing payment and for a payment not yet registered', () => {
    service.previewReconciliation(5, 8, 13, { expenseId: 21, differenceTreatment: 'PAYMENT_ONLY' }).subscribe();
    const existing = httpTesting.expectOne(`${base}/13/reconciliation-preview`);
    expect(existing.request.method).toBe('POST');
    expect(existing.request.body).toEqual({ expenseId: 21, differenceTreatment: 'PAYMENT_ONLY' });
    existing.flush({});

    const proposedPayment = { paymentType: 'INSTALLMENT' as const, capitalAmount: 100, interestAmount: 50, paymentDate: '2026-05-12' };
    service.previewDebtReconciliation(5, 8, { expenseId: 21, proposedPayment }).subscribe();
    const proposed = httpTesting.expectOne(`${base}/reconciliation-preview`);
    expect(proposed.request.method).toBe('POST');
    expect(proposed.request.body).toEqual({ expenseId: 21, proposedPayment });
    proposed.flush({});
  });

  it('links with PUT, reads with GET and unlinks with POST (no DELETE with body)', () => {
    const body = { expenseId: 21, reason: 'Misma cuota', differenceTreatment: null, acknowledgedDifferences: ['AMOUNT' as const], previewFingerprint: 'abc' };
    service.reconcilePayment(5, 8, 13, body).subscribe();
    const put = httpTesting.expectOne(`${base}/13/reconciled-expense`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual(body);
    put.flush({});

    service.getPaymentReconciliation(5, 8, 13).subscribe();
    expect(httpTesting.expectOne(`${base}/13/reconciled-expense`).request.method).toBe('GET');

    service.unlinkPaymentReconciliation(5, 8, 13, { reason: 'Error de vínculo', expenseId: 21, reconciledAt: '2026-12-10T10:00:00.123456Z' }).subscribe();
    const unlink = httpTesting.expectOne(`${base}/13/reconciled-expense/unlink`);
    expect(unlink.request.method).toBe('POST');
    expect(unlink.request.body).toEqual({ reason: 'Error de vínculo', expenseId: 21, reconciledAt: '2026-12-10T10:00:00.123456Z' });
  });

  it('checks possible duplicates with date and amount only', () => {
    service.checkPossibleDuplicatePayment(5, 8, '2026-05-12', 1699442).subscribe();

    const request = httpTesting.expectOne(`${base}/duplicate-check?paymentDate=2026-05-12&amount=1699442`);
    expect(request.request.method).toBe('GET');
    request.flush({ possibleMatches: [] });
  });

  it('sends the reconcileExpense object when registering a payment', () => {
    const reconcileExpense = { expenseId: 21, reason: 'Misma cuota', acknowledgedDifferences: [], previewFingerprint: 'abc' };
    service
      .registerPayment(5, 8, { paymentType: 'INSTALLMENT', capitalAmount: 100, paymentDate: '2026-05-12', createExpense: false, reconcileExpense })
      .subscribe();

    const request = httpTesting.expectOne(base);
    expect(request.request.method).toBe('POST');
    expect(request.request.body.reconcileExpense).toEqual(reconcileExpense);
  });
});
