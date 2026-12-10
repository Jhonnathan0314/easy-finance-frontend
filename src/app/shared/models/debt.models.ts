import { CurrencyCode } from './common.models';
import type { ReconcileExpenseRequest } from './reconciliation.models';
import { DebtPaymentStatus, DebtPaymentType, DebtSourceType, DebtState } from './enums';

export interface CreateManualDebtRequest {
  name: string;
  description?: string | null;
  totalAmount: number;
  installmentCount?: number | null;
  installmentAmount?: number | null;
  startDate: string;
  dueDate?: string | null;
  notes?: string | null;
  participantId?: number | null;
}

export type DebtPaymentCashflowTreatment = 'CASH_OUTFLOW' | 'ALREADY_WITHHELD';

export interface ReclassifyDebtPaymentCashflowTreatmentRequest {
  cashflowTreatment: DebtPaymentCashflowTreatment;
  /** Trimmed by the backend; 5 to 500 characters. */
  reason: string;
}

export interface RegisterDebtPaymentRequest {
  paymentType: DebtPaymentType;
  capitalAmount: number;
  interestAmount?: number | null;
  paymentDate: string;
  notes?: string | null;
  createExpense?: boolean | null;
  categoryId?: number | null;
  paymentMethodId?: number | null;
  expenseDescription?: string | null;
  /** Omitido = CASH_OUTFLOW. ALREADY_WITHHELD no admite createExpense=true. */
  cashflowTreatment?: DebtPaymentCashflowTreatment | null;
  /** EF-03: vincula un gasto existente en lugar de crear uno asociado. Incompatible con createExpense=true y ALREADY_WITHHELD. */
  reconcileExpense?: ReconcileExpenseRequest | null;
}

export type UpdateDebtPaymentRequest = Pick<
  RegisterDebtPaymentRequest,
  'paymentType' | 'capitalAmount' | 'interestAmount' | 'paymentDate' | 'notes'
>;

export interface DebtResponse {
  id: number;
  accountId: number;
  participantId: number;
  originExpenseId?: number | null;
  sourceType: DebtSourceType;
  name: string;
  description?: string | null;
  totalAmount: number;
  totalCurrency: CurrencyCode;
  scheduledTotalAmount: number;
  remainingAmount: number;
  remainingCurrency: CurrencyCode;
  installmentCount?: number | null;
  installmentAmount?: number | null;
  installmentCurrency?: CurrencyCode | null;
  startDate: string;
  endDate?: string | null;
  state: DebtState;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type DebtResponseDto = DebtResponse;

export interface DebtPaymentResponse {
  id: number;
  accountId: number;
  debtId: number;
  participantId: number;
  paymentType: DebtPaymentType;
  amount: number;
  capitalAmount: number;
  interestAmount: number;
  currency: CurrencyCode;
  paymentDate: string;
  notes?: string | null;
  status: DebtPaymentStatus;
  createdAt: string;
  updatedAt: string;
  hasAssociatedExpense?: boolean;
  cashflowTreatment?: DebtPaymentCashflowTreatment;
  /** EF-03: id del gasto conciliado con este pago (null si no hay conciliación). */
  reconciledExpenseId?: number | null;
}

export type DebtPaymentResponseDto = DebtPaymentResponse;

export interface RegisterDebtPaymentResponse {
  payment: DebtPaymentResponse;
  debt: DebtResponse;
  createdExpenseId?: number | null;
}

export type RegisterDebtPaymentResponseDto = RegisterDebtPaymentResponse;

export interface DebtListFilters {
  state?: DebtState | null;
  sourceType?: DebtSourceType | null;
  participantId?: number | null;
  from?: string | null;
  to?: string | null;
  page?: number | null;
  size?: number | null;
  sort?: string | null;
}

export interface DebtPaymentListFilters {
  from?: string | null;
  to?: string | null;
  paymentType?: DebtPaymentType | null;
  status?: DebtPaymentStatus | null;
  page?: number | null;
  size?: number | null;
  sort?: string | null;
}
