import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, switchMap, tap, throwError } from 'rxjs';

import {
  ApiErrorResponse,
  CapitalMovementResponse,
  CreateCapitalMovementRequest,
  CreateCapitalMovementResponse,
  InterestProjectionResponse,
  CreateManualDebtRequest,
  UpdateDebtBudgetPlanRequest,
  DebtListFilters,
  DebtPaymentListFilters,
  DebtPaymentReconciliation,
  DebtReconciliationPreviewRequest,
  DuplicatePaymentCheckResponse,
  ReconcileExpenseRequest,
  ProposedPaymentCandidatesQuery,
  ReconciliationCandidatesResponse,
  ReconciliationPreview,
  ReconciliationPreviewRequest,
  UnlinkReconciliationRequest,
  DebtPaymentResponseDto,
  DebtPaymentStatus,
  DebtPaymentType,
  DebtResponseDto,
  DebtSourceType,
  DebtState,
  ReclassifyDebtPaymentCashflowTreatmentRequest,
  RegisterDebtPaymentRequest,
  RegisterDebtPaymentResponseDto,
  UpdateDebtPaymentRequest
} from '../../shared/models';
import { FeatureFilterStorageService } from '../filters/feature-filter-storage.service';
import { AnalyticsStore } from '../analytics/analytics.store';
import { DebtsApiService } from './debts-api.service';

export interface DebtFilters {
  state: DebtState;
  sourceType: DebtSourceType | null;
  participantId: number | null;
  from: string | null;
  to: string | null;
  page: number;
  size: number;
  sort: string;
}

export interface PaymentFilters {
  from: string | null;
  to: string | null;
  paymentType: DebtPaymentType | null;
  status: DebtPaymentStatus;
  page: number;
  size: number;
  sort: string;
}

interface Pagination {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

const DEFAULT_DEBT_FILTERS: DebtFilters = {
  state: 'ACTIVE',
  sourceType: null,
  participantId: null,
  from: null,
  to: null,
  page: 0,
  size: 20,
  sort: 'startDate,desc'
};

const DEFAULT_PAYMENT_FILTERS: PaymentFilters = {
  from: null,
  to: null,
  paymentType: null,
  status: 'ACTIVE',
  page: 0,
  size: 20,
  sort: 'paymentDate,desc'
};
const DEBTS_FILTERS_FEATURE = 'debts';
const DEBT_STATES: DebtState[] = ['ACTIVE', 'PAID', 'CANCELLED'];
const DEBT_SOURCE_TYPES: Array<DebtSourceType | null> = [null, 'MANUAL', 'INSTALLMENT_EXPENSE'];
const PAYMENT_TYPES: Array<DebtPaymentType | null> = [null, 'INSTALLMENT', 'CAPITAL_PAYMENT'];
const PAYMENT_STATUSES: DebtPaymentStatus[] = ['ACTIVE', 'CANCELLED'];

export interface DebtsPersistedFilters {
  debtFilters: Omit<DebtFilters, 'page' | 'size'>;
  paymentFilters: Omit<PaymentFilters, 'page' | 'size'>;
}

@Injectable({ providedIn: 'root' })
export class DebtsStore {
  private readonly debtsApi = inject(DebtsApiService);
  private readonly filterStorage = inject(FeatureFilterStorageService);
  private readonly analyticsStore = inject(AnalyticsStore);
  private readonly currentAccountId = signal<number | null>(null);

  readonly debts = signal<DebtResponseDto[]>([]);
  readonly selectedDebt = signal<DebtResponseDto | null>(null);
  readonly payments = signal<DebtPaymentResponseDto[]>([]);
  /** EF-05: movimientos de capital de la deuda seleccionada (solo INTEREST_ONLY). */
  readonly capitalMovements = signal<CapitalMovementResponse[]>([]);
  readonly debtFilters = signal<DebtFilters>({ ...DEFAULT_DEBT_FILTERS });
  readonly paymentFilters = signal<PaymentFilters>({ ...DEFAULT_PAYMENT_FILTERS });
  readonly isLoadingDebts = signal(false);
  readonly isLoadingPayments = signal(false);
  readonly isSaving = signal(false);
  readonly error = signal<ApiErrorResponse | null>(null);
  readonly pagination = signal<Pagination>({ page: 0, size: 20, totalElements: 0, totalPages: 0 });

