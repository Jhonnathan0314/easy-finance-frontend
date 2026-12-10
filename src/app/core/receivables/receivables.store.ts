import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, tap, throwError } from 'rxjs';

import {
  CounterpartyResult,
  CounterpartyStatus,
  CounterpartyView,
  CreateCounterpartyRequest,
  CreateReceivableRequest,
  MovementBody,
  MovementResult,
  PreviewResult,
  RecMovementView,
  ReceivableListFilters,
  ReceivableResult,
  ReceivableState,
  ReceivableView,
  ReceivablesSummary,
  TermsBody,
  TermsResult,
  TermsView,
  UpdateCounterpartyRequest
} from '../../shared/models';
import { ReceivablesApiService } from './receivables-api.service';

/**
 * EF-06: estado de cuentas por cobrar. Los métodos de escritura relanzan el error original (cada componente lo traduce y
 * lo muestra junto a su formulario) y NO reintentan nunca por su cuenta: la clave de idempotencia la decide el componente.
 */
@Injectable({ providedIn: 'root' })
export class ReceivablesStore {
  private readonly apiService = inject(ReceivablesApiService);
  private currentAccountId: number | null = null;

  readonly receivables = signal<ReceivableView[]>([]);
  readonly pagination = signal({ page: 0, size: 20, totalElements: 0, totalPages: 0 });
  readonly stateFilter = signal<ReceivableState | null>('ACTIVE');
  readonly summary = signal<ReceivablesSummary | null>(null);
  readonly counterparties = signal<CounterpartyView[]>([]);
  readonly selected = signal<ReceivableView | null>(null);
  readonly movements = signal<RecMovementView[]>([]);
  readonly terms = signal<TermsView[]>([]);
  readonly isLoading = signal(false);
  readonly isLoadingSummary = signal(false);
  readonly isLoadingDetail = signal(false);
  readonly isSaving = signal(false);
  /** Último error de carga (no de escritura). Los errores de escritura los gestiona el componente. */
  readonly loadError = signal<unknown>(null);

  loadReceivables(accountId: number, filters: ReceivableListFilters = {}): Observable<unknown> {
    this.ensureAccount(accountId);
    this.isLoading.set(true);
    this.loadError.set(null);
    const effective = { state: this.stateFilter(), size: 20, sort: 'outstanding' as const, descending: true, ...filters };

    return this.apiService.listReceivables(accountId, effective).pipe(
      tap((page) => {
        this.receivables.set(page.items);
        this.pagination.set({ page: page.page, size: page.size, totalElements: page.totalElements, totalPages: page.totalPages });
      }),
      catchError((error: unknown) => this.failLoad(error)),
      finalize(() => this.isLoading.set(false))
    );
  }

  loadSummary(accountId: number): Observable<ReceivablesSummary> {
    this.ensureAccount(accountId);
    this.isLoadingSummary.set(true);

    return this.apiService.getSummary(accountId).pipe(
      tap((summary) => this.summary.set(summary)),
      catchError((error: unknown) => this.failLoad(error)),
      finalize(() => this.isLoadingSummary.set(false))
    );
  }

  loadCounterparties(accountId: number, status: CounterpartyStatus | null = null): Observable<CounterpartyView[]> {
    this.ensureAccount(accountId);

    return this.apiService.listCounterparties(accountId, status).pipe(
      tap((list) => this.counterparties.set(list)),
      catchError((error: unknown) => this.failLoad(error))
    );
  }

  createCounterparty(accountId: number, request: CreateCounterpartyRequest): Observable<CounterpartyResult> {
    return this.write(this.apiService.createCounterparty(accountId, request));
  }

  updateCounterparty(accountId: number, id: number, request: UpdateCounterpartyRequest): Observable<CounterpartyView> {
    return this.write(this.apiService.updateCounterparty(accountId, id, request));
  }

  deactivateCounterparty(accountId: number, id: number, key: string): Observable<CounterpartyResult> {
    return this.write(this.apiService.deactivateCounterparty(accountId, id, key));
  }

  reactivateCounterparty(accountId: number, id: number, key: string): Observable<CounterpartyResult> {
    return this.write(this.apiService.reactivateCounterparty(accountId, id, key));
  }

