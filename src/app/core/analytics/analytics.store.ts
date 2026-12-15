import { Injectable, computed, inject, signal } from '@angular/core';
import { EMPTY, Observable, catchError, finalize, forkJoin, of, tap, throwError } from 'rxjs';

import {
  AnalyticsDashboardFilters,
  ApiErrorResponse,
  BudgetVsExpensesByCategoryItemDto,
  BudgetVsExpensesByCategoryResponseDto,
  CashflowGroupBy,
  CashflowResponseDto,
  CashflowSummaryResponseDto,
  CategoryBreakdownResponseDto,
  ExpenseSummaryResponseDto,
  DebtAnalyticsResponseDto,
  DebtAnalyticsState,
  PaymentMethodBreakdownResponseDto,
  PaymentMethodTypeBreakdownResponseDto,
  PeriodType
} from '../../shared/models';
import { FeatureFilterStorageService } from '../filters/feature-filter-storage.service';
import { PeriodStore } from '../periods/period.store';
import { monthDateRange as monthDateRangeUtil, monthPeriodFromRange as monthPeriodFromRangeUtil } from '../periods/period-dates';
import { PeriodQuery } from '../periods/period-query';
import { AnalyticsApiService } from './analytics-api.service';

export interface MonthDateRange {
  from: string;
  to: string;
}

export interface AdvancedDashboardResponse {
  cashflowSummary: CashflowSummaryResponseDto;
  expenseSummary: ExpenseSummaryResponseDto;
  cashflowTimeline: CashflowResponseDto;
  expensesByCategory: CategoryBreakdownResponseDto;
  expensesByPaymentMethod: PaymentMethodBreakdownResponseDto;
  expensesByPaymentMethodType: PaymentMethodTypeBreakdownResponseDto;
  incomesByCategory: CategoryBreakdownResponseDto;
  budgetVsExpensesByCategory: BudgetVsExpensesByCategoryResponseDto | null;
  debts: DebtAnalyticsResponseDto | null;
}

const ANALYTICS_FILTERS_FEATURE = 'analytics';
const GROUP_BY_OPTIONS: CashflowGroupBy[] = ['DAY', 'WEEK', 'MONTH', 'CYCLE'];
const EXPENSE_PAYMENT_STATES = [null, 'PENDING', 'PARTIAL', 'IN_POCKET', 'PAID'];
const STATUSES = [null, 'ACTIVE', 'CANCELLED'];
const EXPENSE_TYPES = [null, 'SIMPLE', 'INSTALLMENT'];

@Injectable({ providedIn: 'root' })
export class AnalyticsStore {
  private readonly analyticsApi = inject(AnalyticsApiService);
  private readonly filterStorage = inject(FeatureFilterStorageService);
  private readonly periodStore = inject(PeriodStore);
  private readonly currentAccountId = signal<number | null>(null);
  private readonly activeRequestKey = signal<string | null>(null);

  readonly cashflowSummary = signal<CashflowSummaryResponseDto | null>(null);
  readonly expenseSummary = signal<ExpenseSummaryResponseDto | null>(null);
  readonly cashflowTimeline = signal<CashflowResponseDto | null>(null);
  readonly expensesByCategory = signal<CategoryBreakdownResponseDto | null>(null);
  readonly expensesByPaymentMethod = signal<PaymentMethodBreakdownResponseDto | null>(null);
  readonly expensesByPaymentMethodType = signal<PaymentMethodTypeBreakdownResponseDto | null>(null);
  readonly incomesByCategory = signal<CategoryBreakdownResponseDto | null>(null);
  readonly budgetVsExpensesByCategory = signal<BudgetVsExpensesByCategoryItemDto[] | null>(null);
  readonly debtAnalytics = signal<DebtAnalyticsResponseDto | null>(null);
  /** EF-07: período que devolvió el backend para Presupuesto vs gastos (el snapshot del presupuesto manda). */
  readonly budgetVsExpensesMeta = signal<{ periodType: PeriodType | null; periodStart: string; periodEnd: string } | null>(null);
  readonly filters = signal<AnalyticsDashboardFilters>(this.defaultFilters());
  readonly loading = signal(false);
  readonly isLoading = this.loading;
  readonly error = signal<ApiErrorResponse | null>(null);
  readonly isEmpty = computed(() => {
    const cashflow = this.cashflowSummary();
    const expenses = this.expenseSummary();
    const timeline = this.cashflowTimeline();
    const hasBreakdowns =
      Boolean(this.expensesByCategory()?.items.length) ||
      Boolean(this.expensesByPaymentMethod()?.items.length) ||
      Boolean(this.expensesByPaymentMethodType()?.items.length) ||
      Boolean(this.incomesByCategory()?.items.length) ||
      Boolean(this.budgetVsExpensesByCategory()?.length) ||
      Boolean(this.debtAnalytics()?.debts.length) ||
      Boolean(this.debtAnalytics()?.periods.length);

    if (!cashflow || !expenses || !timeline) {
      return false;
    }

    return (
      cashflow.totalIncome === 0 &&
      cashflow.totalOutflow === 0 &&
      cashflow.netCashflow === 0 &&
      expenses.totalExpensesConceptual === 0 &&
      expenses.expensesCount === 0 &&
      timeline.items.length === 0 &&
      !this.debtAnalytics()?.debts.length &&
      !hasBreakdowns
    );
  });