  loadDebts(
    accountId: number,
    filters?: Partial<DebtFilters>,
    options: { persist?: boolean } = {}
  ): Observable<DebtResponseDto[]> {
    this.ensureAccount(accountId);
    const nextFilters = normalizeDebtFilters({ ...this.debtFilters(), ...filters });
    this.debtFilters.set(nextFilters);

    if (options.persist) {
      this.persistFilters(accountId);
    }

    this.isLoadingDebts.set(true);
    this.error.set(null);

    return this.debtsApi.listDebts(accountId, nextFilters).pipe(
      tap((page) => this.pagination.set({
        page: page.page,
        size: page.size,
        totalElements: page.totalElements,
        totalPages: page.totalPages
      })),
      map((page) => page.content),
      tap((debts) => this.debts.set(debts)),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isLoadingDebts.set(false))
    );
  }

  getDebt(accountId: number, debtId: number): Observable<DebtResponseDto> {
    this.ensureAccount(accountId);
    this.isLoadingDebts.set(true);
    this.error.set(null);

    return this.debtsApi.getDebt(accountId, debtId).pipe(
      tap((debt) => {
        this.selectedDebt.set(debt);
        this.debts.update((debts) => debts.map((item) => (item.id === debt.id ? debt : item)));
      }),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isLoadingDebts.set(false))
    );
  }

  createManualDebt(accountId: number, request: CreateManualDebtRequest): Observable<DebtResponseDto[]> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);
    this.error.set(null);

    return this.debtsApi.createManualDebt(accountId, request).pipe(
      switchMap(() => this.loadDebts(accountId)),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isSaving.set(false))
    );
  }

  updateBudgetPlan(accountId: number, debtId: number, request: UpdateDebtBudgetPlanRequest): Observable<DebtResponseDto[]> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);
    this.error.set(null);
    return this.debtsApi.updateBudgetPlan(accountId, debtId, request).pipe(
      switchMap(() => this.loadDebts(accountId)),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isSaving.set(false))
    );
  }

  cancelDebt(accountId: number, debtId: number): Observable<DebtResponseDto[]> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);
    this.error.set(null);

    return this.debtsApi.cancelDebt(accountId, debtId).pipe(
      switchMap(() => this.loadDebts(accountId)),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isSaving.set(false))
    );
  }

  loadPayments(
    accountId: number,
    debtId: number,
    filters?: Partial<PaymentFilters>,
    options: { persist?: boolean } = {}
  ): Observable<DebtPaymentResponseDto[]> {
    this.ensureAccount(accountId);
    const nextFilters = normalizePaymentFilters({ ...this.paymentFilters(), ...filters });
    this.paymentFilters.set(nextFilters);

    if (options.persist) {
      this.persistFilters(accountId);
    }

    this.isLoadingPayments.set(true);
    this.error.set(null);

    return this.debtsApi.listPayments(accountId, debtId, nextFilters).pipe(
      map((page) => page.content),
      tap((payments) => this.payments.set(payments)),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isLoadingPayments.set(false))
    );
  }

  getPayment(accountId: number, debtId: number, paymentId: number): Observable<DebtPaymentResponseDto> {
    this.ensureAccount(accountId);
    this.error.set(null);
    return this.debtsApi.getPayment(accountId, debtId, paymentId).pipe(
      tap((payment) => this.payments.update((items) => items.some((item) => item.id === payment.id)
        ? items.map((item) => item.id === payment.id ? payment : item)
        : [payment, ...items])),
      catchError((error: unknown) => this.handleError(error))
    );
  }

  registerPayment(accountId: number, debtId: number, request: RegisterDebtPaymentRequest): Observable<RegisterDebtPaymentResponseDto> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);
    this.error.set(null);

    return this.debtsApi.registerPayment(accountId, debtId, request).pipe(
      tap(() => {
        if (request.reconcileExpense) {
          this.analyticsStore.clear();
        }
      }),
      tap((response) => {
        this.selectedDebt.set(response.debt);
        this.debts.update((debts) => debts.map((debt) => (debt.id === response.debt.id ? response.debt : debt)));
      }),
      switchMap((response) =>
        this.loadDebts(accountId).pipe(
          switchMap(() => this.loadPayments(accountId, debtId)),
          map(() => response)
        )
      ),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isSaving.set(false))
    );
  }

  updatePayment(
    accountId: number,
    debtId: number,
    paymentId: number,
    request: UpdateDebtPaymentRequest
  ): Observable<RegisterDebtPaymentResponseDto> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);
    this.error.set(null);

    return this.debtsApi.updatePayment(accountId, debtId, paymentId, request).pipe(
      tap((response) => this.selectedDebt.set(response.debt)),
      switchMap((response) => this.refreshAfterPaymentChange(accountId, debtId).pipe(map(() => response))),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isSaving.set(false))
    );
  }

  cancelPayment(accountId: number, debtId: number, paymentId: number): Observable<void> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);
    this.error.set(null);

    return this.debtsApi.cancelPayment(accountId, debtId, paymentId).pipe(
      switchMap(() => this.refreshAfterPaymentChange(accountId, debtId)),
      map(() => undefined),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isSaving.set(false))
    );
  }

  /**
   * Changes only the cash-flow treatment of a payment. Cash analytics change, so the cached dashboard data is dropped
   * (the dashboard reloads when opened) and the payment history is refreshed from the server.
   */
  reclassifyPaymentCashflowTreatment(
    accountId: number,
    debtId: number,
    paymentId: number,
    request: ReclassifyDebtPaymentCashflowTreatmentRequest
  ): Observable<DebtPaymentResponseDto> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);
    this.error.set(null);

    return this.debtsApi.reclassifyPaymentCashflowTreatment(accountId, debtId, paymentId, request).pipe(
      tap(() => this.analyticsStore.clear()),
      switchMap((payment) => this.loadPayments(accountId, debtId).pipe(map(() => payment))),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isSaving.set(false))
    );
  }

  // --- EF-03 ---

  listReconciliationCandidates(
    accountId: number,
    debtId: number,
    paymentId: number,
    range: { from?: string | null; to?: string | null } = {}
  ): Observable<ReconciliationCandidatesResponse> {
    this.ensureAccount(accountId);
    return this.debtsApi.listReconciliationCandidates(accountId, debtId, paymentId, range);
  }

  listProposedPaymentReconciliationCandidates(
    accountId: number,
    debtId: number,
    query: ProposedPaymentCandidatesQuery
  ): Observable<ReconciliationCandidatesResponse> {
    this.ensureAccount(accountId);
    return this.debtsApi.listProposedPaymentReconciliationCandidates(accountId, debtId, query);
  }

  previewReconciliation(
    accountId: number,
    debtId: number,
    paymentId: number,
    request: ReconciliationPreviewRequest
  ): Observable<ReconciliationPreview> {
    this.ensureAccount(accountId);
    return this.debtsApi.previewReconciliation(accountId, debtId, paymentId, request);
  }

  previewDebtReconciliation(
    accountId: number,
    debtId: number,
    request: DebtReconciliationPreviewRequest
  ): Observable<ReconciliationPreview> {
    this.ensureAccount(accountId);
    return this.debtsApi.previewDebtReconciliation(accountId, debtId, request);
  }

  getPaymentReconciliation(accountId: number, debtId: number, paymentId: number): Observable<DebtPaymentReconciliation> {
    this.ensureAccount(accountId);
    return this.debtsApi.getPaymentReconciliation(accountId, debtId, paymentId);
  }

  checkPossibleDuplicatePayment(
    accountId: number,
    debtId: number,
    paymentDate: string,
    amount: number
  ): Observable<DuplicatePaymentCheckResponse> {
    this.ensureAccount(accountId);
    return this.debtsApi.checkPossibleDuplicatePayment(accountId, debtId, paymentDate, amount);
  }

  /**
   * Links an existing expense to an existing payment. Cash and conceptual analytics change, so the cached dashboard
   * is dropped and the payments/debt are refreshed from the server. Errors keep the dialog open (see `error`).
   */
  reconcilePayment(
    accountId: number,
    debtId: number,
    paymentId: number,
    request: ReconcileExpenseRequest
  ): Observable<DebtPaymentReconciliation> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);
    this.error.set(null);

    return this.debtsApi.reconcilePayment(accountId, debtId, paymentId, request).pipe(
      tap(() => this.analyticsStore.clear()),
      switchMap((reconciliation) => this.refreshAfterPaymentChange(accountId, debtId).pipe(map(() => reconciliation))),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isSaving.set(false))
    );
  }

  unlinkPaymentReconciliation(
    accountId: number,
    debtId: number,
    paymentId: number,
    request: UnlinkReconciliationRequest
  ): Observable<void> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);
    this.error.set(null);

    return this.debtsApi.unlinkPaymentReconciliation(accountId, debtId, paymentId, request).pipe(
      tap(() => this.analyticsStore.clear()),
      switchMap(() => this.refreshAfterPaymentChange(accountId, debtId)),
      map(() => undefined),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isSaving.set(false))
    );
  }

  private refreshAfterPaymentChange(accountId: number, debtId: number): Observable<unknown> {
    return this.debtsApi.getDebt(accountId, debtId).pipe(
      tap((debt) => this.selectedDebt.set(debt)),
      switchMap(() => this.loadDebts(accountId)),
      switchMap(() => this.loadPayments(accountId, debtId))
    );
  }

  // --- EF-05: movimientos de capital y proyección ---
  // Estos métodos NO escriben en `error` (el componente muestra el 422 junto a su formulario) y relanzan el error original.

  loadCapitalMovements(accountId: number, debtId: number): Observable<CapitalMovementResponse[]> {
    this.ensureAccount(accountId);

    return this.debtsApi.listCapitalMovements(accountId, debtId).pipe(
      map((movements) => (Array.isArray(movements) ? movements : [])),
      tap((movements) => this.capitalMovements.set(movements))
    );
  }

  createCapitalMovement(
    accountId: number,
    debtId: number,
    request: CreateCapitalMovementRequest
  ): Observable<CreateCapitalMovementResponse> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);

    return this.debtsApi.createCapitalMovement(accountId, debtId, request).pipe(
      tap((response) => {
        this.analyticsStore.clear();
        this.selectedDebt.set(response.debt);
        this.debts.update((debts) => debts.map((debt) => (debt.id === response.debt.id ? response.debt : debt)));
      }),
      switchMap((response) => this.loadCapitalMovements(accountId, debtId).pipe(map(() => response))),
      finalize(() => this.isSaving.set(false))
    );
  }

  cancelCapitalMovement(accountId: number, debtId: number, movementId: number): Observable<void> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);

    return this.debtsApi.cancelCapitalMovement(accountId, debtId, movementId).pipe(
      tap(() => this.analyticsStore.clear()),
      switchMap(() => this.debtsApi.getDebt(accountId, debtId)),
      tap((debt) => {
        this.selectedDebt.set(debt);
        this.debts.update((debts) => debts.map((item) => (item.id === debt.id ? debt : item)));
      }),
      switchMap(() => this.loadCapitalMovements(accountId, debtId)),
      map(() => undefined),
      finalize(() => this.isSaving.set(false))
    );
  }

  /** Solo lectura: no registra nada. */
  getInterestProjection(accountId: number, debtId: number, extraCapital?: number | null): Observable<InterestProjectionResponse> {
    this.ensureAccount(accountId);
    return this.debtsApi.getInterestProjection(accountId, debtId, extraCapital);
  }

  loadPersistedFilters(accountId: number): DebtsPersistedFilters {
    this.ensureAccount(accountId);
    const saved = this.filterStorage.getFilters<Partial<DebtsPersistedFilters>>(DEBTS_FILTERS_FEATURE, accountId);
    const debtFilters = normalizeDebtFilters({ ...DEFAULT_DEBT_FILTERS, ...saved?.debtFilters });
    const paymentFilters = normalizePaymentFilters({ ...DEFAULT_PAYMENT_FILTERS, ...saved?.paymentFilters });

    this.debtFilters.set(debtFilters);
    this.paymentFilters.set(paymentFilters);

    return {
      debtFilters: debtFiltersForStorage(debtFilters),
      paymentFilters: paymentFiltersForStorage(paymentFilters)
    };
  }

  clearPersistedFilters(accountId: number): DebtsPersistedFilters {
    this.ensureAccount(accountId);
    this.filterStorage.clearFilters(DEBTS_FILTERS_FEATURE, accountId);
    const debtFilters = { ...DEFAULT_DEBT_FILTERS };
    const paymentFilters = { ...DEFAULT_PAYMENT_FILTERS };

    this.debtFilters.set(debtFilters);
    this.paymentFilters.set(paymentFilters);

    return {
      debtFilters: debtFiltersForStorage(debtFilters),
      paymentFilters: paymentFiltersForStorage(paymentFilters)
    };
  }

  clear(): void {
    this.currentAccountId.set(null);
    this.debts.set([]);
    this.selectedDebt.set(null);
    this.payments.set([]);
    this.capitalMovements.set([]);
    this.debtFilters.set({ ...DEFAULT_DEBT_FILTERS });
    this.paymentFilters.set({ ...DEFAULT_PAYMENT_FILTERS });
    this.pagination.set({ page: 0, size: 20, totalElements: 0, totalPages: 0 });
    this.error.set(null);
  }

  private ensureAccount(accountId: number): void {
    if (this.currentAccountId() === accountId) {
      return;
    }

    this.currentAccountId.set(accountId);
    this.debts.set([]);
    this.selectedDebt.set(null);
    this.payments.set([]);
    this.capitalMovements.set([]);
    this.debtFilters.set({ ...DEFAULT_DEBT_FILTERS });
    this.paymentFilters.set({ ...DEFAULT_PAYMENT_FILTERS });
    this.pagination.set({ page: 0, size: 20, totalElements: 0, totalPages: 0 });
    this.error.set(null);
  }

  private persistFilters(accountId: number): void {
    this.filterStorage.setFilters<DebtsPersistedFilters>(DEBTS_FILTERS_FEATURE, accountId, {
      debtFilters: debtFiltersForStorage(this.debtFilters()),
      paymentFilters: paymentFiltersForStorage(this.paymentFilters())
    });
  }

  /** Descarta el error del panel cuando un diálogo o formulario ya lo muestra junto a su acción (un solo mensaje por error). */
  clearError(): void {
    this.error.set(null);
  }

  private handleError(error: unknown): Observable<never> {
    this.error.set(toApiError(error));
    return throwError(() => error);
  }
}

