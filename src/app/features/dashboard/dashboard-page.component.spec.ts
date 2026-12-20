import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AnalyticsStore } from '../../core/analytics/analytics.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { PeriodStore } from '../../core/periods/period.store';
import { AccountStore } from '../../core/state/account.store';
import { DialogService } from '../../shared/dialog/dialog.service';
import {
  ApiErrorResponse,
  BudgetVsExpensesByCategoryItemDto,
  CashflowResponseDto,
  CashflowSummaryResponseDto,
  CategoryBreakdownResponseDto,
  DebtAnalyticsResponse,
  ExpenseSummaryResponseDto,
  PaymentMethodBreakdownResponseDto,
  PaymentMethodTypeBreakdownResponseDto
} from '../../shared/models';
import { DashboardPageComponent } from './dashboard-page.component';

describe('DashboardPageComponent', () => {
  const cashflowSummary: CashflowSummaryResponseDto = {
    accountId: 1,
    from: '2026-05-01',
    to: '2026-05-31',
    totalIncome: 3000000,
    totalSimpleExpenseOutflow: 600000,
    totalDebtPaymentOutflow: 200000,
    totalOutflow: 800000,
    netCashflow: 2200000,
    totalDebtPaymentAlreadyWithheld: 0,
    generatedAt: '2026-05-14T00:00:00Z'
  };
  const expenseSummary: ExpenseSummaryResponseDto = {
    accountId: 1,
    from: '2026-05-01',
    to: '2026-05-31',
    totalSimpleExpenses: 600000,
    totalInstallmentPurchases: 1200000,
    totalExpensesConceptual: 1800000,
    expensesCount: 4,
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
        totalIncome: 2000000,
        simpleExpenseOutflow: 300000,
        debtPaymentOutflow: 100000,
        totalOutflow: 400000,
        netCashflow: 1600000
      }
    ]
  };
  const expensesByCategory: CategoryBreakdownResponseDto = {
    accountId: 1,
    from: '2026-05-01',
    to: '2026-05-31',
    items: [
      { categoryId: 1, categoryName: 'Food', amount: 800000, count: 3 },
      { categoryId: 2, categoryName: 'Transport', amount: 400000, count: 2 }
    ]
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
    items: [
      { paymentMethodType: 'CREDIT_CARD', amount: 420000, count: 3 },
      { paymentMethodType: 'CASH', amount: 210000, count: 2 }
    ]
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
      spentAmount: 650000,
      remainingAmount: 150000,
      executionPercentage: 81.25
    },
    {
      categoryId: 4,
      categoryName: 'Unexpected',
      budgetedAmount: 0,
      spentAmount: 120000,
      remainingAmount: -120000,
      executionPercentage: null
    }
  ];

  function configure(
    options: {
      cashflowSummary?: CashflowSummaryResponseDto | null;
      expenseSummary?: ExpenseSummaryResponseDto | null;
      cashflowTimeline?: CashflowResponseDto | null;
      expensesByCategory?: CategoryBreakdownResponseDto | null;
      expensesByPaymentMethod?: PaymentMethodBreakdownResponseDto | null;
      expensesByPaymentMethodType?: PaymentMethodTypeBreakdownResponseDto | null;
      incomesByCategory?: CategoryBreakdownResponseDto | null;
      budgetVsExpensesByCategory?: BudgetVsExpensesByCategoryItemDto[] | null;
      debtAnalytics?: DebtAnalyticsResponse | null;
      error?: ApiErrorResponse | null;
      empty?: boolean;
      archived?: boolean;
      persistedFilters?: unknown;
      cycleStartDay?: number;
      budgetMeta?: { periodType: string | null; periodStart: string; periodEnd: string };
    } = {}
  ): ComponentFixture<DashboardPageComponent> {
    const defaultFilters = { from: '2026-05-01', to: '2026-05-31', groupBy: 'WEEK' };

    TestBed.configureTestingModule({
      imports: [DashboardPageComponent],
      providers: [
        provideRouter([]),
        { provide: AccountsApiService, useValue: { listMembers: () => of([{ participantId: 7, displayName: 'Ana', email: 'a@x.com', role: 'ACCOUNT_ADMIN', status: 'ACTIVE', joinedAt: '' }]) } },
        {
          provide: CatalogsApiService,
          useValue: {
            listCategories: () => of({ content: [{ id: 2, name: 'Food' }], page: 0, size: 100, totalElements: 1, totalPages: 1 }),
            listPaymentMethods: () => of({ content: [{ id: 4, name: 'Cash' }], page: 0, size: 100, totalElements: 1, totalPages: 1 })
          }
        },
        {
          provide: AccountStore,
          useValue: {
            selectedAccountId: signal(1),
            selectedAccountArchived: signal(options.archived ?? false)
          }
        },
        {
          provide: AnalyticsStore,
          useValue: {
            cashflowSummary: signal(
              Object.prototype.hasOwnProperty.call(options, 'cashflowSummary') ? options.cashflowSummary ?? null : cashflowSummary
            ),
            expenseSummary: signal(
              Object.prototype.hasOwnProperty.call(options, 'expenseSummary') ? options.expenseSummary ?? null : expenseSummary
            ),
            cashflowTimeline: signal(
              Object.prototype.hasOwnProperty.call(options, 'cashflowTimeline') ? options.cashflowTimeline ?? null : cashflowTimeline
            ),
            expensesByCategory: signal(
              Object.prototype.hasOwnProperty.call(options, 'expensesByCategory')
                ? options.expensesByCategory ?? null
                : expensesByCategory
            ),
            expensesByPaymentMethod: signal(
              Object.prototype.hasOwnProperty.call(options, 'expensesByPaymentMethod')
                ? options.expensesByPaymentMethod ?? null
                : expensesByPaymentMethod
            ),
            expensesByPaymentMethodType: signal(
              Object.prototype.hasOwnProperty.call(options, 'expensesByPaymentMethodType')
                ? options.expensesByPaymentMethodType ?? null
                : expensesByPaymentMethodType
            ),
            incomesByCategory: signal(
              Object.prototype.hasOwnProperty.call(options, 'incomesByCategory')
                ? options.incomesByCategory ?? null
                : incomesByCategory
            ),
            budgetVsExpensesMeta: signal(options.budgetMeta ?? null),
            budgetVsExpensesByCategory: signal(
              Object.prototype.hasOwnProperty.call(options, 'budgetVsExpensesByCategory')
                ? options.budgetVsExpensesByCategory ?? null
                : budgetVsExpensesByCategory
            ),
            debtAnalytics: signal(options.debtAnalytics ?? null),
            filters: signal(defaultFilters),
            loading: signal(false),
            error: signal(options.error ?? null),
            isEmpty: signal(options.empty ?? false),
            loadPersistedFilters: jasmine.createSpy('loadPersistedFilters').and.returnValue(options.persistedFilters ?? defaultFilters),
            clearPersistedFilters: jasmine.createSpy('clearPersistedFilters').and.returnValue(defaultFilters),
            applyFilters: jasmine.createSpy('applyFilters').and.returnValue(of({}))
          }
        }
      ]
    });

    if (options.cycleStartDay) {
      (TestBed.inject(PeriodStore) as unknown as { setState(state: object): void }).setState({
        accountId: 1,
        mode: 'FINANCIAL_CYCLE',
        businessDate: null,
        currentPeriod: null,
        configs: [{ cycleStartDay: options.cycleStartDay, effectiveYear: 2027, effectiveMonth: 1 }],
        pendingConfig: null
      });
    }

    const fixture = TestBed.createComponent(DashboardPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  function clickTab(fixture: ComponentFixture<DashboardPageComponent>, label: string): void {
    const button = Array.from(fixture.nativeElement.querySelectorAll('.dashboard-tabs button')).find((item) =>
      (item as HTMLElement).textContent?.includes(label)
    ) as HTMLButtonElement;

    button.click();
    fixture.detectChanges();
  }

  // The component derives its period presets and the detected period mode from the current date, so every spec
  // runs against a frozen clock (15 May 2026, matching the fixed 2026-05 filters used below). The clock is always
  // uninstalled afterwards so other specs keep the real Date.
  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 4, 15, 12, 0, 0));
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    TestBed.resetTestingModule();
  });

  it('links to Flujos financieros and notes that legacy conceptual consumption differs from economic consumption, without changing the legacy figures', () => {
    const fixture = configure();
    const link = fixture.nativeElement.querySelector('[data-testid="financial-flows-link"]') as HTMLAnchorElement;

    expect(link.getAttribute('href')).toBe('/app/accounts/1/financial-flows');
    expect(fixture.nativeElement.querySelector('[data-testid="financial-flows-note"]').textContent).toContain('consumo conceptual');
    expect(fixture.nativeElement.querySelector('[data-testid="financial-flows-note"]').textContent).toContain('no es igual al consumo económico');
    // las cifras legadas siguen siendo las del endpoint expense-summary (1.800.000 conceptual)
    expect(fixture.nativeElement.textContent).toContain('Total conceptual');
  });

  it('renders local tabs and shows summary by default', () => {
    const fixture = configure();
    const text = fixture.nativeElement.textContent;

    expect(text).toContain('Resumen');
    expect(text).not.toContain('Timeline cashflow');
    expect(text).toContain('Gastos');
    expect(text).toContain('Presupuesto');
    expect(fixture.nativeElement.querySelector('.dashboard-tabs button.active')?.textContent).toContain('Resumen');
    expect(text).toContain('Este mes');
    expect(text).toContain('Mes anterior');
    expect(text).toContain('Últimos 3 meses');
    expect(text).toContain('Este año');
    expect(text).toContain('Personalizado');
    expect(text).not.toContain('Refrescar');
    expect(text).not.toContain('Aplicar mes');
    expect(text).toContain('Flujo de caja real');
    expect(text).toContain('Ingresos recibidos');
    expect(text).toContain('Gastos pagados');
    expect(text).toContain('Pagos de deuda');
    expect(text).toContain('Compras cuotas');
    expect(text).toContain('Total conceptual');
  });

  it('validates invalid date ranges locally', () => {
    const fixture = configure();
    const store = TestBed.inject(AnalyticsStore) as jasmine.SpyObj<AnalyticsStore>;

    fixture.componentInstance.filtersForm.patchValue({ from: '2026-06-01', to: '2026-05-01' });
    fixture.componentInstance.loadDashboard();

    expect(fixture.componentInstance.localError()).toContain('fecha inicial');
    expect(store.applyFilters).toHaveBeenCalledTimes(1);
  });

  it('validates maximum 24 month range', () => {
    const fixture = configure();

    fixture.componentInstance.filtersForm.patchValue({ from: '2024-01-01', to: '2026-02-01' });
    fixture.componentInstance.loadDashboard();

    expect(fixture.componentInstance.localError()).toContain('24 meses');
  });

  it('applies a specific month range', () => {
    const fixture = configure();
    const store = TestBed.inject(AnalyticsStore) as jasmine.SpyObj<AnalyticsStore>;
    store.applyFilters.calls.reset();

    fixture.componentInstance.filtersForm.patchValue({ specificYear: '2026', specificMonth: '3' });
    fixture.componentInstance.applySpecificMonth();

    expect(fixture.componentInstance.filtersForm.getRawValue()).toEqual(jasmine.objectContaining({
      from: '2026-03-01',
      to: '2026-03-31',
      specificYear: '2026',
      specificMonth: '3'
    }));
    expect(store.applyFilters).toHaveBeenCalledWith(1, jasmine.objectContaining({
      from: '2026-03-01',
      to: '2026-03-31'
    }));
  });

  it('calculates leap year February for a specific month', () => {
    const fixture = configure();

    fixture.componentInstance.filtersForm.patchValue({ specificYear: '2024', specificMonth: '2' });
    fixture.componentInstance.applySpecificMonth();

    expect(fixture.componentInstance.filtersForm.getRawValue()).toEqual(jasmine.objectContaining({
      from: '2024-02-01',
      to: '2024-02-29'
    }));
  });

  it('syncs the specific month selector when from and to are an exact month', () => {
    const fixture = configure();

    fixture.componentInstance.filtersForm.patchValue({ from: '2026-07-01', to: '2026-07-31' });
    fixture.componentInstance.syncSpecificMonthFromRange();

    expect(fixture.componentInstance.filtersForm.getRawValue()).toEqual(jasmine.objectContaining({
      specificYear: '2026',
      specificMonth: '7'
    }));
  });

  it('clears the specific month selector when from and to are not an exact month', () => {
    const fixture = configure();

    fixture.componentInstance.filtersForm.patchValue({ from: '2026-07-02', to: '2026-07-31' });
    fixture.componentInstance.syncSpecificMonthFromRange();

    expect(fixture.componentInstance.filtersForm.getRawValue()).toEqual(jasmine.objectContaining({
      specificYear: '',
      specificMonth: ''
    }));
  });

  it('loads persisted filters on init', () => {
    const fixture = configure({
      persistedFilters: {
        from: '2026-04-01',
        to: '2026-04-30',
        participantId: 7,
        expenseCategoryId: 2,
        incomeCategoryId: 3,
        paymentMethodId: 4,
        expenseStatus: 'ACTIVE',
        expensePaymentState: 'PAID',
        incomeStatus: 'CANCELLED',
        expenseType: 'SIMPLE',
        groupBy: 'DAY'
      }
    });
    const raw = fixture.componentInstance.filtersForm.getRawValue();

    expect(raw.from).toBe('2026-04-01');
    expect(raw.to).toBe('2026-04-30');
    expect(raw.participantId).toBe('7');
    expect(raw.expenseCategoryId).toBe('2');
    expect(raw.incomeCategoryId).toBe('3');
    expect(raw.paymentMethodId).toBe('4');
    expect(raw.expenseStatus).toBe('ACTIVE');
    expect(raw.expensePaymentState).toBe('PAID');
    expect(raw.incomeStatus).toBe('CANCELLED');
    expect(raw.expenseType).toBe('SIMPLE');
    expect(raw.groupBy).toBe('DAY');
  });

  it('clears persisted filters and reloads defaults without persisting', () => {
    const fixture = configure();
    const store = TestBed.inject(AnalyticsStore) as jasmine.SpyObj<AnalyticsStore>;
    store.applyFilters.calls.reset();

    fixture.componentInstance.clearFilters();

    expect(store.clearPersistedFilters).toHaveBeenCalledWith(1);
    expect(store.applyFilters).toHaveBeenCalledWith(1, jasmine.objectContaining({ groupBy: 'WEEK' }), { persist: false });
  });

  it('resolves last-month and last-3-months presets across a year boundary', () => {
    jasmine.clock().mockDate(new Date(2027, 0, 15, 12, 0, 0));
    const fixture = configure();
    const store = TestBed.inject(AnalyticsStore) as jasmine.SpyObj<AnalyticsStore>;
    store.applyFilters.calls.reset();

    fixture.componentInstance.selectPeriod('last-month');
    expect(store.applyFilters).toHaveBeenCalledWith(1, jasmine.objectContaining({ from: '2026-12-01', to: '2026-12-31' }));

    store.applyFilters.calls.reset();
    fixture.componentInstance.selectPeriod('last-3-months');
    expect(store.applyFilters).toHaveBeenCalledWith(1, jasmine.objectContaining({ from: '2026-11-01', to: '2027-01-31' }));
  });

  it('applies a period preset immediately', () => {
    const fixture = configure();
    const store = TestBed.inject(AnalyticsStore) as jasmine.SpyObj<AnalyticsStore>;
    store.applyFilters.calls.reset();

    fixture.componentInstance.selectPeriod('this-year');
    const year = new Date().getFullYear();

    expect(fixture.componentInstance.periodMode()).toBe('this-year');
    expect(store.applyFilters).toHaveBeenCalledWith(1, jasmine.objectContaining({
      from: `${year}-01-01`,
      to: `${year}-12-31`
    }));
  });

  it('shows custom period controls only in custom mode', () => {
    const fixture = configure();

    expect(fixture.nativeElement.querySelector('.custom-period')).toBeNull();

    fixture.componentInstance.selectPeriod('custom');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.custom-period')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Desde');
  });

  it('shows active filters as removable chips and reloads when cleared', () => {
    const fixture = configure({ persistedFilters: { from: '2026-05-01', to: '2026-05-31', groupBy: 'MONTH', participantId: 7 } });
    const store = TestBed.inject(AnalyticsStore) as jasmine.SpyObj<AnalyticsStore>;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.filter-chip')?.textContent).toContain('Participante: Ana');

    store.applyFilters.calls.reset();
    fixture.componentInstance.clearAdvancedFilters();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.filter-chip')).toBeNull();
    expect(store.applyFilters).toHaveBeenCalledWith(1, jasmine.objectContaining({ participantId: null }));
  });

  it('labels debt balances as CURRENT (today), not as the balance at the end of the queried period', () => {
    const debtAnalytics: DebtAnalyticsResponse = {
      accountId: 1, from: '2026-01-01', to: '2026-01-31', groupBy: 'MONTH', state: 'ALL',
      summary: { originalAmount: 5000000, remainingAmount: 3000000, capitalPaid: 1000000, interestPaid: 100000, totalPaid: 1100000, activeDebtsCount: 2, paidDebtsCount: 1, cancelledDebtsCount: 0, debtsCount: 3 },
      periods: [],
      debts: [{ debtId: 1, name: 'Préstamo sintetico', state: 'ACTIVE', originalAmount: 5000000, capitalPaid: 1000000, interestPaid: 100000, totalPaid: 1100000, remainingAmount: 3000000, paidPercentage: 20, paymentsCount: 2 }],
      generatedAt: '2026-05-15T12:00:00Z'
    };
    const fixture = configure({ debtAnalytics });

    clickTab(fixture, 'Deudas');

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Saldo pendiente actual');
    expect(text).toContain('A hoy; no es el saldo al cierre del período consultado.');
    expect(text).toContain('Saldo actual');
    expect(text).toContain('Estado actual: activas 2');
    expect(text).not.toMatch(/Saldo pendiente(?! actual)/);
  });

  it('shows expense breakdowns in the expenses tab', () => {
    const fixture = configure();

    clickTab(fixture, 'Gastos');

    const text = fixture.nativeElement.textContent;

    expect(text).toContain('Gastos por categoría');
    expect(text).toContain('Food');
    expect(text).toContain('Gastos por medio de pago');
    expect(text).toContain('Cash');
    expect(text).toContain('Gastos por tipo de medio de pago');
    expect(text).toContain('Tarjeta de crédito');
    expect(text).toContain('3 registros');
    expect(text).toContain('Ingresos por categoría');
    expect(text).toContain('Salary');
  });

  it('shows payment method type empty state in the expenses tab', () => {
    const fixture = configure({ expensesByPaymentMethodType: { ...expensesByPaymentMethodType, items: [] } });

    clickTab(fixture, 'Gastos');

    expect(fixture.nativeElement.textContent).toContain('No hay gastos por tipo de medio de pago para este rango');
  });

  it('shows monthly budget versus expenses comparison', () => {
    const fixture = configure();

    clickTab(fixture, 'Presupuesto');

    const text = fixture.nativeElement.textContent;

    expect(text).toContain('Presupuesto vs gastos por categoría');
    expect(text).toContain('Food');
    expect(text).toContain('Presupuestado');
    expect(text).toContain('Gastado');
    expect(text).toContain('Restante');
    expect(text).toContain('81,25 %');
  });

  it('shows overrun and no-budget states in budget comparison', () => {
    const fixture = configure();

    clickTab(fixture, 'Presupuesto');

    const text = fixture.nativeElement.textContent;

    expect(text).toContain('Unexpected');
    expect(text).toContain('Sin presupuesto');
    expect(text).toContain('Sobre-ejecucion');
    expect(fixture.nativeElement.querySelector('.comparison-row.overrun')).not.toBeNull();
  });

  it('shows monthly-only message for non-monthly ranges', () => {
    const fixture = configure();

    fixture.componentInstance.filtersForm.patchValue({ from: '2026-05-10', to: '2026-05-31' });
    clickTab(fixture, 'Presupuesto');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('La comparacion contra presupuesto esta disponible para un mes especifico');
  });

  it('shows budget comparison empty state', () => {
    const fixture = configure({ budgetVsExpensesByCategory: [] });

    clickTab(fixture, 'Presupuesto');

    expect(fixture.nativeElement.textContent).toContain('No hay presupuesto ni gastos por categoría para este mes');
  });

  it('shows empty state', () => {
    const fixture = configure({
      cashflowSummary: { ...cashflowSummary, totalIncome: 0, totalOutflow: 0, netCashflow: 0 },
      expenseSummary: { ...expenseSummary, totalExpensesConceptual: 0, expensesCount: 0 },
      cashflowTimeline: { ...cashflowTimeline, items: [] },
      expensesByCategory: { ...expensesByCategory, items: [] },
      expensesByPaymentMethod: { ...expensesByPaymentMethod, items: [] },
      expensesByPaymentMethodType: { ...expensesByPaymentMethodType, items: [] },
      incomesByCategory: { ...incomesByCategory, items: [] },
      budgetVsExpensesByCategory: [],
      empty: true
    });

    expect(fixture.nativeElement.textContent).toContain('Sin movimientos para este rango');
  });

  it('shows backend error', () => {
    const fixture = configure({
      error: {
        timestamp: '',
        status: 400,
        error: 'Bad Request',
        code: 'ANALYTICS_DATE_RANGE_TOO_LARGE',
        message: 'Range too large',
        path: '',
        correlationId: null,
        details: []
      }
    });

    expect(fixture.nativeElement.textContent).toContain('El rango máximo permitido es de 24 meses');
    expect(fixture.nativeElement.textContent).toContain('Reintentar');
  });

  it('reflects positive and negative net cashflow', () => {
    const positiveFixture = configure();
    expect(positiveFixture.nativeElement.querySelector('.metric-card.positive')).not.toBeNull();

    TestBed.resetTestingModule();
    const negativeFixture = configure({ cashflowSummary: { ...cashflowSummary, netCashflow: -50000 } });
    expect(negativeFixture.nativeElement.querySelector('.metric-card.negative')).not.toBeNull();
  });

  it('calculates proportional bars', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    expect(component.categoryPercent(expensesByCategory.items[0], expensesByCategory.items)).toBe(100);
    expect(component.categoryPercent(expensesByCategory.items[1], expensesByCategory.items)).toBe(50);
    expect(component.paymentMethodPercent(expensesByPaymentMethod.items[0], expensesByPaymentMethod.items)).toBe(100);
    expect(component.paymentMethodTypePercent(expensesByPaymentMethodType.items[1], expensesByPaymentMethodType.items)).toBe(50);
  });

  describe('EF-03 reconciliation info', () => {
    const reconciliation = {
      reconciledExpensesAmount: 1699633,
      cashDuplicateRemovedAmount: 1699442,
      excessPaidAmount: 191,
      recordDifferenceAmount: 0,
      paymentAboveExpenseAmount: 0
    };

    it('shows a compact help button instead of the long block, and the modal carries the five amounts and a short explanation', async () => {
      const fixture = configure({ cashflowSummary: { ...cashflowSummary, reconciliation } });
      const el = fixture.nativeElement as HTMLElement;

      expect(el.querySelector('.reconciliation-info')).toBeNull();
      expect(el.querySelector('[data-testid="reconciliation-help"] [data-testid="help-button"]')).toBeTruthy();
      expect(el.textContent).not.toContain('nunca se netea');

      const dialog = TestBed.inject(DialogService);
      const informed = spyOn(dialog, 'inform').and.resolveTo();
      el.querySelector<HTMLButtonElement>('[data-testid="reconciliation-help"] [data-testid="help-button"]')!.click();

      const arg = informed.calls.mostRecent().args[0];
      expect(arg.title).toContain('Conciliaciones');
      for (const label of ['Gastos originales conciliados', 'Duplicidad de caja eliminada', 'Excedente realmente pagado', 'Diferencia de registro descartada', 'Pago mayor que el gasto']) {
        expect(arg.message).toContain(label);
      }
      expect(arg.message).toContain('no se suman entre sí');
      expect(arg.message).toContain('1.699.633');
    });

    it('shows nothing when the field is missing or all amounts are zero', () => {
      const missing = configure({ cashflowSummary });
      expect(missing.nativeElement.querySelector('[data-testid="reconciliation-help"]')).toBeNull();
      TestBed.resetTestingModule();

      const zeros = configure({
        cashflowSummary: {
          ...cashflowSummary,
          reconciliation: { reconciledExpensesAmount: 0, cashDuplicateRemovedAmount: 0, excessPaidAmount: 0, recordDifferenceAmount: 0, paymentAboveExpenseAmount: 0 }
        }
      });
      expect(zeros.nativeElement.querySelector('[data-testid="reconciliation-help"]')).toBeNull();
    });
  });

  describe('EF-04 installment purchases wording', () => {
    it('keeps the value and clarifies it is the original amount, not pending capital', () => {
      const fixture = configure();
      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

      expect(text).toContain('Compras cuotas (importe original)');
      expect(text).toContain('Es el importe original de las compras a cuotas, no el capital pendiente.');
    });
  });
  describe('financial cycles (EF-07)', () => {
    beforeEach(() => {
      jasmine.clock().mockDate(new Date(2026, 11, 10, 12, 0, 0));
    });

    it('offers cycle presets instead of month presets when the account uses cycles', () => {
      const fixture = configure({ cycleStartDay: 15 });
      const text = fixture.nativeElement.textContent;

      expect(text).toContain('Ciclo actual');
      expect(text).toContain('Ciclo anterior');
      expect(text).toContain('Últimos 3 ciclos');
      expect(text).not.toContain('Este mes');
    });

    it('resolves current, previous and last-3 cycle presets with the transition cycle', () => {
      const fixture = configure({ cycleStartDay: 15 });
      const store = TestBed.inject(AnalyticsStore) as jasmine.SpyObj<AnalyticsStore>;

      store.applyFilters.calls.reset();
      fixture.componentInstance.selectPeriod('this-cycle');
      expect(store.applyFilters).toHaveBeenCalledWith(1, jasmine.objectContaining({ from: '2026-12-01', to: '2026-12-14' }));

      store.applyFilters.calls.reset();
      fixture.componentInstance.selectPeriod('last-cycle');
      expect(store.applyFilters).toHaveBeenCalledWith(1, jasmine.objectContaining({ from: '2026-11-01', to: '2026-11-30' }));

      store.applyFilters.calls.reset();
      fixture.componentInstance.selectPeriod('last-3-cycles');
      expect(store.applyFilters).toHaveBeenCalledWith(1, jasmine.objectContaining({ from: '2026-10-01', to: '2026-12-14' }));
    });

    it('resolves «Este año» as the financial year of the current label, not Jan 1 - Dec 31', () => {
      jasmine.clock().mockDate(new Date(2026, 11, 20, 12, 0, 0));
      const fixture = configure({ cycleStartDay: 15 });
      const store = TestBed.inject(AnalyticsStore) as jasmine.SpyObj<AnalyticsStore>;

      store.applyFilters.calls.reset();
      fixture.componentInstance.selectPeriod('this-year');

      expect(store.applyFilters).toHaveBeenCalledWith(1, jasmine.objectContaining({ from: '2026-12-15', to: '2027-12-14' }));
      expect(fixture.componentInstance.periodMode()).toBe('this-year');
    });

    it('enables the budget comparison panel when the range matches a resolved cycle', () => {
      const fixture = configure({ cycleStartDay: 15 });

      fixture.componentInstance.filtersForm.patchValue({ from: '2026-12-15', to: '2027-01-14' });
      clickTab(fixture, 'Presupuesto');
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent;
      expect(text).not.toContain('La comparacion contra presupuesto esta disponible para un mes especifico');
      expect(text).toContain('Enero 2027 (15 dic – 14 ene)');
      expect(text).toContain('Ciclo');
    });

    it('labels the budget panel with the backend snapshot and warns when it differs from the selected range', () => {
      const fixture = configure({
        cycleStartDay: 15,
        budgetMeta: { periodType: 'CALENDAR_MONTH', periodStart: '2026-12-01', periodEnd: '2026-12-31' }
      });
      fixture.componentInstance.filtersForm.patchValue({ from: '2026-12-01', to: '2026-12-14' });
      clickTab(fixture, 'Presupuesto');
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent;
      expect(text).toContain('El presupuesto de esta etiqueta es de tipo Calendario (1 dic – 31 dic)');
      expect(text).toContain('no coincide con el período seleccionado (1 dic – 14 dic)');
      expect(fixture.nativeElement.querySelector('.budget-mismatch')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.budget-comparison-panel .badge').textContent).toContain('Mensual');
      expect(fixture.nativeElement.querySelector('.budget-comparison-panel .badge').textContent).not.toContain('Ciclo');
    });

    it('shows no warning when the snapshot matches the selected cycle', () => {
      const fixture = configure({
        cycleStartDay: 15,
        budgetMeta: { periodType: 'FINANCIAL_CYCLE', periodStart: '2026-12-15', periodEnd: '2027-01-14' }
      });
      fixture.componentInstance.filtersForm.patchValue({ from: '2026-12-15', to: '2027-01-14' });
      clickTab(fixture, 'Presupuesto');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.budget-mismatch')).toBeNull();
      expect(fixture.nativeElement.querySelector('.budget-comparison-panel .badge').textContent).toContain('Ciclo');
      expect(fixture.nativeElement.textContent).toContain('Enero 2027 (15 dic – 14 ene)');
    });

    it('keeps the current behavior when the response has no period fields', () => {
      const fixture = configure({ cycleStartDay: 15 });
      fixture.componentInstance.filtersForm.patchValue({ from: '2026-12-01', to: '2026-12-14' });
      clickTab(fixture, 'Presupuesto');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.budget-mismatch')).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('Diciembre 2026 (1 dic – 14 dic)');
    });

    it('keeps the panel disabled for ranges that match no resolved period', () => {
      const fixture = configure({ cycleStartDay: 15 });

      fixture.componentInstance.filtersForm.patchValue({ from: '2026-12-16', to: '2027-01-14' });
      clickTab(fixture, 'Presupuesto');
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).toContain('La comparacion contra presupuesto esta disponible para un mes especifico');
    });

    it('applies a specific cycle chosen in the period selector to from/to', () => {
      const fixture = configure({ cycleStartDay: 15 });
      const store = TestBed.inject(AnalyticsStore) as jasmine.SpyObj<AnalyticsStore>;
      store.applyFilters.calls.reset();

      fixture.componentInstance.onCustomSelection({ periodType: 'RETROSPECTIVE_CYCLE', year: 2026, month: 12, cycleStartDay: 15 });

      expect(fixture.componentInstance.filtersForm.getRawValue()).toEqual(
        jasmine.objectContaining({ from: '2026-11-15', to: '2026-12-14' })
      );
      expect(store.applyFilters).toHaveBeenCalledWith(1, jasmine.objectContaining({ from: '2026-11-15', to: '2026-12-14' }));
    });

    it('offers grouping by cycle only for cycle accounts', () => {
      expect(configure({ cycleStartDay: 15 }).componentInstance.groupByOptions).toContain('CYCLE');
      TestBed.resetTestingModule();
      expect(configure().componentInstance.groupByOptions).not.toContain('CYCLE');
    });
  });

  describe('base de los ingresos (CICLOS-01 F4)', () => {
    const bridge = { received: 3000000, assigned: 3500000, difference: 500000 };

    it('shows the period result by assigned income with the real-cash block, for the reported case', () => {
      const fixture = configure({
        cashflowSummary: {
          ...cashflowSummary,
          from: '2026-12-15',
          to: '2027-01-14',
          incomeBasis: 'ASSIGNED',
          totalIncome: 26667700,
          totalSimpleExpenseOutflow: 684702,
          totalDebtPaymentOutflow: 1699354,
          totalOutflow: 2384056,
          netCashflow: 24283644,
          receivedIncome: 5952100,
          assignedIncome: 26667700,
          netReceivedCashflow: 3568044,
          incomeBridge: { received: 5952100, assigned: 26667700, difference: 20715600 }
        }
      });
      const root = fixture.nativeElement as HTMLElement;
      const clean = (value: string | null) => (value ?? '').replace(/[\u00a0\u202f]/g, ' ');
      const text = clean(root.textContent);

      expect(text).toContain('Resultado del período financiero');
      expect(text).toContain('Ingresos por período financiero asignado');
      expect(text).toContain('Ingresos del período (asignados)');
      expect(text).toContain('Neto del período');
      for (const amount of ['26.667.700', '684.702', '1.699.354', '2.384.056', '24.283.644']) {
        expect(text).toContain(amount);
      }
      const real = clean((root.querySelector('[data-testid="real-cash"]') as HTMLElement).textContent);
      expect(real).toContain('Caja real (fecha de recepción)');
      expect(real).toContain('5.952.100');
      expect(real).toContain('3.568.044');
      expect(real).toContain('Por fecha de recepción:');
    });

    it('tolerates a backend without the new fields (legacy received basis)', () => {
      const root = configure().nativeElement as HTMLElement;

      expect(root.querySelector('[data-testid="real-cash"]')).toBeNull();
      expect(root.textContent).toContain('Flujo de caja real');
      expect(root.textContent).toContain('Neto de caja');
    });

    it('labels the cash flow as real cash by received date and explains the difference with the assigned period only when there is one', () => {
      const fixture = configure({ cashflowSummary: { ...cashflowSummary, incomeBasis: 'RECEIVED', incomeBridge: bridge } });
      const text = fixture.nativeElement.textContent as string;

      expect(text).toContain('Caja real: fecha de recepción');
      expect(text).toContain('Por período asignado:');
      expect(text).toContain('diferencia');
      expect(text).toContain('cuenta en ese período, no en el de su fecha');

    });

    it('shows no explanation when both bases agree', () => {
      const fixture = configure({ cashflowSummary: { ...cashflowSummary, incomeBasis: 'RECEIVED', incomeBridge: { received: 1, assigned: 1, difference: 0 } } });
      expect(fixture.nativeElement.querySelector('.basis-note')).toBeNull();
    });

    it('shows no note when the backend does not send a bridge', () => {
      const fixture = configure();
      expect(fixture.nativeElement.querySelector('.basis-note')).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('Caja real: fecha de recepción');
    });

    it('offers the income-by-category basis, assigned period by default, with its own explanation', () => {
      const fixture = configure({ incomesByCategory: { ...incomesByCategory, incomeBasis: 'ASSIGNED', incomeBridge: bridge } });
      clickTab(fixture, 'Gastos');
      const select = fixture.nativeElement.querySelector('.basis-select select') as HTMLSelectElement;

      expect(select.value).toBe('ASSIGNED');
      expect(Array.from(select.options).map((option) => option.textContent?.trim())).toEqual(['Período asignado', 'Fecha de recepción']);
      expect(fixture.nativeElement.querySelector('.basis-note')?.textContent).toContain('Por fecha de recepción: ');
    });

    it('keeps the partial-range rule one click away on the assigned basis (help button), even when both bases agree', () => {
      const same = { received: 1, assigned: 1, difference: 0 };
      const fixture = configure({ incomesByCategory: { ...incomesByCategory, incomeBasis: 'ASSIGNED', incomeBridge: same } });
      clickTab(fixture, 'Gastos');

      expect(fixture.nativeElement.querySelector('.basis-note')).toBeNull();
      const rule = fixture.nativeElement.querySelector('[data-testid="income-basis-rule"]') as HTMLElement;
      expect(rule.textContent?.trim()).toBe('?');
      const informed = spyOn(TestBed.inject(DialogService), 'inform').and.resolveTo();
      rule.querySelector<HTMLButtonElement>('[data-testid="help-button"]')!.click();

      expect(informed.calls.mostRecent().args[0].message).toContain('cuenta en la fecha de inicio de ese período');
      expect(informed.calls.mostRecent().args[0].message).toContain('no abarca períodos completos');
    });

    it('no longer prints the «Generado» timestamp under the cash flow', () => {
      const fixture = configure({ cashflowSummary });

      expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Generado');
      expect((fixture.nativeElement as HTMLElement).querySelector('.generated-at')).toBeNull();
    });

    it('does not show the partial-range rule on the received basis', () => {
      const fixture = configure({ persistedFilters: { from: '2026-05-01', to: '2026-05-31', groupBy: 'WEEK', incomeBasis: 'RECEIVED' } });
      clickTab(fixture, 'Gastos');
      expect(fixture.nativeElement.querySelector('[data-testid="income-basis-rule"]')).toBeNull();
    });

    it('reloads with the chosen basis and restores the saved one', () => {
      const fixture = configure({ persistedFilters: { from: '2026-05-01', to: '2026-05-31', groupBy: 'WEEK', incomeBasis: 'RECEIVED' } });
      const store = TestBed.inject(AnalyticsStore) as unknown as { applyFilters: jasmine.Spy };
      clickTab(fixture, 'Gastos');
      const select = fixture.nativeElement.querySelector('.basis-select select') as HTMLSelectElement;
      expect(select.value).toBe('RECEIVED');

      select.value = 'ASSIGNED';
      select.dispatchEvent(new Event('change'));
      jasmine.clock().tick(500);

      expect(store.applyFilters).toHaveBeenCalledWith(1, jasmine.objectContaining({ incomeBasis: 'ASSIGNED' }));
    });
  });
});
