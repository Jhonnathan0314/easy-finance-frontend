import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { DebtPaymentReconciliation, DebtPaymentResponseDto, DebtResponseDto, ReconciliationPreview } from '../../shared/models';
import { AnalyticsStore } from '../analytics/analytics.store';
import { DebtsApiService } from './debts-api.service';
import { DebtsStore } from './debts.store';

describe('DebtsStore reconciliation (EF-03)', () => {
  const debt = {
    id: 1, accountId: 10, participantId: 7, originExpenseId: null, sourceType: 'MANUAL', name: 'Hipoteca sintética', description: null,
    totalAmount: 1000000, totalCurrency: 'COP', scheduledTotalAmount: 1000000, remainingAmount: 900000, remainingCurrency: 'COP',
    installmentCount: null, installmentAmount: null, installmentCurrency: null, startDate: '2026-05-12', endDate: null, state: 'ACTIVE',
    notes: null, createdAt: '', updatedAt: ''
  } as DebtResponseDto;
  const payment = {
    id: 2, accountId: 10, debtId: 1, participantId: 7, paymentType: 'INSTALLMENT', amount: 100000, capitalAmount: 40000, interestAmount: 60000,
    currency: 'COP', paymentDate: '2026-05-12', notes: null, status: 'ACTIVE', createdAt: '', updatedAt: ''
  } as DebtPaymentResponseDto;
  const reconciliation = { accountId: 10, debtId: 1, paymentId: 2, expenseId: 21 } as DebtPaymentReconciliation;
  const stale = new HttpErrorResponse({
    status: 409,
    error: { timestamp: '', status: 409, error: 'CONFLICT', code: 'RECONCILIATION_PREVIEW_STALE', message: 'stale', path: '', correlationId: null, details: [] }
  });

  let api: jasmine.SpyObj<DebtsApiService>;
  let analytics: jasmine.SpyObj<AnalyticsStore>;
  let store: DebtsStore;

  beforeEach(() => {
    localStorage.clear();
    api = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', [
      'listDebts', 'getDebt', 'listPayments', 'registerPayment', 'reconcilePayment', 'unlinkPaymentReconciliation',
      'previewReconciliation', 'previewDebtReconciliation', 'getPaymentReconciliation', 'listReconciliationCandidates', 'checkPossibleDuplicatePayment'
    ]);
    api.listDebts.and.returnValue(of({ content: [debt], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    api.getDebt.and.returnValue(of(debt));
    api.listPayments.and.returnValue(of({ content: [{ ...payment, reconciledExpenseId: 21 }], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    api.reconcilePayment.and.returnValue(of(reconciliation));
    api.unlinkPaymentReconciliation.and.returnValue(of(undefined));
    api.registerPayment.and.returnValue(of({ payment, debt, createdExpenseId: null }));
    analytics = jasmine.createSpyObj<AnalyticsStore>('AnalyticsStore', ['clear']);
    TestBed.configureTestingModule({
      providers: [DebtsStore, { provide: DebtsApiService, useValue: api }, { provide: AnalyticsStore, useValue: analytics }]
    });
    store = TestBed.inject(DebtsStore);
  });

  afterEach(() => localStorage.clear());

  const request = { expenseId: 21, reason: 'Misma cuota', acknowledgedDifferences: [], previewFingerprint: 'fp-1' } as const;

  it('links, drops cached analytics and refreshes debt and payments from the server', (done) => {
    store.reconcilePayment(10, 1, 2, { ...request, acknowledgedDifferences: [] }).subscribe((result) => {
      expect(result).toBe(reconciliation);
      expect(api.reconcilePayment).toHaveBeenCalledWith(10, 1, 2, jasmine.objectContaining({ previewFingerprint: 'fp-1' }));
      expect(analytics.clear).toHaveBeenCalled();
      expect(api.getDebt).toHaveBeenCalled();
      expect(api.listPayments).toHaveBeenCalled();
      expect(store.payments()[0].reconciledExpenseId).toBe(21);
      done();
    });
    expect(store.isSaving()).toBeFalse();
  });

  it('keeps the stale-preview error, does not clear analytics and stops saving', (done) => {
    api.reconcilePayment.and.returnValue(throwError(() => stale));

    store.reconcilePayment(10, 1, 2, { ...request, acknowledgedDifferences: [] }).subscribe({
      error: () => {
        expect(store.error()?.code).toBe('RECONCILIATION_PREVIEW_STALE');
        expect(analytics.clear).not.toHaveBeenCalled();
        expect(api.listPayments).not.toHaveBeenCalled();
        done();
      }
    });
    expect(store.isSaving()).toBeFalse();
  });

  it('unlinks, drops cached analytics and refreshes payments', (done) => {
    store.unlinkPaymentReconciliation(10, 1, 2, { reason: 'Vínculo equivocado', expenseId: 21, reconciledAt: 'T1' }).subscribe(() => {
      expect(api.unlinkPaymentReconciliation).toHaveBeenCalledWith(10, 1, 2, { reason: 'Vínculo equivocado', expenseId: 21, reconciledAt: 'T1' });
      expect(analytics.clear).toHaveBeenCalled();
      expect(api.listPayments).toHaveBeenCalled();
      done();
    });
  });

  it('drops cached analytics only when a payment is registered with a reconciled expense', (done) => {
    store.registerPayment(10, 1, { paymentType: 'INSTALLMENT', capitalAmount: 1, paymentDate: '2026-05-12' }).subscribe(() => {
      expect(analytics.clear).not.toHaveBeenCalled();

      store
        .registerPayment(10, 1, {
          paymentType: 'INSTALLMENT',
          capitalAmount: 1,
          paymentDate: '2026-05-12',
          reconcileExpense: { ...request, acknowledgedDifferences: [] }
        })
        .subscribe(() => {
          expect(analytics.clear).toHaveBeenCalledTimes(1);
          done();
        });
    });
  });

  it('exposes preview and duplicate-check without mutating state or analytics', (done) => {
    api.previewReconciliation.and.returnValue(of({ previewFingerprint: 'fp' } as ReconciliationPreview));
    api.checkPossibleDuplicatePayment.and.returnValue(of({ possibleMatches: [] }));

    store.previewReconciliation(10, 1, 2, { expenseId: 21 }).subscribe((preview) => {
      expect(preview.previewFingerprint).toBe('fp');
      store.checkPossibleDuplicatePayment(10, 1, '2026-05-12', 100000).subscribe((response) => {
        expect(response.possibleMatches).toEqual([]);
        expect(analytics.clear).not.toHaveBeenCalled();
        expect(store.isSaving()).toBeFalse();
        done();
      });
    });
  });
});