function normalizeDebtFilters(filters: Partial<DebtFilters>): DebtFilters {
  return {
    state: DEBT_STATES.includes(filters.state as DebtState) ? (filters.state as DebtState) : 'ACTIVE',
    sourceType: DEBT_SOURCE_TYPES.includes(filters.sourceType ?? null) ? filters.sourceType ?? null : null,
    participantId: numberOrNull(filters.participantId),
    from: stringOrNull(filters.from),
    to: stringOrNull(filters.to),
    page: numberOrDefault(filters.page, 0),
    size: numberOrDefault(filters.size, 20),
    sort: typeof filters.sort === 'string' && filters.sort ? filters.sort : 'startDate,desc'
  };
}

function normalizePaymentFilters(filters: Partial<PaymentFilters>): PaymentFilters {
  return {
    from: stringOrNull(filters.from),
    to: stringOrNull(filters.to),
    paymentType: PAYMENT_TYPES.includes(filters.paymentType ?? null) ? filters.paymentType ?? null : null,
    status: PAYMENT_STATUSES.includes(filters.status as DebtPaymentStatus) ? (filters.status as DebtPaymentStatus) : 'ACTIVE',
    page: numberOrDefault(filters.page, 0),
    size: numberOrDefault(filters.size, 20),
    sort: typeof filters.sort === 'string' && filters.sort ? filters.sort : 'paymentDate,desc'
  };
}

