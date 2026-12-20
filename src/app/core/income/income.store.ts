import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, switchMap, tap, throwError } from 'rxjs';

import {
  ApiErrorResponse,
  BulkAssignIncomePeriodResult,
  CreateIncomeRequest,
  FinancialPeriodInput,
  IncomePeriodBasis,
  DuplicateIncomeRequest,
  IncomeListFilters,
  IncomeResponseDto,
  IncomeStatus,
  PeriodType,
  UpdateIncomeRequest
} from '../../shared/models';
import { FeatureFilterStorageService } from '../filters/feature-filter-storage.service';
import { FinancialDataInvalidator } from '../state/financial-data-invalidator';
import { GlobalErrorStore } from '../state/global-error.store';
import { IncomeApiService } from './income-api.service';

export interface IncomeFilters {
  year: number | null;
  month: number | null;
  /** EF-07: ausentes en modo calendario (comportamiento histórico). */
  periodType?: PeriodType;
  cycleStartDay?: number;
  /** CICLOS-01 F1: ASSIGNED (período asignado, por defecto) o RECEIVED (fecha de recepción). */
  basis?: IncomePeriodBasis;
  from: string | null;
  to: string | null;
  search: string | null;
  categoryIds: number[] | null;
  participantId: number | null;
  status: IncomeStatus;
  page: number;
  size: number;
  sort: string;
}

interface IncomePagination {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

const DEFAULT_FILTERS: IncomeFilters = {
  year: null,
  month: null,
  basis: 'ASSIGNED',
  from: null,
  to: null,
  search: null,
  categoryIds: null,
  participantId: null,
  status: 'ACTIVE',
  page: 0,
  size: 20,
  sort: 'incomeDate,desc'
};
const INCOME_FILTERS_FEATURE = 'income';
const INCOME_STATUSES: IncomeStatus[] = ['ACTIVE', 'CANCELLED'];

@Injectable({ providedIn: 'root' })
export class IncomeStore {
  private readonly incomeApi = inject(IncomeApiService);
  private readonly filterStorage = inject(FeatureFilterStorageService);
  private readonly globalError = inject(GlobalErrorStore);
  private readonly invalidator = inject(FinancialDataInvalidator);
  private readonly currentAccountId = signal<number | null>(null);

  readonly incomes = signal<IncomeResponseDto[]>([]);
  readonly selectedIncome = signal<IncomeResponseDto | null>(null);
  readonly filters = signal<IncomeFilters>({ ...DEFAULT_FILTERS });
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly error = signal<ApiErrorResponse | null>(null);
  readonly pagination = signal<IncomePagination>({ page: 0, size: 20, totalElements: 0, totalPages: 0 });

  loadIncomes(
    accountId: number,
    filters?: Partial<IncomeFilters>,
    options: { persist?: boolean } = {}
  ): Observable<IncomeResponseDto[]> {
    this.ensureAccount(accountId);
    const nextFilters = normalizeIncomeFilters({ ...this.filters(), ...filters });
    this.filters.set(nextFilters);

    if (options.persist) {
      this.filterStorage.setFilters(INCOME_FILTERS_FEATURE, accountId, filtersForStorage(nextFilters));
    }

    this.isLoading.set(true);
    this.error.set(null);

    return this.incomeApi.listIncomes(accountId, nextFilters).pipe(
      tap((page) =>
        this.pagination.set({
          page: page.page,
          size: page.size,
          totalElements: page.totalElements,
          totalPages: page.totalPages
        })
      ),
      map((page) => page.content),
      tap((incomes) => this.incomes.set(incomes)),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isLoading.set(false))
    );
  }

  createIncome(accountId: number, request: CreateIncomeRequest): Observable<IncomeResponseDto[]> {
    return this.saveAndRefresh(accountId, this.incomeApi.createIncome(accountId, request));
  }

  updateIncome(accountId: number, incomeId: number, request: UpdateIncomeRequest): Observable<IncomeResponseDto[]> {
    return this.saveAndRefresh(accountId, this.incomeApi.updateIncome(accountId, incomeId, request));
  }

