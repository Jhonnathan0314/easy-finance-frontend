import { PeriodType } from './period.models';
import type { ReconciliationAnalyticsSummary } from './reconciliation.models';

/** CICLOS-01 F4: ASSIGNED = por período financiero (defecto); RECEIVED = por fecha de recepción (caja real). */
export type IncomeBasis = 'ASSIGNED' | 'RECEIVED';

/** Los mismos ingresos leídos de dos formas; difference = assigned − received. */
export interface IncomeBridge {
  received: number;
  assigned: number;
  difference: number;
}

export interface MonthlySummaryResponse {
  accountId: number;
  year: number;
  month: number;
  /** EF-07: opcionales, ausentes si el backend aún no los devuelve. */
  periodType?: PeriodType | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  transition?: boolean | null;
  totalIncome: number;
  totalExpenses: number;
  /** Ingresos - todos los gastos activos (concepto contable, sin cambios). */
  netBalance: number;
  /** Ingresos - salidas de caja registradas. No es un saldo bancario real. */
  netCashBalance: number;
  /** Saldo ACTUAL (a la fecha de generación), no el saldo al cierre del mes consultado. */
  totalDebtRemaining: number;
  totalDebtPaidInMonth: number;
  /** Conteos por estado ACTUAL de las deudas, no al cierre del mes consultado. */
  activeDebtsCount: number;
  paidDebtsCount: number;
  budgetExpected: number;
  budgetPaid: number;
  budgetPending: number;
  /** EF-03: campos informativos aditivos; ausentes o en cero cuando no hay conciliaciones. */
  reconciliation?: ReconciliationAnalyticsSummary | null;
  generatedAt: string;
  incomeBasis?: IncomeBasis | null;
  receivedIncome?: number | null;
  assignedIncome?: number | null;
  incomeBridge?: IncomeBridge | null;
}

export type MonthlySummaryResponseDto = MonthlySummaryResponse;

export type CashflowGroupBy = 'DAY' | 'WEEK' | 'MONTH' | 'CYCLE';
export type CategoryAggregationLevel = 'LEAF' | 'ROOT' | 'TREE';
export type DebtAnalyticsState = 'ACTIVE' | 'PAID' | 'CANCELLED' | 'ALL';
export interface DebtAnalyticsResponse {
  accountId: number; from: string; to: string; groupBy: CashflowGroupBy; state: DebtAnalyticsState;
  summary: { originalAmount: number; remainingAmount: number; capitalPaid: number; interestPaid: number; totalPaid: number; activeDebtsCount: number; paidDebtsCount: number; cancelledDebtsCount: number; debtsCount: number };
  periods: { period: string; capitalPaid: number; interestPaid: number; totalPaid: number }[];
  debts: { debtId: number; name: string; state: string; originalAmount: number; capitalPaid: number; interestPaid: number; totalPaid: number; remainingAmount: number; paidPercentage: number; paymentsCount: number }[];
  generatedAt: string;
}
export type DebtAnalyticsResponseDto = DebtAnalyticsResponse;

export interface AnalyticsDashboardFilters {
  from: string;
  to: string;
  participantId?: number | null;
  expenseCategoryId?: number | null;
  incomeCategoryId?: number | null;
  paymentMethodId?: number | null;
  expenseStatus?: string | null;
  expensePaymentState?: string | null;
  incomeStatus?: string | null;
  expenseType?: string | null;
  groupBy: CashflowGroupBy;
  debtState?: DebtAnalyticsState;
  /** CICLOS-01 F4: base de los ingresos por categoría (ASSIGNED por defecto). */
  incomeBasis?: IncomeBasis;
  /** EF-07: solo para groupBy=CYCLE. */
  periodType?: PeriodType | null;
  cycleStartDay?: number | null;
  categoryAggregationLevel?: CategoryAggregationLevel;
}

export interface CashflowSummaryResponse {
  accountId: number;
  from: string;
  to: string;
  totalIncome: number;
  totalSimpleExpenseOutflow: number;
  totalDebtPaymentOutflow: number;
  totalOutflow: number;
  netCashflow: number;
  /** Pagos de deuda ya descontados del ingreso: no restan del neto, pero siguen en los indicadores de deuda. */
  totalDebtPaymentAlreadyWithheld: number;
  reconciliation?: ReconciliationAnalyticsSummary | null;
  generatedAt: string;
  /** Base de `totalIncome` y `netCashflow`: ASSIGNED (período asignado, defecto) o RECEIVED. Ausente en backends antiguos (= RECEIVED). */
  incomeBasis?: IncomeBasis | null;
  /** Ingresos por fecha de recepción en el rango (caja real). */
  receivedIncome?: number | null;
  /** Ingresos por período financiero asignado en el rango. */
  assignedIncome?: number | null;
  /** receivedIncome - totalOutflow. */
  netReceivedCashflow?: number | null;
  incomeBridge?: IncomeBridge | null;
}