  applyFilters(
    accountId: number,
    filters: AnalyticsDashboardFilters,
    options: { persist?: boolean } = { persist: true }
  ): Observable<AdvancedDashboardResponse> {
    const normalized = normalizeFilters(filters);

    if (options.persist !== false) {
      this.filterStorage.setFilters(ANALYTICS_FILTERS_FEATURE, accountId, normalized);
    }

    return this.loadDashboard(accountId, normalized);
  }

  loadDashboard(
    accountId: number,
    filters: AnalyticsDashboardFilters = this.filters()
  ): Observable<AdvancedDashboardResponse> {
    this.ensureAccount(accountId);
    const normalized = normalizeFilters(filters);
    const requestKey = JSON.stringify({ accountId, filters: normalized });

    if (this.loading() && this.activeRequestKey() === requestKey) {
      return EMPTY;
    }

    this.filters.set(normalized);
    this.loading.set(true);
    this.activeRequestKey.set(requestKey);
    this.error.set(null);
    // EF-07: el panel Presupuesto vs gastos se habilita si el rango coincide con un período resuelto
    // (mes calendario o ciclo operativo), no solo con un mes calendario exacto.
    const budgetPeriod = this.periodStore.periodForRange(normalized.from, normalized.to);
    const cashflowPeriod = this.cashflowPeriodQuery(normalized);

    return forkJoin({
      cashflowSummary: this.analyticsApi.getCashflowSummary(accountId, normalized.from, normalized.to, normalized),
      expenseSummary: this.analyticsApi.getExpenseSummary(accountId, normalized.from, normalized.to, normalized),
      cashflowTimeline: this.analyticsApi.getCashflow(
        accountId,
        normalized.from,
        normalized.to,
        normalized.groupBy,
        normalized,
        ...(cashflowPeriod ? [cashflowPeriod] : [])
      ),
      expensesByCategory: this.analyticsApi.getExpensesByCategory(accountId, normalized.from, normalized.to, normalized),
      expensesByPaymentMethod: this.analyticsApi.getExpensesByPaymentMethod(accountId, normalized.from, normalized.to, normalized),
      expensesByPaymentMethodType: this.analyticsApi.getExpensesByPaymentMethodType(
        accountId,
        normalized.from,
        normalized.to,
        normalized
      ),
      incomesByCategory: this.analyticsApi.getIncomesByCategory(accountId, normalized.from, normalized.to, normalized),
      budgetVsExpensesByCategory: budgetPeriod
        ? this.analyticsApi.getBudgetVsExpensesByCategory(
            accountId,
            budgetPeriod.year,
            budgetPeriod.month,
            ...(budgetPeriod.periodType === 'CALENDAR_MONTH' ? [] : [{ periodType: budgetPeriod.periodType }])
          )
        : of(null)
      ,debts: this.analyticsApi
        .getDebtAnalytics(
          accountId,
          normalized.from,
          normalized.to,
          normalized.groupBy === 'CYCLE' ? 'MONTH' : normalized.groupBy,
          normalized
        )
        .pipe(catchError(() => of(null)))
    }).pipe(
      tap((response) => this.setDashboard(response)),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => {
        if (this.activeRequestKey() === requestKey) {
          this.loading.set(false);
          this.activeRequestKey.set(null);
        }
      })
    );
  }

  setPeriod(from: string, to: string, groupBy: CashflowGroupBy = this.filters().groupBy): void {
    this.filters.update((filters) => normalizeFilters({ ...filters, from, to, groupBy }));
  }

  loadPersistedFilters(accountId: number): AnalyticsDashboardFilters {
    this.ensureAccount(accountId);
    const saved = this.filterStorage.getFilters<Partial<AnalyticsDashboardFilters>>(ANALYTICS_FILTERS_FEATURE, accountId);
    const filters = saved ? normalizeSavedAnalyticsFilters(saved, this.defaultFilters()) : this.defaultFilters();

    this.filters.set(filters);
    return filters;
  }

  clearPersistedFilters(accountId: number): AnalyticsDashboardFilters {
    this.ensureAccount(accountId);
    this.filterStorage.clearFilters(ANALYTICS_FILTERS_FEATURE, accountId);
    const filters = this.defaultFilters();
    this.filters.set(filters);

    return filters;
  }

  loadCashflowSummary(
    accountId: number,
    filters: AnalyticsDashboardFilters = this.filters()
  ): Observable<CashflowSummaryResponseDto> {
    this.ensureAccount(accountId);
    const normalized = normalizeFilters(filters);
    this.loading.set(true);
    this.error.set(null);

    return this.analyticsApi.getCashflowSummary(accountId, normalized.from, normalized.to, normalized).pipe(
      tap((summary) => this.cashflowSummary.set(summary)),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.loading.set(false))
    );
  }

  loadCategoryBreakdowns(accountId: number, filters: AnalyticsDashboardFilters = this.filters()): Observable<{
    expensesByCategory: CategoryBreakdownResponseDto;
    expensesByPaymentMethod: PaymentMethodBreakdownResponseDto;
    expensesByPaymentMethodType: PaymentMethodTypeBreakdownResponseDto;
    incomesByCategory: CategoryBreakdownResponseDto;
  }> {
    this.ensureAccount(accountId);
    const normalized = normalizeFilters(filters);
    this.loading.set(true);
    this.error.set(null);

    return forkJoin({
      expensesByCategory: this.analyticsApi.getExpensesByCategory(accountId, normalized.from, normalized.to, normalized),
      expensesByPaymentMethod: this.analyticsApi.getExpensesByPaymentMethod(accountId, normalized.from, normalized.to, normalized),
      expensesByPaymentMethodType: this.analyticsApi.getExpensesByPaymentMethodType(
        accountId,
        normalized.from,
        normalized.to,
        normalized
      ),
      incomesByCategory: this.analyticsApi.getIncomesByCategory(accountId, normalized.from, normalized.to, normalized)
    }).pipe(
      tap((response) => {
        this.expensesByCategory.set(response.expensesByCategory);
        this.expensesByPaymentMethod.set(response.expensesByPaymentMethod);
        this.expensesByPaymentMethodType.set(response.expensesByPaymentMethodType);
        this.incomesByCategory.set(response.incomesByCategory);
      }),
      catchError((error: unknown) => this.handleError(error)),
      finalize(() => this.loading.set(false))
    );
  }

  clear(): void {
    this.currentAccountId.set(null);
    this.clearDashboard();
  }

  private ensureAccount(accountId: number): void {
    if (this.currentAccountId() === accountId) {
      return;
    }

    this.clearDashboard();
    this.currentAccountId.set(accountId);
  }

  private setDashboard(response: AdvancedDashboardResponse): void {
    this.cashflowSummary.set(response.cashflowSummary);
    this.expenseSummary.set(response.expenseSummary);
    this.cashflowTimeline.set(response.cashflowTimeline);
    this.expensesByCategory.set(response.expensesByCategory);
    this.expensesByPaymentMethod.set(response.expensesByPaymentMethod);
    this.expensesByPaymentMethodType.set(response.expensesByPaymentMethodType);
    this.incomesByCategory.set(response.incomesByCategory);
    this.budgetVsExpensesByCategory.set(response.budgetVsExpensesByCategory?.items ?? null);
    const budget = response.budgetVsExpensesByCategory;
    this.budgetVsExpensesMeta.set(
      budget?.periodStart && budget.periodEnd
        ? { periodType: budget.periodType ?? null, periodStart: budget.periodStart, periodEnd: budget.periodEnd }
        : null
    );
    this.debtAnalytics.set(response.debts);
  }

  private clearDashboard(): void {
    this.cashflowSummary.set(null);
    this.expenseSummary.set(null);
    this.cashflowTimeline.set(null);
    this.expensesByCategory.set(null);
    this.expensesByPaymentMethod.set(null);
    this.expensesByPaymentMethodType.set(null);
    this.incomesByCategory.set(null);
    this.budgetVsExpensesByCategory.set(null);
    this.budgetVsExpensesMeta.set(null);
    this.debtAnalytics.set(null);
    this.loading.set(false);
    this.activeRequestKey.set(null);
    this.error.set(null);
  }

  /** groupBy=CYCLE exige periodType; por defecto el ciclo operativo de la cuenta. */
  private cashflowPeriodQuery(filters: AnalyticsDashboardFilters): PeriodQuery | undefined {
    if (filters.groupBy !== 'CYCLE') {
      return undefined;
    }

    return {
      periodType: filters.periodType && filters.periodType !== 'CALENDAR_MONTH' ? filters.periodType : 'FINANCIAL_CYCLE',
      cycleStartDay: filters.cycleStartDay
    };
  }

  /** Rango por defecto: período actual de la cuenta (ciclo si usa ciclos; mes calendario si no). */
  private defaultFilters(): AnalyticsDashboardFilters {
    return {
      ...this.periodStore.currentRange(),
      groupBy: 'MONTH'
      ,debtState: 'ACTIVE'
    };
  }

  private handleError(error: unknown): Observable<never> {
    this.error.set(toApiError(error));
    return throwError(() => error);
  }
}

