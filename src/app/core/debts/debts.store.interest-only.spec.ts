import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CapitalMovementResponse, DebtResponseDto } from '../../shared/models';
import { AnalyticsStore } from '../analytics/analytics.store';
import { DebtsApiService } from './debts-api.service';
import { DebtsStore } from './debts.store';

describe('DebtsStore EF-05', () => {
  const debt: DebtResponseDto = {
    id: 5,
    accountId: 10,
    participantId: 7,
    sourceType: 'MANUAL',
    name: 'Don Victor',
    totalAmount: 50000000,
    totalCurrency: 'COP',
    scheduledTotalAmount: 50000000,
    remainingAmount: 50000000,
    remainingCurrency: 'COP',
    startDate: '2026-02-28',
    state: 'ACTIVE',
    createdAt: '',
    updatedAt: '',
    repaymentMode: 'INTEREST_ONLY',
    periodicInterestRate: 0.01
  };
  const movement: CapitalMovementResponse = {
    id: 1,
    debtId: 5,
    movementType: 'INITIAL_PRINCIPAL',
    amount: 30000000,
    currency: 'COP',
    movementDate: null,
    datePrecision: 'UNKNOWN',
    cashEffect: 'NONE',
    status: 'ACTIVE',
    createdAt: ''
  };
  let api: jasmine.SpyObj<DebtsApiService>;
  let analytics: jasmine.SpyObj<AnalyticsStore>;
  let store: DebtsStore;

  beforeEach(() => {
    localStorage.clear();
    api = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', [
      'listDebts',
      'getDebt',
      'listCapitalMovements',
      'createCapitalMovement',
      'cancelCapitalMovement',
      'getInterestProjection'
    ]);
    api.listDebts.and.returnValue(of({ content: [debt], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    api.getDebt.and.returnValue(of(debt));
    api.listCapitalMovements.and.returnValue(of([movement]));
    analytics = jasmine.createSpyObj<AnalyticsStore>('AnalyticsStore', ['clear']);
    TestBed.configureTestingModule({
      providers: [DebtsStore, { provide: DebtsApiService, useValue: api }, { provide: AnalyticsStore, useValue: analytics }]
    });
    store = TestBed.inject(DebtsStore);
  });

  it('loads capital movements into the store and tolerates a non-array body', () => {
    store.loadCapitalMovements(10, 5).subscribe();
    expect(store.capitalMovements()).toEqual([movement]);

    api.listCapitalMovements.and.returnValue(of(null as unknown as CapitalMovementResponse[]));
    store.loadCapitalMovements(10, 5).subscribe();
    expect(store.capitalMovements()).toEqual([]);
  });

  it('adds a capital movement, updates the selected debt and reloads the list', () => {
    const updated = { ...debt, totalAmount: 70000000, remainingAmount: 70000000 };
    api.createCapitalMovement.and.returnValue(of({ movement: { ...movement, id: 2, movementType: 'ADDITIONAL_DISBURSEMENT', amount: 20000000 }, debt: updated }));
    store.loadDebts(10).subscribe();

    store.createCapitalMovement(10, 5, { movementType: 'ADDITIONAL_DISBURSEMENT', amount: 20000000, cashEffect: 'NONE', idempotencyKey: 'key-0001-synthetic' }).subscribe();

    expect(store.selectedDebt()).toEqual(updated);
    expect(store.debts()[0]).toEqual(updated);
    expect(api.listCapitalMovements).toHaveBeenCalledWith(10, 5);
    expect(analytics.clear).toHaveBeenCalled();
    expect(store.isSaving()).toBeFalse();
  });

  it('rethrows a 422 on creation without writing the global error', () => {
    const error = { status: 422, error: { code: 'X', message: 'Monto inválido' } };
    api.createCapitalMovement.and.returnValue(throwError(() => error));
    let received: unknown;

    store.createCapitalMovement(10, 5, { movementType: 'ADDITIONAL_DISBURSEMENT', amount: 1, idempotencyKey: 'key-0002-synthetic' }).subscribe({ error: (e) => (received = e) });

    expect(received).toBe(error);
    expect(store.error()).toBeNull();
    expect(store.isSaving()).toBeFalse();
  });

  it('cancels a movement and refreshes debt and movements', () => {
    api.cancelCapitalMovement.and.returnValue(of(undefined));
    const refreshed = { ...debt, totalAmount: 30000000, remainingAmount: 30000000 };
    api.getDebt.and.returnValue(of(refreshed));

    store.cancelCapitalMovement(10, 5, 2).subscribe();

    expect(api.cancelCapitalMovement).toHaveBeenCalledWith(10, 5, 2);
    expect(store.selectedDebt()).toEqual(refreshed);
    expect(api.listCapitalMovements).toHaveBeenCalled();
    expect(analytics.clear).toHaveBeenCalled();
  });

  it('rethrows a 422 on cancellation', () => {
    api.cancelCapitalMovement.and.returnValue(throwError(() => ({ status: 422 })));
    let failed = false;

    store.cancelCapitalMovement(10, 5, 2).subscribe({ error: () => (failed = true) });

    expect(failed).toBeTrue();
    expect(store.isSaving()).toBeFalse();
  });

  it('delegates the read-only projection to the API', () => {
    api.getInterestProjection.and.returnValue(of({ currentBalance: 50000000, periodicInterestRate: 0.01, expectedInterest: 500000 }));

    store.getInterestProjection(10, 5, 10000000).subscribe();

    expect(api.getInterestProjection).toHaveBeenCalledWith(10, 5, 10000000);
  });

  it('keeps legacy debts (no EF-05 fields) in the list unchanged', () => {
    const legacy = { ...debt, repaymentMode: undefined, periodicInterestRate: undefined } as DebtResponseDto;
    api.listDebts.and.returnValue(of({ content: [legacy], page: 0, size: 20, totalElements: 1, totalPages: 1 }));

    store.loadDebts(10).subscribe();

    expect(store.debts()[0].repaymentMode).toBeUndefined();
  });
});
