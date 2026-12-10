import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { counterparty, movement, previewResult, receivable, summary } from '../../features/receivables/receivables.fixtures';
import { ReceivablesApiService } from './receivables-api.service';
import { ReceivablesStore } from './receivables.store';

describe('ReceivablesStore (EF-06)', () => {
  let api: jasmine.SpyObj<ReceivablesApiService>;
  let store: ReceivablesStore;

  beforeEach(() => {
    api = jasmine.createSpyObj<ReceivablesApiService>('ReceivablesApiService', [
      'listReceivables', 'getSummary', 'listCounterparties', 'createCounterparty', 'updateCounterparty', 'deactivateCounterparty', 'reactivateCounterparty',
      'createReceivable', 'getReceivable', 'listMovements', 'listTerms', 'previewMovement', 'previewReplacement', 'registerMovement', 'replaceMovement',
      'cancelMovement', 'cancelReceivable', 'registerTerms', 'voidTerms'
    ]);
    TestBed.configureTestingModule({ providers: [ReceivablesStore, { provide: ReceivablesApiService, useValue: api }] });
    store = TestBed.inject(ReceivablesStore);
  });

  it('loads receivables with defaults (active, by outstanding desc) and stores pagination', () => {
    api.listReceivables.and.returnValue(of({ items: [receivable], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    store.loadReceivables(1).subscribe();
    expect(api.listReceivables).toHaveBeenCalledWith(1, jasmine.objectContaining({ state: 'ACTIVE', sort: 'outstanding', descending: true }));
    expect(store.receivables()).toEqual([receivable]);
    expect(store.pagination().totalElements).toBe(1);
    expect(store.isLoading()).toBeFalse();
  });

  it('keeps loading flag consistent and exposes load errors', () => {
    const error = { status: 500 };
    api.listReceivables.and.returnValue(throwError(() => error));
    let received: unknown;
    store.loadReceivables(1).subscribe({ error: (e) => (received = e) });
    expect(received).toBe(error);
    expect(store.loadError()).toBe(error);
    expect(store.isLoading()).toBeFalse();
  });

  it('loads summary, counterparties, detail, movements and terms', () => {
    api.getSummary.and.returnValue(of(summary));
    api.listCounterparties.and.returnValue(of([counterparty]));
    api.getReceivable.and.returnValue(of(receivable));
    api.listMovements.and.returnValue(of([movement()]));
    api.listTerms.and.returnValue(of([]));
    store.loadSummary(1).subscribe();
    store.loadCounterparties(1, 'ACTIVE').subscribe();
    store.loadDetail(1, 5).subscribe();
    store.loadMovements(1, 5).subscribe();
    store.loadTerms(1, 5).subscribe();
    expect(store.summary()).toBe(summary);
    expect(store.counterparties()).toEqual([counterparty]);
    expect(store.selected()).toBe(receivable);
    expect(store.movements().length).toBe(1);
    expect(api.listCounterparties).toHaveBeenCalledWith(1, 'ACTIVE');
  });

  it('clears state when the account changes', () => {
    api.getReceivable.and.returnValue(of(receivable));
    store.loadDetail(1, 5).subscribe();
    api.getSummary.and.returnValue(of(summary));
    store.loadSummary(2).subscribe();
    expect(store.selected()).toBeNull();
  });

  it('register movement updates the selected receivable and relays the original error without retrying', () => {
    const updated = { ...receivable, amounts: { ...receivable.amounts, outstandingPrincipal: 1 } };
    api.registerMovement.and.returnValue(of({ movement: movement(), replaced: null, receivable: updated, warnings: [], replayed: false }));
    store.registerMovement(1, 5, { idempotencyKey: 'key-12345678', movement: { type: 'COLLECTION', capitalAmount: 1, datePrecision: 'UNKNOWN' }, previewHash: previewResult.previewHash }).subscribe();
    expect(store.selected()?.amounts.outstandingPrincipal).toBe(1);
    expect(store.isSaving()).toBeFalse();

    const error = { status: 409, error: { code: 'RECEIVABLE_PREVIEW_STALE' } };
    api.registerMovement.and.returnValue(throwError(() => error));
    let received: unknown;
    store.registerMovement(1, 5, { idempotencyKey: 'key-12345678', movement: { type: 'COLLECTION', capitalAmount: 1, datePrecision: 'UNKNOWN' } }).subscribe({ error: (e) => (received = e) });
    expect(received).toBe(error);
    expect(api.registerMovement).toHaveBeenCalledTimes(2);
    expect(store.isSaving()).toBeFalse();
  });

  it('cancel receivable and cancel movement update the selected receivable', () => {
    const cancelled = { ...receivable, state: 'CANCELLED' as const };
    api.cancelReceivable.and.returnValue(of({ receivable: cancelled, replayed: false }));
    store.cancelReceivable(1, 5, 'key-12345678', 'motivo válido').subscribe();
    expect(store.selected()?.state).toBe('CANCELLED');
    api.cancelMovement.and.returnValue(of({ movement: movement({ status: 'CANCELLED' }), receivable }));
    store.cancelMovement(1, 5, 11, 'key-12345678', 'motivo válido').subscribe();
    expect(store.selected()?.state).toBe('ACTIVE');
  });

  it('delegates counterparty and terms writes', () => {
    api.createCounterparty.and.returnValue(of({ counterparty, replayed: false }));
    store.createCounterparty(1, { idempotencyKey: 'key-12345678', name: 'A' }).subscribe();
    expect(api.createCounterparty).toHaveBeenCalled();
    api.registerTerms.and.returnValue(of({ terms: {} as never, voided: null, replayed: false }));
    store.registerTerms(1, 5, 'key-12345678', { scope: 'AMENDMENT', scheduleKind: 'UNSPECIFIED', interestPolicy: 'UNKNOWN', effectivePrecision: 'UNKNOWN', reason: 'x' }).subscribe();
    expect(api.registerTerms).toHaveBeenCalledWith(1, 5, 'key-12345678', jasmine.objectContaining({ scope: 'AMENDMENT' }));
  });
});