/** @deprecated Usa `core/periods/period-dates`; se mantiene como re-exportación por compatibilidad. */
export const monthDateRange = monthDateRangeUtil;

/** @deprecated Usa `PeriodStore.periodForRange` o `core/periods/period-dates`. */
export const monthPeriodFromRange = monthPeriodFromRangeUtil;

export function normalizeFilters(filters: AnalyticsDashboardFilters): AnalyticsDashboardFilters {
  return {
    from: filters.from,
    to: filters.to,
    participantId: numberOrNull(filters.participantId),
    expenseCategoryId: numberOrNull(filters.expenseCategoryId),
    incomeCategoryId: numberOrNull(filters.incomeCategoryId),
    paymentMethodId: numberOrNull(filters.paymentMethodId),
    expenseStatus: filters.expenseStatus || null,
    expensePaymentState: filters.expensePaymentState || null,
    incomeStatus: filters.incomeStatus || null,
    expenseType: filters.expenseType || null,
    groupBy: filters.groupBy || 'MONTH'
    ,debtState: filters.debtState || 'ACTIVE',
    incomeBasis: filters.incomeBasis === 'RECEIVED' ? 'RECEIVED' : 'ASSIGNED',
    ...(filters.periodType && filters.periodType !== 'CALENDAR_MONTH' ? { periodType: filters.periodType } : {}),
    ...(filters.periodType === 'RETROSPECTIVE_CYCLE' && filters.cycleStartDay ? { cycleStartDay: filters.cycleStartDay } : {})
  };
}

