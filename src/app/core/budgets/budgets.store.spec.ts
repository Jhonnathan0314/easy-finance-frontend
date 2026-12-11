import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import {
  BudgetDetailResponseDto,
  BudgetResponseDto,
  BudgetSummaryResponseDto,
  SubBudgetForwardApplyResponseDto,
  SubBudgetForwardPlanResponseDto,
  SubBudgetResponseDto
} from '../../shared/models';
import { AnalyticsApiService } from '../analytics/analytics-api.service';
import { BudgetsApiService } from './budgets-api.service';
import { PeriodStore } from '../periods/period.store';
import { BudgetsStore } from './budgets.store';

describe('BudgetsStore', () => {
  const budget: BudgetResponseDto = {
    id: 1,
    accountId: 10,
    year: 2026,
    month: 5,
    name: 'Mayo',
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: ''
  };
  const subBudget: SubBudgetResponseDto = {
    id: 2,
    accountId: 10,
    budgetId: 1,
    categoryId: 3,
    debtId: null,
    name: 'Mercado',
    plannedAmount: 500000,
    plannedCurrency: 'COP',
    spentAmount: 125000,
    spentCurrency: 'COP',
    status: 'ACTIVE',
    sourceType: 'MANUAL',
    createdAt: '',
    updatedAt: ''
  };
  const detail: BudgetDetailResponseDto = {
    budget,
    subBudgets: [subBudget],
    impacts: []
  };
  const summary: BudgetSummaryResponseDto = {
    accountId: 10,
    year: 2026,
    month: 5,
    budgetId: 1,
    expectedAmount: 500000,
    paidAmount: 125000,
    pendingAmount: 375000,
    impactsCount: 0,
    paidImpactsCount: 0,
    activeImpactsCount: 0,
    subBudgetsCount: 1
  };

  let service: jasmine.SpyObj<BudgetsApiService>;
  let analyticsApi: jasmine.SpyObj<AnalyticsApiService>;
  let store: BudgetsStore;

  beforeEach(() => {
    localStorage.clear();
    service = jasmine.createSpyObj<BudgetsApiService>('BudgetsApiService', [
      'listBudgets',
      'upsertBudget',
      'duplicateBudget',
      'createAnnualBudget',
      'getBudgetDetail',
      'createSubBudget',
      'updateSubBudget',
      'deactivateSubBudget',
      'previewSubBudgetForward',
      'applySubBudgetForward'
    ]);
    service.listBudgets.and.returnValue(of({ content: [budget], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    service.upsertBudget.and.returnValue(of(budget));
    service.duplicateBudget.and.returnValue(of(detail));
    service.createAnnualBudget.and.returnValue(of({ accountId: 10, year: 2026, createdBudgets: [budget] }));
    service.getBudgetDetail.and.returnValue(of(detail));
    service.createSubBudget.and.returnValue(of(subBudget));
    service.updateSubBudget.and.returnValue(of(subBudget));
    service.deactivateSubBudget.and.returnValue(of(undefined));
    service.previewSubBudgetForward.and.returnValue(of({ months: [] }));
    service.applySubBudgetForward.and.returnValue(of({ months: [] }));
    analyticsApi = jasmine.createSpyObj<AnalyticsApiService>('AnalyticsApiService', ['getBudgetSummary']);
    analyticsApi.getBudgetSummary.and.returnValue(of(summary));

    TestBed.configureTestingModule({
      providers: [
        BudgetsStore,
        { provide: BudgetsApiService, useValue: service },
        { provide: AnalyticsApiService, useValue: analyticsApi }
      ]
    });

    store = TestBed.inject(BudgetsStore);
  });

  afterEach(() => localStorage.clear());

  it('loads budgets and clears stale data when account changes', (done) => {
    store.getBudgetDetail(10, 2026, 5).subscribe(() => {
      expect(store.selectedBudgetDetail()).toEqual(detail);
      service.listBudgets.and.returnValue(of({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));

      store.loadBudgets(11).subscribe(() => {
        expect(store.budgets()).toEqual([]);
        expect(store.selectedBudgetDetail()).toBeNull();
        done();
      });
    });
  });

  it('loads selected budget detail', (done) => {
    store.getBudgetDetail(10, 2026, 5).subscribe(() => {
      expect(service.getBudgetDetail).toHaveBeenCalledWith(10, 2026, 5);
      expect(store.selectedBudgetDetail()).toEqual(detail);
      expect(analyticsApi.getBudgetSummary).toHaveBeenCalledWith(10, 2026, 5);
      expect(store.budgetSummary()).toEqual(summary);
      done();
    });
  });

  it('treats BUDGET_NOT_FOUND as empty-state condition without global error', (done) => {
    service.getBudgetDetail.and.returnValue(
      throwError(() => ({
        error: {
          code: 'BUDGET_NOT_FOUND',
          message: 'No budget for this month'
        }
      }))
    );

    store.getBudgetDetail(10, 2026, 5).subscribe({
      error: () => {
        expect(store.selectedBudgetDetail()).toBeNull();
        expect(store.budgetSummary()).toBeNull();
        expect(store.error()).toBeNull();
        done();
      }
    });
  });

  it('upserts a budget and refreshes list and detail', (done) => {
    store.upsertBudget(10, 2026, 5, { name: 'Mayo', status: 'ACTIVE' }).subscribe(() => {
      expect(service.upsertBudget).toHaveBeenCalledWith(10, 2026, 5, { name: 'Mayo', status: 'ACTIVE' });
      expect(service.listBudgets).toHaveBeenCalledWith(10, jasmine.objectContaining({ year: 2026 }));
      expect(service.getBudgetDetail).toHaveBeenCalledWith(10, 2026, 5);
      done();
    });
  });

  it('duplicates a budget and refreshes target year list and detail', (done) => {
    store.duplicateBudget(10, 2026, 5, { targetYear: 2026, targetMonth: 6, name: 'Junio' }).subscribe(() => {
      expect(service.duplicateBudget).toHaveBeenCalledWith(10, 2026, 5, {
        targetYear: 2026,
        targetMonth: 6,
        name: 'Junio'
      });
      expect(service.listBudgets).toHaveBeenCalledWith(10, jasmine.objectContaining({ year: 2026 }));
      expect(service.getBudgetDetail).toHaveBeenCalledWith(10, 2026, 6);
      done();
    });
  });

  it('creates annual budget and refreshes target year list and detail', (done) => {
    store
      .createAnnualBudget(10, {
        year: 2026,
        name: 'Presupuesto 2026',
        status: 'ACTIVE',
        subBudgets: [{ name: 'Mercado', categoryId: 3, plannedAmount: 500000 }]
      })
      .subscribe(() => {
        expect(service.createAnnualBudget).toHaveBeenCalledWith(10, {
          year: 2026,
          name: 'Presupuesto 2026',
          status: 'ACTIVE',
          subBudgets: [{ name: 'Mercado', categoryId: 3, plannedAmount: 500000 }]
        });
        expect(service.listBudgets).toHaveBeenCalledWith(10, jasmine.objectContaining({ year: 2026, page: 0 }));
        expect(service.getBudgetDetail).toHaveBeenCalled();
        done();
      });
  });

  it('refreshes detail after sub budget changes', (done) => {
    store.getBudgetDetail(10, 2026, 5).subscribe(() => {
      service.getBudgetDetail.calls.reset();

      store.createSubBudget(10, 1, { categoryId: 3, name: 'Mercado', plannedAmount: 500000 }).subscribe(() => {
        expect(service.createSubBudget).toHaveBeenCalledWith(10, 1, {
          categoryId: 3,
          name: 'Mercado',
          plannedAmount: 500000
        });
        expect(service.getBudgetDetail).toHaveBeenCalledWith(10, 2026, 5);
        done();
      });
    });
  });

  it('previews a forward change without mutating selected detail', (done) => {
    const plan: SubBudgetForwardPlanResponseDto = { months: [{ year: 2026, month: 5, status: 'WILL_UPDATE' }] };
    service.previewSubBudgetForward.and.returnValue(of(plan));

    store.getBudgetDetail(10, 2026, 5).subscribe(() => {
      store
        .previewSubBudgetForward(10, 1, { action: 'UPDATE', subBudgetId: 2, name: 'Mercado', plannedAmount: 600000, categoryId: 3 })
        .subscribe((response) => {
          expect(service.previewSubBudgetForward).toHaveBeenCalledWith(10, 1, {
            action: 'UPDATE',
            subBudgetId: 2,
            name: 'Mercado',
            plannedAmount: 600000,
            categoryId: 3
          });
          expect(response).toEqual(plan);
          expect(service.getBudgetDetail).toHaveBeenCalledTimes(1);
          done();
        });
    });
  });

  it('applies a forward change and refreshes the selected detail', (done) => {
    const applyResponse: SubBudgetForwardApplyResponseDto = { months: [{ year: 2026, month: 5, outcome: 'APPLIED' }] };
    service.applySubBudgetForward.and.returnValue(of(applyResponse));

    store.getBudgetDetail(10, 2026, 5).subscribe(() => {
      service.getBudgetDetail.calls.reset();

      store
        .applySubBudgetForward(10, 1, { action: 'DELETE', subBudgetId: 2, months: [6, 7] })
        .subscribe((response) => {
          expect(service.applySubBudgetForward).toHaveBeenCalledWith(10, 1, { action: 'DELETE', subBudgetId: 2, months: [6, 7] });
          expect(response).toEqual(applyResponse);
          expect(service.getBudgetDetail).toHaveBeenCalledWith(10, 2026, 5);
          done();
        });
    });
  });

  it('loads persisted period and list filters per account', () => {
    localStorage.setItem(
      'easyFinance.filters.budgets.10',
      JSON.stringify({ selectedYear: 2026, selectedMonth: 6, year: 2026, status: 'ACTIVE', sort: 'year,asc' })
    );
    localStorage.setItem(
      'easyFinance.filters.budgets.11',
      JSON.stringify({ selectedYear: 2027, selectedMonth: 1, year: 2027, status: 'CLOSED' })
    );

    expect(store.loadPersistedFilters(10)).toEqual({
      selectedYear: 2026,
      selectedMonth: 6,
      year: 2026,
      status: 'ACTIVE',
      sort: 'year,asc'
    });
    expect(store.loadPersistedFilters(11)).toEqual(jasmine.objectContaining({ selectedYear: 2027, selectedMonth: 1 }));
  });

  it('updates period sort while preserving existing list filters', (done) => {
    store.loadBudgets(10, { year: 2026, status: 'ACTIVE', page: 2 }).subscribe(() => {
      service.listBudgets.calls.reset();

      store.loadBudgets(10, { sort: 'month,asc', page: 0 }, { persist: true }).subscribe(() => {
        expect(service.listBudgets).toHaveBeenCalledWith(
          10,
          jasmine.objectContaining({ year: 2026, status: 'ACTIVE', page: 0, sort: 'month,asc' })
        );
        expect(JSON.parse(localStorage.getItem('easyFinance.filters.budgets.10') ?? '{}')).toEqual(
          jasmine.objectContaining({ year: 2026, status: 'ACTIVE', sort: 'month,asc' })
        );
        done();
      });
    });
  });

  it('persists selected period and clears back to defaults', (done) => {
    store.getBudgetDetail(10, 2026, 5, { persist: true }).subscribe(() => {
      expect(JSON.parse(localStorage.getItem('easyFinance.filters.budgets.10') ?? '{}')).toEqual(jasmine.objectContaining({
        selectedYear: 2026,
        selectedMonth: 5
      }));

      const defaults = store.clearPersistedFilters(10);

      expect(localStorage.getItem('easyFinance.filters.budgets.10')).toBeNull();
      expect(defaults.selectedMonth).toBeGreaterThanOrEqual(1);
      expect(store.filters().status).toBeNull();
      done();
    });
  });
  describe('financial cycles (EF-07)', () => {
    it('defaults the selected period to the current cycle label (mes de cierre)', () => {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date(2026, 11, 20, 12, 0, 0));
      (TestBed.inject(PeriodStore) as unknown as { setState(state: object): void }).setState({
        accountId: 10,
        mode: 'FINANCIAL_CYCLE',
        businessDate: null,
        currentPeriod: null,
        configs: [{ cycleStartDay: 15, effectiveYear: 2026, effectiveMonth: 12 }],
        pendingConfig: null
      });

      try {
        // 20 dic con S=15 desde 2026-12: pertenece al ciclo etiquetado enero 2027.
        const defaults = store.clearPersistedFilters(10);

        expect(defaults.selectedYear).toBe(2027);
        expect(defaults.selectedMonth).toBe(1);
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('uses a versioned storage key for cycle accounts and ignores stale selectedYear/selectedMonth', () => {
      (TestBed.inject(PeriodStore) as unknown as { setState(state: object): void }).setState({
        accountId: 10,
        mode: 'FINANCIAL_CYCLE',
        businessDate: null,
        currentPeriod: null,
        configs: [{ cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 }],
        pendingConfig: null
      });
      localStorage.setItem('easyFinance.filters.budgets.10', JSON.stringify({ selectedYear: 2020, selectedMonth: 3, year: 2020 }));

      expect(store.loadPersistedFilters(10).selectedYear).not.toBe(2020);
    });

    it('keeps what was saved in calendar mode untouched', () => {
      localStorage.setItem('easyFinance.filters.budgets.10', JSON.stringify({ selectedYear: 2026, selectedMonth: 6, year: 2026 }));

      expect(store.loadPersistedFilters(10)).toEqual(jasmine.objectContaining({ selectedYear: 2026, selectedMonth: 6 }));
    });
  });
});
