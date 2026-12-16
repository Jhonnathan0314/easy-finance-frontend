import { CurrencyCode } from './common.models';
import { DebtState, ExpenseFinancialState, ExpensePaymentState, ExpenseSourceType, ExpenseStatus, ExpenseType } from './enums';

export interface CreateExpenseRequest {
  categoryId: number;
  paymentMethodId: number;
  description: string;
  amount: number;
  expenseDate: string;
  paymentState?: ExpensePaymentState | null;
  participantId?: number | null;
}

export interface UpdateExpenseRequest {
  categoryId: number;
  paymentMethodId: number;
  description: string;
  amount: number;
  expenseDate: string;
  paymentState: ExpensePaymentState;
  participantId?: number | null;
}

export interface DuplicateExpenseRequest {
  expenseDate: string;
  amount?: number;
  description?: string;
  paymentState?: ExpensePaymentState;
}

export interface CreateInstallmentExpenseRequest {
  categoryId: number;
  paymentMethodId: number;
  description: string;
  totalAmount: number;
  expenseDate: string;
  installmentCount: number;
  installmentAmount: number;
  firstInstallmentDate: string;
  debtName?: string | null;
  notes?: string | null;
  participantId?: number | null;
}

/** EF-04: situación de la deuda de una compra a cuotas. Ausente en gastos simples y en compras sin deuda. */
export interface InstallmentDebtSummary {
  debtId: number;
  debtState: DebtState;
  originalCapital: number;
  amortizedCapital: number;
  pendingCapital: number;
  interestPaid: number;
  consistent: boolean;
}

export interface ExpenseResponse {
  id: number;
  accountId: number;
  categoryId: number;
  paymentMethodId: number;
  participantId: number;
  description: string;
  amount: number;
  currency: CurrencyCode;
  expenseDate: string;
  paymentState: ExpensePaymentState;
  status: ExpenseStatus;
  expenseType: ExpenseType;
  /** Origin of the expense. May be absent/unknown on older cached data; treat that as a normal (non-debt-payment) expense. */
  sourceType?: ExpenseSourceType | string | null;
  /** Only set when sourceType === 'DEBT_PAYMENT'. */
  sourceDebtPaymentId?: number | null;
  /** Only set when sourceType === 'DEBT_PAYMENT' and the backend could resolve the originating debt. */
  sourceDebtId?: number | null;
  createdAt: string;
  updatedAt: string;
  /** EF-03: pago de deuda con el que este gasto está conciliado (null si no lo está). */
  reconciledDebtPaymentId?: number | null;
  reconciliationDifferenceTreatment?: 'PAYMENT_ONLY' | 'PAYMENT_PLUS_EXCESS' | null;
  reconciledAt?: string | null;
  /** userId de quien concilió. */
  reconciledBy?: number | null;
  /** EF-04: ausente en gastos simples y en backends anteriores (todo opcional). */
  financialState?: ExpenseFinancialState | null;
  installmentDebt?: InstallmentDebtSummary | null;
}

export type ExpenseResponseDto = ExpenseResponse;

export interface ExpenseListFilters {
  from?: string | null;
  to?: string | null;
  search?: string | null;
  categoryIds?: number[] | null;
  paymentMethodIds?: number[] | null;
  participantId?: number | null;
  paymentState?: ExpensePaymentState | null;
  /** EF-04: implica gastos a cuotas; varios estados se envían repetidos (OR). */
  financialStates?: ExpenseFinancialState[] | null;
  expenseType?: ExpenseType | null;
  /** Ausente = ACTIVE (comportamiento histórico). */
  status?: ExpenseStatus | null;
  /** true (sin status) = activos y cancelados. */
  includeCancelled?: boolean | null;
  /** true = only DEBT_PAYMENT origin; false = anything that is not DEBT_PAYMENT; omitted/null = no filter. */
  debtPaymentOrigin?: boolean | null;
  page?: number | null;
  size?: number | null;
  sort?: string | null;
}

/** True only when the backend explicitly reports this expense as originated from a debt payment. */
export function isDebtPaymentExpense(expense: Pick<ExpenseResponse, 'sourceType'>): boolean {
  return expense.sourceType === 'DEBT_PAYMENT';
}

export type ClosingTargetState = Extract<ExpensePaymentState, 'PAID' | 'IN_POCKET'>;

export interface CreditCardClosingRequest {
  paymentMethodId: number;
  from: string;
  to: string;
  categoryIds?: number[];
  targetState?: ClosingTargetState;
  expenseIds?: number[];
  sourceFinancialAccountId?: number;
  idempotencyKey?: string;
  settlementDate?: string;
}

export interface CreditCardClosingCategoryItemDto {
  categoryId: number;
  categoryName: string;
  amount: number;
  count: number;
}

export interface CreditCardClosingPreviewResponseDto {
  paymentMethodId: number;
  from: string;
  to: string;
  totalAmount: number;
  totalCount: number;
  byCategory: CreditCardClosingCategoryItemDto[];
  expenses: ExpenseResponseDto[];
  /** EF-11: códigos de aviso (p. ej. `CLOSING_OVERLAPS_STATEMENT`); el cierre no cambia por ellos. Ausente = sin avisos. */
  warnings?: string[];
}

export interface CreditCardClosingResultResponseDto {
  paymentMethodId: number;
  from: string;
  to: string;
  totalAmount: number;
  updatedCount: number;
  targetState?: ClosingTargetState;
  /** EF-11: códigos de aviso (p. ej. `CLOSING_OVERLAPS_STATEMENT`). */
  warnings?: string[];
}

/** EF-04: capital pendiente/original y porcentaje amortizado, solo con datos consistentes y capital original > 0. */
export function installmentCapitalProgress(expense: Pick<ExpenseResponse, 'installmentDebt'>): { pending: number; original: number; percent: number } | null {
  const debt = expense.installmentDebt;

  if (!debt || debt.consistent !== true || !(debt.originalCapital > 0)) {
    return null;
  }

  return {
    pending: debt.pendingCapital,
    original: debt.originalCapital,
    percent: Math.min(100, Math.max(0, Math.round((debt.amortizedCapital / debt.originalCapital) * 100)))
  };
}
