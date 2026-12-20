import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AnalyticsDashboardFilters, CashflowSummaryResponseDto, IncomeResponseDto } from '../../shared/models';
import { AnalyticsApiService } from '../analytics/analytics-api.service';
import { AnalyticsStore } from '../analytics/analytics.store';
import { FinancialFlowsStore } from '../financial-flows/financial-flows.store';
import { IncomeApiService } from '../income/income-api.service';
import { IncomeStore } from '../income/income.store';
import { LiquidityStore } from '../liquidity/liquidity.store';
import { NetWorthStore } from '../net-worth/net-worth.store';

describe('FinancialDataInvalidator (escenario: reasignar período de un ingreso)', () => {
  const income = { id: 1, accountId: 1, amount: 1000, status: 'ACTIVE' } as IncomeResponseDto;
  // Filtros elegidos por la persona usuaria: rango financiero 15 dic - 14 ene, base RECEIVED.
  const filters = {
    from: '2026-12-15',
    to: '2027-01-14',
    groupBy: 'MONTH',
    incomeBasis: 'RECEIVED',
    incomeCategoryId: 3
  } as AnalyticsDashboardFilters;

  let totalIncome: number;
  let analyticsApi: jasmine.SpyObj<AnalyticsApiService>;
  let incomeApi: jasmine.SpyObj<IncomeApiService>;

  const summary = (): CashflowSummaryResponseDto => ({ accountId: 1, from: filters.from, to: filters.to, totalIncome } as CashflowSummaryResponseDto);

  beforeEach(() => {
    localStorage.clear();
    totalIncome = 1000;
    analyticsApi = jasmine.createSpyObj<AnalyticsApiService>('AnalyticsApiService', [
      'getCashflowSummary', 'getExpenseSummary', 'getCashflow', 'getExpensesByCategory', 'getExpensesByPaymentMethod',
      'getExpensesByPaymentMethodType', 'getIncomesByCategory', 'getBudgetVsExpensesByCategory', 'getDebtAnalytics'
    ]);
    analyticsApi.getCashflowSummary.and.callFake(() => of(summary()));
    for (const name of ['getExpenseSummary', 'getCashflow', 'getExpensesByCategory', 'getExpensesByPaymentMethod',
      'getExpensesByPaymentMethodType', 'getIncomesByCategory', 'getBudgetVsExpensesByCategory', 'getDebtAnalytics'] as const) {
      (analyticsApi[name] as jasmine.Spy).and.returnValue(of(null));
    }
    incomeApi = jasmine.createSpyObj<IncomeApiService>('IncomeApiService', ['listIncomes', 'updateIncomePeriod', 'assignPeriods']);
    incomeApi.listIncomes.and.returnValue(of({ content: [income], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    incomeApi.updateIncomePeriod.and.callFake(() => {
      totalIncome = 0; // el importe sale del período consultado (pasa a otro)
      return of(income);
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: AnalyticsApiService, useValue: analyticsApi },
        { provide: IncomeApiService, useValue: incomeApi }
      ]
    });
  });

  afterEach(() => localStorage.clear());

  it('conserva filtros y filtros persistidos, y la recarga con los mismos filtros pide datos nuevos (MANUAL y AUTO)', () => {
    const analytics = TestBed.inject(AnalyticsStore);
    const incomes = TestBed.inject(IncomeStore);

    analytics.applyFilters(1, filters).subscribe();
    expect(analytics.cashflowSummary()?.totalIncome).toBe(1000);
    const filtersBefore = analytics.filters();
    const calls = analyticsApi.getCashflowSummary.calls.count();

    incomes.assignPeriod(1, 1, { year: 2027, month: 2 } as never).subscribe();
    // Datos obsoletos descartados; filtros del store y persistidos intactos.
    expect(analytics.cashflowSummary()).toBeNull();
    expect(analytics.filters()).toEqual(filtersBefore);
    expect(analytics.filters().incomeBasis).toBe('RECEIVED');
    expect(analytics.loadPersistedFilters(1)).toEqual(jasmine.objectContaining({ from: '2026-12-15', to: '2027-01-14', incomeBasis: 'RECEIVED', incomeCategoryId: 3 }));

    // Al volver al Dashboard: mismo rango, nueva petición; el importe ya no cuenta en el período anterior.
    analytics.loadDashboard(1, analytics.loadPersistedFilters(1)).subscribe();
    expect(analyticsApi.getCashflowSummary.calls.count()).toBe(calls + 1);
    expect(analyticsApi.getCashflowSummary.calls.mostRecent().args.slice(1, 3)).toEqual(['2026-12-15', '2027-01-14']);
    expect(analytics.cashflowSummary()?.totalIncome).toBe(0);

    // MANUAL -> AUTO: vuelve a entrar una sola vez (1000, no 2000).
    incomeApi.updateIncomePeriod.and.callFake(() => {
      totalIncome = 1000;
      return of(income);
    });
    incomes.assignPeriod(1, 1, { auto: true } as never).subscribe();
    expect(analytics.cashflowSummary()).toBeNull();
    analytics.loadDashboard(1, analytics.loadPersistedFilters(1)).subscribe();
    expect(analytics.cashflowSummary()?.totalIncome).toBe(1000);
  });

  it('solo descarta datos cacheados: no inventa ni modifica saldos, liquidez ni patrimonio', () => {
    const liquidity = TestBed.inject(LiquidityStore);
    const accounts = [{ id: 5 }] as never;
    liquidity.financialAccounts.set(accounts);
    liquidity.liquidity.set({ total: 123 } as never);
    TestBed.inject(NetWorthStore).view.set({ total: 9 } as never);
    TestBed.inject(FinancialFlowsStore).flows.set({} as never);

    TestBed.inject(IncomeStore).assignPeriod(1, 1, { year: 2027, month: 2 } as never).subscribe();

    expect(liquidity.financialAccounts()).toBe(accounts); // cuentas financieras intactas
    expect(liquidity.liquidity()).toBeNull(); // se recarga al volver
    expect(TestBed.inject(NetWorthStore).view()).toBeNull();
    expect(TestBed.inject(FinancialFlowsStore).flows()).toBeNull();
    expect(incomeApi.updateIncomePeriod).toHaveBeenCalledTimes(1); // ninguna otra escritura
  });
});