function debtFiltersForStorage(filters: DebtFilters): Omit<DebtFilters, 'page' | 'size'> {
  return {
    state: filters.state,
    sourceType: filters.sourceType,
    participantId: filters.participantId,
    from: filters.from,
    to: filters.to,
    sort: filters.sort
  };
}

function paymentFiltersForStorage(filters: PaymentFilters): Omit<PaymentFilters, 'page' | 'size'> {
  return {
    from: filters.from,
    to: filters.to,
    paymentType: filters.paymentType,
    status: filters.status,
    sort: filters.sort
  };
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function numberOrDefault(value: unknown, fallback: number): number {
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric >= 0 ? numeric : fallback;
}

function toApiError(error: unknown): ApiErrorResponse {
  if (error && typeof error === 'object' && 'error' in error) {
    const maybeHttpError = error as { error?: unknown; status?: number; statusText?: string; url?: string | null };

    if (isApiErrorResponse(maybeHttpError.error)) {
      return maybeHttpError.error;
    }

    return {
      timestamp: new Date().toISOString(),
      status: maybeHttpError.status ?? 0,
      error: maybeHttpError.statusText ?? 'Error',
      code: 'HTTP_ERROR',
      message: 'No fue posible completar la solicitud.',
      path: maybeHttpError.url ?? '',
      correlationId: null,
      details: []
    };
  }

  return {
    timestamp: new Date().toISOString(),
    status: 0,
    error: 'Error',
    code: 'UNKNOWN_ERROR',
    message: 'No fue posible completar la solicitud.',
    path: '',
    correlationId: null,
    details: []
  };
}

function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  return Boolean(value && typeof value === 'object' && 'code' in value && 'message' in value);
}