  duplicateIncome(accountId: number, incomeId: number, request: DuplicateIncomeRequest): Observable<IncomeResponseDto> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);
    this.error.set(null);

    return this.incomeApi.duplicateIncome(accountId, incomeId, request).pipe(
      tap(() => this.invalidator.invalidateAfterIncomeChange()),
      switchMap((income) =>
        this.loadIncomes(accountId).pipe(
          tap(() => this.selectedIncome.set(income)),
          map(() => income)
        )
      ),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isSaving.set(false))
    );
  }

  /** Cambia el período de un ingreso (AUTO limpia) y refresca el listado. */
  assignPeriod(accountId: number, incomeId: number, financialPeriod: FinancialPeriodInput): Observable<IncomeResponseDto[]> {
    return this.saveAndRefresh(accountId, this.incomeApi.updateIncomePeriod(accountId, incomeId, financialPeriod), true);
  }

  /** Asignación masiva: devuelve el resumen del backend tras refrescar el listado. */
  assignPeriods(accountId: number, incomeIds: number[], financialPeriod: FinancialPeriodInput): Observable<BulkAssignIncomePeriodResult> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);
    this.error.set(null);

    return this.incomeApi.assignPeriods(accountId, incomeIds, financialPeriod).pipe(
      tap(() => this.invalidator.invalidateAfterIncomeChange()),
      switchMap((result) => this.loadIncomes(accountId).pipe(map(() => result))),
      catchError((error: unknown) => this.handleError(error, true)),
      finalize(() => this.isSaving.set(false))
    );
  }

  cancelIncome(accountId: number, incomeId: number): Observable<IncomeResponseDto[]> {
    return this.saveAndRefresh(accountId, this.incomeApi.cancelIncome(accountId, incomeId));
  }

  getIncome(accountId: number, incomeId: number): Observable<IncomeResponseDto> {
    this.ensureAccount(accountId);
    this.isLoading.set(true);
    this.error.set(null);

    return this.incomeApi.getIncome(accountId, incomeId).pipe(
      tap((income) => {
        this.selectedIncome.set(income);
        this.incomes.update((incomes) => incomes.map((item) => (item.id === income.id ? income : item)));
      }),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.isLoading.set(false))
    );
  }

  loadPersistedFilters(accountId: number): IncomeFilters {
    this.ensureAccount(accountId);
    const saved = this.filterStorage.getFilters<Partial<IncomeFilters>>(INCOME_FILTERS_FEATURE, accountId);
    const filters = saved
      ? normalizeIncomeFilters({ ...DEFAULT_FILTERS, ...saved, participantId: null, status: DEFAULT_FILTERS.status })
      : { ...DEFAULT_FILTERS };

    this.filters.set(filters);
    return filters;
  }

  clearPersistedFilters(accountId: number): IncomeFilters {
    this.ensureAccount(accountId);
    this.filterStorage.clearFilters(INCOME_FILTERS_FEATURE, accountId);
    const filters = { ...DEFAULT_FILTERS };
    this.filters.set(filters);

    return filters;
  }

  clear(): void {
    this.currentAccountId.set(null);
    this.incomes.set([]);
    this.selectedIncome.set(null);
    this.filters.set({ ...DEFAULT_FILTERS });
    this.pagination.set({ page: 0, size: 20, totalElements: 0, totalPages: 0 });
    this.error.set(null);
  }

  private saveAndRefresh(accountId: number, request$: Observable<unknown>, periodPanelError = false): Observable<IncomeResponseDto[]> {
    this.ensureAccount(accountId);
    this.isSaving.set(true);
    this.error.set(null);

    return request$.pipe(
      tap(() => this.invalidator.invalidateAfterIncomeChange()),
      switchMap(() => this.loadIncomes(accountId)),
      catchError((error: unknown) => this.handleError(error, periodPanelError)),
      finalize(() => this.isSaving.set(false))
    );
  }

  private ensureAccount(accountId: number): void {
    if (this.currentAccountId() === accountId) {
      return;
    }

    this.currentAccountId.set(accountId);
    this.incomes.set([]);
    this.selectedIncome.set(null);
    this.filters.set({ ...DEFAULT_FILTERS });
    this.pagination.set({ page: 0, size: 20, totalElements: 0, totalPages: 0 });
    this.error.set(null);
  }

  /** `shownInPanel`: el panel de período ya muestra el mensaje; se retira el aviso global duplicado (solo para esas operaciones). */
  private handleError(error: unknown, shownInPanel = false): Observable<never> {
    this.error.set(toApiError(error));
    if (shownInPanel) {
      this.globalError.clear();
    }
    return throwError(() => error);
  }
}

function normalizeIncomeFilters(filters: Partial<IncomeFilters>): IncomeFilters {
  return {
    year: numberOrNull(filters.year),
    month: monthOrNull(filters.month),
    ...periodFields(filters),
    basis: filters.basis === 'RECEIVED' ? 'RECEIVED' : 'ASSIGNED',
    from: stringOrNull(filters.from),
    to: stringOrNull(filters.to),
    search: stringOrNull(filters.search),
    categoryIds: numberArrayOrNull(filters.categoryIds),
    participantId: numberOrNull(filters.participantId),
    status: INCOME_STATUSES.includes(filters.status as IncomeStatus) ? (filters.status as IncomeStatus) : 'ACTIVE',
    page: numberOrDefault(filters.page, 0),
    size: numberOrDefault(filters.size, 20),
    sort: typeof filters.sort === 'string' && filters.sort ? filters.sort : 'incomeDate,desc'
  };
}

function filtersForStorage(filters: IncomeFilters): Omit<IncomeFilters, 'page' | 'size' | 'participantId' | 'status'> {
  return {
    year: filters.year,
    month: filters.month,
    ...periodFields(filters),
    basis: filters.basis,
    from: filters.from,
    to: filters.to,
    search: filters.search,
    categoryIds: filters.categoryIds,
    sort: filters.sort
  };
}

/**
 * CICLOS-01: «Retrospectivo» ya no existe (un solo día de inicio por cuenta). Un filtro guardado con RETROSPECTIVE_CYCLE
 * se lee como el ciclo de la cuenta (FINANCIAL_CYCLE) y se descarta su día propio.
 */
function periodFields(filters: Partial<IncomeFilters>): Pick<IncomeFilters, 'periodType'> | Record<string, never> {
  const periodType = filters.periodType;

  return periodType === 'FINANCIAL_CYCLE' || periodType === 'RETROSPECTIVE_CYCLE' ? { periodType: 'FINANCIAL_CYCLE' } : {};
}

function stringOrNull(value: unknown): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : '';

  return trimmed ? trimmed : null;
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function monthOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric >= 1 && numeric <= 12 ? numeric : null;
}

function numberArrayOrNull(value: unknown): number[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const unique = Array.from(new Set(value.map((item) => Number(item)).filter((item) => Number.isFinite(item) && item > 0)));

  return unique.length ? unique : null;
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