  createReceivable(accountId: number, request: CreateReceivableRequest): Observable<ReceivableResult> {
    return this.write(this.apiService.createReceivable(accountId, request));
  }

  loadDetail(accountId: number, id: number): Observable<ReceivableView> {
    this.ensureAccount(accountId);
    this.isLoadingDetail.set(true);
    this.loadError.set(null);

    return this.apiService.getReceivable(accountId, id).pipe(
      tap((receivable) => this.selected.set(receivable)),
      catchError((error: unknown) => this.failLoad(error)),
      finalize(() => this.isLoadingDetail.set(false))
    );
  }

  loadMovements(accountId: number, id: number): Observable<RecMovementView[]> {
    return this.apiService.listMovements(accountId, id).pipe(
      tap((list) => this.movements.set(list)),
      catchError((error: unknown) => this.failLoad(error))
    );
  }

  loadTerms(accountId: number, id: number): Observable<TermsView[]> {
    return this.apiService.listTerms(accountId, id).pipe(
      tap((list) => this.terms.set(list)),
      catchError((error: unknown) => this.failLoad(error))
    );
  }

  previewMovement(accountId: number, id: number, movement: MovementBody): Observable<PreviewResult> {
    return this.apiService.previewMovement(accountId, id, movement);
  }

  previewReplacement(accountId: number, id: number, movementId: number, movement: MovementBody, reason: string): Observable<PreviewResult> {
    return this.apiService.previewReplacement(accountId, id, movementId, movement, reason);
  }

  registerMovement(accountId: number, id: number, body: { idempotencyKey: string; movement: MovementBody; previewHash?: string | null }): Observable<MovementResult> {
    return this.write(this.apiService.registerMovement(accountId, id, body), (result) => this.applyReceivable(result.receivable));
  }

  replaceMovement(
    accountId: number,
    id: number,
    movementId: number,
    body: { idempotencyKey: string; movement: MovementBody; reason: string; previewHash?: string | null }
  ): Observable<MovementResult> {
    return this.write(this.apiService.replaceMovement(accountId, id, movementId, body), (result) => this.applyReceivable(result.receivable));
  }

  cancelMovement(accountId: number, id: number, movementId: number, key: string, reason: string) {
    return this.write(this.apiService.cancelMovement(accountId, id, movementId, key, reason), (result) => this.applyReceivable(result.receivable));
  }

  cancelReceivable(accountId: number, id: number, key: string, reason: string): Observable<ReceivableResult> {
    return this.write(this.apiService.cancelReceivable(accountId, id, key, reason), (result) => this.applyReceivable(result.receivable));
  }

  registerTerms(accountId: number, id: number, key: string, terms: TermsBody): Observable<TermsResult> {
    return this.write(this.apiService.registerTerms(accountId, id, key, terms));
  }

  voidTerms(accountId: number, id: number, versionId: number, key: string, reason: string) {
    return this.write(this.apiService.voidTerms(accountId, id, versionId, key, reason));
  }

  clear(): void {
    this.currentAccountId = null;
    this.receivables.set([]);
    this.summary.set(null);
    this.counterparties.set([]);
    this.selected.set(null);
    this.movements.set([]);
    this.terms.set([]);
    this.loadError.set(null);
  }

  private applyReceivable(receivable: ReceivableView): void {
    this.selected.set(receivable);
    this.receivables.update((list) => list.map((item) => (item.id === receivable.id ? { ...item, ...receivable } : item)));
  }

  private write<T>(source: Observable<T>, onSuccess?: (result: T) => void): Observable<T> {
    this.isSaving.set(true);

    return source.pipe(
      tap((result) => onSuccess?.(result)),
      finalize(() => this.isSaving.set(false))
    );
  }

  private failLoad(error: unknown): Observable<never> {
    this.loadError.set(error);
    return throwError(() => error);
  }

  private ensureAccount(accountId: number): void {
    if (this.currentAccountId !== null && this.currentAccountId !== accountId) {
      this.clear();
    }

    this.currentAccountId = accountId;
  }
}
