import { DebtPaymentCashflowTreatment } from './debt.models';
import { ExpenseResponse } from './expense.models';
import { DebtPaymentType } from './enums';

/** EF-03: monetary decision about the difference between a reconciled expense and its debt payment. */
export type ReconciliationDifferenceTreatment = 'PAYMENT_ONLY' | 'PAYMENT_PLUS_EXCESS';

export type ReconciliationAcknowledgement = 'AMOUNT' | 'DATE' | 'MONTH_DIFFERENT' | 'PARTICIPANT' | 'PAYMENT_METHOD';

export interface ReconciliationDifferences {
  /** Gasto - pago, con signo. */
  amountDifference: number;
  /** Fecha del gasto - fecha del pago, en días. */
  daysDifference: number;
  monthDifferent: boolean;
  participantDifferent: boolean;
  paymentMethodDifferent: boolean;
}

export interface ReconciliationAmounts {
  coveredAmount: number;
  cashOutflowAmount: number;
  excessCashAmount: number;
  recordDifferenceAmount: number;
  paymentAboveExpenseAmount: number;
  cashDuplicateRemovedAmount: number;
}

export interface ReconciliationCandidate {
  expense: ExpenseResponse;
  eligible: boolean;
  blockingReasons: string[];
  amountDifference: number;
  daysDifference: number;
  monthDifferent: boolean;
  sameParticipant: boolean;
  /** null: not comparable (the payment has no generated expense) — never a confirmed difference. */
  samePaymentMethod: boolean | null;
}

export interface ReconciliationCandidatesResponse {
  paymentBlockingReasons: string[];
  from: string;
  to: string;
  candidates: ReconciliationCandidate[];
}

export interface ProposedPayment {
  paymentType: DebtPaymentType;
  capitalAmount: number;
  interestAmount: number;
  paymentDate: string;
  participantId?: number | null;
}

export interface ReconciliationPreviewRequest {
  expenseId: number;
  differenceTreatment?: ReconciliationDifferenceTreatment | null;
}

export interface DebtReconciliationPreviewRequest extends ReconciliationPreviewRequest {
  proposedPayment: ProposedPayment;
}

export interface ReconciliationPeriodImpact {
  period: string;
  cashBefore: number;
  cashAfter: number;
  conceptualBefore: number;
  conceptualAfter: number;
}

export interface ReconciliationPreview {
  accountId: number;
  debtId: number;
  paymentId: number | null;
  expenseId: number;
  payment: {
    amount: number;
    capitalAmount: number;
    interestAmount: number;
    paymentDate: string;
    participantId?: number | null;
    status: string;
    cashflowTreatment: DebtPaymentCashflowTreatment;
    hasGeneratedExpense: boolean;
  };
  expense: ExpenseResponse;
  eligible: boolean;
  blockingReasons: string[];
  differences: ReconciliationDifferences;
  requiredAcknowledgements: ReconciliationAcknowledgement[];
  allowedTreatments: ReconciliationDifferenceTreatment[];
  treatmentRequired: boolean;
  differenceTreatment: ReconciliationDifferenceTreatment | null;
  amounts: ReconciliationAmounts;
  impact: {
    periods: ReconciliationPeriodImpact[];
    range: { cashBefore: number; cashAfter: number; conceptualBefore: number; conceptualAfter: number };
    paymentCashDate: string;
    excessCashDate: string | null;
    expensePeriod: string;
    paymentPeriod: string;
    budget: {
      changes: boolean;
      executionAmount: number;
      categoryId?: number | null;
      participantId?: number | null;
      period: string;
      note?: string | null;
    };
  };
  previewFingerprint: string;
}

export interface ReconcileExpenseRequest {
  expenseId: number;
  /** Trimmed by the backend; 5 to 500 characters. */
  reason: string;
  differenceTreatment?: ReconciliationDifferenceTreatment | null;
  acknowledgedDifferences: ReconciliationAcknowledgement[];
  previewFingerprint: string;
}

export interface UnlinkReconciliationRequest {
  reason: string;
  /** Identidad del vínculo revisado: expenseId y reconciledAt de la conciliación vigente (string tal cual). */
  expenseId: number;
  reconciledAt: string;
}

export interface ProposedPaymentCandidatesQuery {
  paymentDate: string;
  capitalAmount: number;
  interestAmount?: number | null;
  paymentType?: DebtPaymentType | null;
  participantId?: number | null;
  from?: string | null;
  to?: string | null;
}

export interface DebtPaymentReconciliation {
  accountId: number;
  debtId: number;
  paymentId: number;
  expenseId: number;
  expense: ExpenseResponse;
  differenceTreatment: ReconciliationDifferenceTreatment;
  reconciledAt: string;
  reconciledBy?: number | null;
  differences: ReconciliationDifferences;
  amounts: ReconciliationAmounts;
  paymentAmount: number;
  paymentDate: string;
}

export interface DuplicatePaymentMatch {
  expense: ExpenseResponse;
  daysDifference: number;
  amountDifference: number;
}

export interface DuplicatePaymentCheckResponse {
  possibleMatches: DuplicatePaymentMatch[];
}

/** Informational reconciliation amounts in analytics. All values are >= 0 and are never netted against each other. */
export interface ReconciliationAnalyticsSummary {
  /** Importe de los gastos originales conciliados (fecha del gasto). */
  reconciledExpensesAmount: number;
  /** Importe de los gastos conciliados retirado de la caja para no contarlo dos veces (fecha del gasto). */
  cashDuplicateRemovedAmount: number;
  /** Excedente realmente pagado que se mantiene como salida de caja adicional (fecha del gasto). */
  excessPaidAmount: number;
  /** Diferencia de registro descartada: gasto mayor que el pago, sin salida de caja adicional (fecha del gasto). */
  recordDifferenceAmount: number;
  /** Pago mayor que el gasto: diferencia que queda en caja y servicio de deuda, sin gasto conceptual (fecha del pago). */
  paymentAboveExpenseAmount: number;
}