export type CashflowSummaryResponseDto = CashflowSummaryResponse;

export interface ExpenseSummaryResponse {
  accountId: number;
  from: string;
  to: string;
  totalSimpleExpenses: number;
  totalInstallmentPurchases: number;
  totalExpensesConceptual: number;
  expensesCount: number;
  generatedAt: string;
}

export type ExpenseSummaryResponseDto = ExpenseSummaryResponse;

export interface CashflowItem {
  period: string;
  totalIncome: number;
  simpleExpenseOutflow: number;
  debtPaymentOutflow: number;
  totalOutflow: number;
  netCashflow: number;
}

export type CashflowItemDto = CashflowItem;

export interface CashflowResponse {
  accountId: number;
  from: string;
  to: string;
  groupBy: CashflowGroupBy;
  items: CashflowItem[];
}

export type CashflowResponseDto = CashflowResponse;

export interface CategoryAmountItem {
  categoryId: number;
  categoryName: string;
  amount: number;
  count: number;
  aggregationLevel?: CategoryAggregationLevel;
}

export type CategoryAmountItemDto = CategoryAmountItem;

export interface CategoryBreakdownResponse {
  accountId: number;
  from: string;
  to: string;
  items: CategoryAmountItem[];
  /** Solo en ingresos por categoría. */
  incomeBasis?: IncomeBasis | null;
  incomeBridge?: IncomeBridge | null;
}

export type CategoryBreakdownResponseDto = CategoryBreakdownResponse;

export interface PaymentMethodAmountItem {
  paymentMethodId?: number | null;
  paymentMethodName: string;
  amount: number;
  count: number;
}

export type PaymentMethodAmountItemDto = PaymentMethodAmountItem;

export interface PaymentMethodBreakdownResponse {
  accountId: number;
  from: string;
  to: string;
  items: PaymentMethodAmountItem[];
}

export type PaymentMethodBreakdownResponseDto = PaymentMethodBreakdownResponse;

export interface PaymentMethodTypeAmountItem {
  paymentMethodType: string;
  amount: number;
  count: number;
}

export type PaymentMethodTypeAmountItemDto = PaymentMethodTypeAmountItem;

export interface PaymentMethodTypeBreakdownResponse {
  accountId: number;
  from: string;
  to: string;
  items: PaymentMethodTypeAmountItem[];
}

export type PaymentMethodTypeBreakdownResponseDto = PaymentMethodTypeBreakdownResponse;

/** Los saldos y conteos son ACTUALES (a la fecha de generación), no históricos. */
export interface DebtSummaryResponse {
  accountId: number;
  activeDebtsCount: number;
  paidDebtsCount: number;
  cancelledDebtsCount: number;
  totalDebtAmount: number;
  totalRemainingBalance: number;
  totalPaidAmount: number;
  manualDebtsCount: number;
  installmentExpenseDebtsCount: number;
}

export type DebtSummaryResponseDto = DebtSummaryResponse;

export interface BudgetSummaryResponse {
  accountId: number;
  year: number;
  month: number;
  /** EF-07: opcionales, ausentes si el backend aún no los devuelve. */
  periodType?: PeriodType | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  transition?: boolean | null;
  budgetId?: number | null;
  expectedAmount: number;
  paidAmount: number;
  pendingAmount: number;
  impactsCount: number;
  paidImpactsCount: number;
  activeImpactsCount: number;
  subBudgetsCount: number;
}

export type BudgetSummaryResponseDto = BudgetSummaryResponse;

export interface BudgetVsExpensesByCategoryItem {
  categoryId: number;
  categoryName: string;
  budgetedAmount: number;
  spentAmount: number;
  remainingAmount: number;
  executionPercentage?: number | null;
}

export type BudgetVsExpensesByCategoryItemDto = BudgetVsExpensesByCategoryItem;

export interface BudgetVsExpensesByCategoryResponse {
  accountId: number;
  year: number;
  month: number;
  /** EF-07: opcionales, ausentes si el backend aún no los devuelve. */
  periodType?: PeriodType | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  transition?: boolean | null;
  from: string;
  to: string;
  items: BudgetVsExpensesByCategoryItem[];
}

export type BudgetVsExpensesByCategoryResponseDto = BudgetVsExpensesByCategoryResponse;