function normalizeSavedAnalyticsFilters(
  filters: Partial<AnalyticsDashboardFilters>,
  fallback: AnalyticsDashboardFilters
): AnalyticsDashboardFilters {
  const from = typeof filters.from === 'string' && filters.from ? filters.from : fallback.from;
  const to = typeof filters.to === 'string' && filters.to ? filters.to : fallback.to;
  const groupBy = GROUP_BY_OPTIONS.includes(filters.groupBy as CashflowGroupBy) ? (filters.groupBy as CashflowGroupBy) : fallback.groupBy;

  return normalizeFilters({
    from,
    to,
    participantId: filters.participantId,
    expenseCategoryId: filters.expenseCategoryId,
    incomeCategoryId: filters.incomeCategoryId,
    paymentMethodId: filters.paymentMethodId,
    expenseStatus: STATUSES.includes(filters.expenseStatus ?? null) ? filters.expenseStatus ?? null : null,
    expensePaymentState: EXPENSE_PAYMENT_STATES.includes(filters.expensePaymentState ?? null)
      ? filters.expensePaymentState ?? null
      : null,
    incomeStatus: STATUSES.includes(filters.incomeStatus ?? null) ? filters.incomeStatus ?? null : null,
    expenseType: EXPENSE_TYPES.includes(filters.expenseType ?? null) ? filters.expenseType ?? null : null,
    groupBy
    ,debtState: ['ACTIVE', 'PAID', 'CANCELLED', 'ALL'].includes(filters.debtState as string) ? filters.debtState : 'ACTIVE',
    incomeBasis: filters.incomeBasis
  });
}

function numberOrNull(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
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
      message: 'No fue posible cargar el dashboard.',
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
    message: 'No fue posible cargar el dashboard.',
    path: '',
    correlationId: null,
    details: []
  };
}

function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  return Boolean(value && typeof value === 'object' && 'code' in value && 'message' in value);
}
