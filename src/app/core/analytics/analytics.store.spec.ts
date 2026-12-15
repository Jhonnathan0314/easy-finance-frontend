import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import {
  AnalyticsDashboardFilters,
  BudgetVsExpensesByCategoryItemDto,
  CashflowResponseDto,
  CashflowSummaryResponseDto,
  CategoryBreakdownResponseDto,
  DebtAnalyticsResponseDto,
  ExpenseSummaryResponseDto,
  PaymentMethodBreakdownResponseDto,
  PaymentMethodTypeBreakdownResponseDto
} from '../../shared/models';
import { PeriodStore } from '../periods/period.store';
import { AnalyticsApiService } from './analytics-api.service';
import { AnalyticsStore, monthDateRange, monthPeriodFromRange, normalizeFilters } from './analytics.store';

describe('AnalyticsStore', () => {
  const filters: AnalyticsDashboardFilters = {
    from: '2026-05-01',
    to: '2026-05-31',
    participantId: 9,
    expenseCategoryId: 2,
    incomeCategoryId: 3,
    paymentMethodId: 4,
    expenseStatus: 'ACTIVE',
    expensePaymentState: 'PAID',
    incomeStatus: 'ACTIVE',
    expenseType: 'SIMPLE',
    groupBy: 'WEEK'
  };
  const cashflowSummary: CashflowSummaryResponseDto = {
    accountId: 1,
    from: '2026-05-01',
    to: '2026-05-31',
    totalIncome: 3000000,
    totalSimpleExpenseOutflow: 500000,
    totalDebtPaymentOutflow: 200000,
    totalOutflow: 700000,
    netCashflow: 2300000,
    totalDebtPaymentAlreadyWithheld: 0,
    generatedAt: '2026-05-14T00:00:00Z'
  };
  const expenseSummary: ExpenseSummaryResponseDto = {
    accountId: 1,
    from: '2026-05-01',
    to: '2026-05-31',
    totalSimpleExpenses: 500000,
    totalInstallmentPurchases: 1200000,
    totalExpensesConceptual: 1700000,
    expensesCount: 3,
    generatedAt: '2026-05-14T00:00:00Z'
  };
  const cashflowTimeline: CashflowResponseDto = {
    accountId: 1,
    from: '2026-05-01',
    to: '2026-05-31',
    groupBy: 'WEEK',
    items: [
      {
        period: '2026-W18',
        totalIncome: 1000000,
        simpleExpenseOutflow: 100000,
        debtPaymentOutflow: 50000,
        totalOutflow: 150000,
        netCashflow: 850000
      }
    ]
  };
  const expensesByCategory: CategoryBreakdownResponseDto = {
    accountId: 1,
    from: '2026-05-01',
    to: '2026-05-31',
    items: [{ categoryId: 1, categoryName: 'Food', amount: 500000, count: 2 }]
  };
  const expensesByPaymentMethod: PaymentMethodBreakdownResponseDto = {
    accountId: 1,
    from: '2026-05-01',
    to: '2026-05-31',
    items: [{ paymentMethodId: 1, paymentMethodName: 'Cash', amount: 500000, count: 2 }]
  };
  const expensesByPaymentMethodType: PaymentMethodTypeBreakdownResponseDto = {
    accountId: 1,
    from: '2026-05-01',
    to: '2026-05-31',
    items: [{ paymentMethodType: 'CREDIT_CARD', amount: 420000, count: 3 }]
  };
  const incomesByCategory: CategoryBreakdownResponseDto = {
    accountId: 1,
    from: '2026-05-01',
    to: '2026-05-31',
    items: [{ categoryId: 3, categoryName: 'Salary', amount: 3000000, count: 1 }]
  };
  const budgetVsExpensesByCategory: BudgetVsExpensesByCategoryItemDto[] = [
    {
      categoryId: 1,
      categoryName: 'Food',
      budgetedAmount: 800000,
      spentAmount: 500000,
      remainingAmount: 300000,
      executionPercentage: 62.5
    }
  ];
  const budgetVsExpensesByCategoryResponse = {
    accountId: 1,
    year: 2026,
    month: 5,
    from: '2026-05-01',
    to: '2026-05-31',
    items: budgetVsExpensesByCategory
  };

  const debtAnalytics: DebtAnalyticsResponseDto = {
    accountId: 1,
    from: '2026-05-01',
    to: '2026-05-31',
    groupBy: 'WEEK',
    state: 'ACTIVE',
    summary: { originalAmount: 1000, remainingAmount: 900, capitalPaid: 100, interestPaid: 0, totalPaid: 100, activeDebtsCount: 1, paidDebtsCount: 0, cancelledDebtsCount: 0, debtsCount: 1 },
    periods: [],
    debts: [],
    generatedAt: '2026-05-31T00:00:00Z'
  };

  let service: jasmine.SpyObj<AnalyticsApiService>;
  let store: AnalyticsStore;

  beforeEach(() => {
    localStorage.clear();
    service = jasmine.createSpyObj<AnalyticsApiService>('AnalyticsApiService', [
      'getCashflowSummary',
      'getExpenseSummary',
      'getCashflow',
      'getExpensesByCategory',
      'getExpensesByPaymentMethod',
      'getExpensesByPaymentMethodType',
      'getIncomesByCategory',
      'getBudgetVsExpensesByCategory',
      'getDebtAnalytics'
    ]);
    service.getCashflowSummary.and.returnValue(of(cashflowSummary));
    service.getExpenseSummary.and.returnValue(of(expenseSummary));
    service.getCashflow.and.returnValue(of(cashflowTimeline));
    service.getExpensesByCategory.and.returnValue(of(expensesByCategory));
    service.getExpensesByPaymentMethod.and.returnValue(of(expensesByPaymentMethod));
    service.getExpensesByPaymentMethodType.and.returnValue(of(expensesByPaymentMethodType));
    service.getIncomesByCategory.and.returnValue(of(incomesByCategory));
    service.getBudgetVsExpensesByCategory.and.returnValue(of(budgetVsExpensesByCategoryResponse));
    service.getDebtAnalytics.and.returnValue(of(debtAnalytics));

    TestBed.configureTestingModule({
      providers: [AnalyticsStore, { provide: AnalyticsApiService, useValue: service }]
    });

    store = TestBed.inject(AnalyticsStore);
  });

  afterEach(() => localStorage.clear());

  it('loads dashboard data with centralized filters', (done) => {
    store.loadDashboard(1, filters).subscribe(() => {
      expect(store.cashflowSummary()).toEqual(cashflowSummary);
      expect(store.expenseSummary()).toEqual(expenseSummary);
      expect(store.cashflowTimeline()).toEqual(cashflowTimeline);
      expect(store.expensesByCategory()).toEqual(expensesByCategory);
      expect(store.expensesByPaymentMethod()).toEqual(expensesByPaymentMethod);
      expect(store.expensesByPaymentMethodType()).toEqual(expensesByPaymentMethodType);
      expect(store.incomesByCategory()).toEqual(incomesByCategory);
      expect(store.budgetVsExpensesByCategory()).toEqual(budgetVsExpensesByCategory);
      expect(store.debtAnalytics()).toEqual(debtAnalytics);
      expect(service.getDebtAnalytics).toHaveBeenCalledWith(1, '2026-05-01', '2026-05-31', 'WEEK', store.filters());
      expect(service.getCashflow).toHaveBeenCalledWith(1, '2026-05-01', '2026-05-31', 'WEEK', store.filters());
      expect(service.getExpensesByPaymentMethodType).toHaveBeenCalledWith(
        1,
        '2026-05-01',
        '2026-05-31',
        store.filters()
      );
      expect(service.getBudgetVsExpensesByCategory).toHaveBeenCalledWith(1, 2026, 5);
      done();
    });
  });

  it('does not load budget comparison for non-monthly ranges', (done) => {
    store.loadDashboard(1, { ...filters, from: '2026-05-10', to: '2026-05-31' }).subscribe(() => {
      expect(service.getBudgetVsExpensesByCategory).not.toHaveBeenCalled();
      expect(store.budgetVsExpensesByCategory()).toBeNull();
      done();
    });
  });

  it('persists filters when applying dashboard filters', (done) => {
    store.applyFilters(1, filters).subscribe(() => {
      expect(JSON.parse(localStorage.getItem('easyFinance.filters.analytics.1') ?? '{}')).toEqual(jasmine.objectContaining({
        from: '2026-05-01',
        to: '2026-05-31',
        groupBy: 'WEEK',
        expensePaymentState: 'PAID'
      }));
      done();
    });
  });

  it('loads persisted analytics filters per account', () => {
    localStorage.setItem('easyFinance.filters.analytics.1', JSON.stringify(filters));
    localStorage.setItem(
      'easyFinance.filters.analytics.2',
      JSON.stringify({ from: '2026-06-01', to: '2026-06-30', groupBy: 'DAY' })
    );

    expect(store.loadPersistedFilters(1)).toEqual(jasmine.objectContaining({ from: '2026-05-01', groupBy: 'WEEK' }));
    expect(store.loadPersistedFilters(2)).toEqual(jasmine.objectContaining({ from: '2026-06-01', groupBy: 'DAY' }));
  });

  it('clears persisted analytics filters and returns defaults', () => {
    localStorage.setItem('easyFinance.filters.analytics.1', JSON.stringify(filters));

    const defaults = store.clearPersistedFilters(1);

    expect(localStorage.getItem('easyFinance.filters.analytics.1')).toBeNull();
    expect(defaults.groupBy).toBe('MONTH');
    expect(store.filters()).toEqual(defaults);
  });

  it('clears dashboard data when account changes', (done) => {
    store.loadDashboard(1, filters).subscribe(() => {
      service.getCashflowSummary.and.returnValue(of({ ...cashflowSummary, accountId: 2 }));

      store.loadDashboard(2, filters).subscribe(() => {
        expect(store.cashflowSummary()?.accountId).toBe(2);
        expect(store.error()).toBeNull();
        done();
      });
    });
  });

  it('calculates first and last day for selected month', () => {
    expect(monthDateRange(2026, 2)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthDateRange(2028, 2)).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(monthPeriodFromRange('2026-05-01', '2026-05-31')).toEqual({ year: 2026, month: 5 });
    expect(monthPeriodFromRange('2026-05-02', '2026-05-31')).toBeNull();
  });
  describe('financial cycles (EF-07)', () => {
    function useCycles(): void {
      (TestBed.inject(PeriodStore) as unknown as { setState(state: object): void }).setState({
        accountId: 1,
        mode: 'FINANCIAL_CYCLE',
        businessDate: null,
        currentPeriod: null,
        configs: [{ cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 }],
        pendingConfig: null
      });
    }

    it('keeps calendar requests identical (no extra period arguments)', (done) => {
      store.loadDashboard(1, filters).subscribe(() => {
        expect(service.getBudgetVsExpensesByCategory.calls.mostRecent().args).toEqual([1, 2026, 5]);
        expect(service.getCashflow.calls.mostRecent().args.length).toBe(5);
        done();
      });
    });

    it('loads budget vs expenses when the range is a resolved financial cycle', (done) => {
      useCycles();

      store.loadDashboard(1, { ...filters, from: '2026-12-15', to: '2027-01-14' }).subscribe(() => {
        expect(service.getBudgetVsExpensesByCategory).toHaveBeenCalledWith(1, 2027, 1, { periodType: 'FINANCIAL_CYCLE' });
        done();
      });
    });

    it('treats the transition cycle as a resolved period too', (done) => {
      useCycles();

      store.loadDashboard(1, { ...filters, from: '2026-12-01', to: '2026-12-14' }).subscribe(() => {
        expect(service.getBudgetVsExpensesByCategory).toHaveBeenCalledWith(1, 2026, 12, { periodType: 'FINANCIAL_CYCLE' });
        done();
      });
    });

    it('still accepts an exact calendar month on a cycle account without sending periodType', (done) => {
      useCycles();

      store.loadDashboard(1, { ...filters, from: '2026-11-01', to: '2026-11-30' }).subscribe(() => {
        expect(service.getBudgetVsExpensesByCategory.calls.mostRecent().args).toEqual([1, 2026, 11]);
        done();
      });
    });

    it('groups by cycle sending periodType and debts fall back to MONTH', (done) => {
      useCycles();

      store.loadDashboard(1, { ...filters, groupBy: 'CYCLE' }).subscribe(() => {
        expect(service.getCashflow.calls.mostRecent().args[5]).toEqual({ periodType: 'FINANCIAL_CYCLE', cycleStartDay: undefined });
        expect(service.getDebtAnalytics.calls.mostRecent().args[3]).toBe('MONTH');
        done();
      });
    });

    it('keeps the period metadata returned by budget-vs-expenses and null when absent', (done) => {
      service.getBudgetVsExpensesByCategory.and.returnValue(
        of({ ...budgetVsExpensesByCategoryResponse, periodType: 'CALENDAR_MONTH', periodStart: '2026-05-01', periodEnd: '2026-05-31' })
      );
      store.loadDashboard(1, filters).subscribe(() => {
        expect(store.budgetVsExpensesMeta()).toEqual({ periodType: 'CALENDAR_MONTH', periodStart: '2026-05-01', periodEnd: '2026-05-31' });
        service.getBudgetVsExpensesByCategory.and.returnValue(of(budgetVsExpensesByCategoryResponse));
        store.loadDashboard(1, { ...filters, groupBy: 'DAY' }).subscribe(() => {
          expect(store.budgetVsExpensesMeta()).toBeNull();
          done();
        });
      });
    });

    it('uses the current cycle as the default range', () => {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date(2026, 11, 10, 12, 0, 0));
      useCycles();

      try {
        const defaults = store.clearPersistedFilters(1);

        expect(defaults.from).toBe('2026-12-01');
        expect(defaults.to).toBe('2026-12-14');
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('reads persisted filters from the versioned key and ignores stale calendar filters', () => {
      useCycles();
      localStorage.setItem('easyFinance.filters.analytics.1', JSON.stringify(filters));

      const restored = store.loadPersistedFilters(1);

      expect(restored.from).not.toBe('2026-05-01');
    });
  });

  it('keeps the income basis of the dashboard: ASSIGNED by default, RECEIVED when chosen, anything else back to ASSIGNED (CICLOS-01 F4)', () => {
    expect(normalizeFilters({ from: '2026-05-01', to: '2026-05-31', groupBy: 'MONTH' }).incomeBasis).toBe('ASSIGNED');
    expect(normalizeFilters({ from: '2026-05-01', to: '2026-05-31', groupBy: 'MONTH', incomeBasis: 'RECEIVED' }).incomeBasis).toBe('RECEIVED');
    expect(normalizeFilters({ from: '2026-05-01', to: '2026-05-31', groupBy: 'MONTH', incomeBasis: 'NOPE' as never }).incomeBasis).toBe('ASSIGNED');
  });
});
