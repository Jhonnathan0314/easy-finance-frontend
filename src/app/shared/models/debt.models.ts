import { CurrencyCode } from './common.models';
import type { ReconcileExpenseRequest } from './reconciliation.models';
import {
  CapitalCashEffect,
  CapitalMovementStatus,
  CapitalMovementType,
  DatePrecision,
  DebtPaymentKind,
  DebtPaymentStatus,
  DebtPaymentType,
  DebtSourceType,
  DebtState,
  InterestPeriod,
  LegacyRepaymentMode,
  RepaymentMode
} from './enums';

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
  /** EF-05. Omitido = STANDARD. En INTEREST_ONLY no se envían installmentCount/installmentAmount. */
  repaymentMode?: RepaymentMode;
  /** EF-05: FRACCIÓN decimal (1 % = 0.01). Obligatoria y 0 < tasa <= 1 en INTEREST_ONLY. */
  periodicInterestRate?: number | null;
  interestPeriod?: InterestPeriod | null;
  originatedOn?: string | null;
  initialPrincipalDate?: string | null;
  initialPrincipalDatePrecision?: DatePrecision | null;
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

/** EF-05: bloque de intereses (solo INTEREST_ONLY; tasas como fracción). */
export interface DebtInterestSummary {
  expectedInterestPerPeriod: number;
  nominalAnnualRate?: number | null;
  effectiveAnnualRate?: number | null;
  interestPaidTotal: number;
  interestPaymentsCount?: number | null;
  lastInterestPaymentDate?: string | null;
}

/** EF-05: bloque de capital (solo INTEREST_ONLY). */
export interface DebtCapitalSummary {
  initialPrincipal: number;
  additionalDisbursementsTotal: number;
  totalDisbursed: number;
  capitalAmortized: number;
  pendingCapital: number;
  consistent: boolean;
}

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
  /** EF-05 (opcionales: un backend anterior no los envía y se trata como STANDARD). */
  repaymentMode?: RepaymentMode | LegacyRepaymentMode | null;
  periodicInterestRate?: number | null;
  interestPeriod?: InterestPeriod | null;
  originatedOn?: string | null;
  interest?: DebtInterestSummary | null;
  capital?: DebtCapitalSummary | null;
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
  /** EF-05: derivado por el backend (opcional en backends anteriores). */
  paymentKind?: DebtPaymentKind | null;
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

// --- EF-05: movimientos de capital y proyección de intereses ---

export interface CapitalMovementResponse {
  id: number;
  debtId: number;
  movementType: CapitalMovementType;
  amount: number;
  currency: CurrencyCode;
  movementDate?: string | null;
  datePrecision: DatePrecision;
  cashEffect: CapitalCashEffect;
  status: CapitalMovementStatus;
  notes?: string | null;
  createdAt: string;
  /** Clave de idempotencia con la que se creó (opcional; backends anteriores no la envían). */
  idempotencyKey?: string | null;
}

export interface CreateCapitalMovementRequest {
  movementType: 'ADDITIONAL_DISBURSEMENT';
  amount: number;
  movementDate?: string | null;
  datePrecision?: DatePrecision;
  /** En esta fase solo NONE (ampliación histórica, sin movimiento de caja). */
  cashEffect?: 'NONE';
  notes?: string | null;
  /**
   * OBLIGATORIA, 8–100 caracteres (el backend responde 400 VALIDATION_ERROR si falta). Misma clave + mismo contenido => 200 con el movimiento existente (sin duplicar);
   * misma clave con contenido distinto => 409 CAPITAL_MOVEMENT_IDEMPOTENCY_CONFLICT.
   */
  idempotencyKey: string;
}

export interface CreateCapitalMovementResponse {
  movement: CapitalMovementResponse;
  debt: DebtResponse;
}

export interface InterestProjectionResponse {
  currentBalance: number;
  periodicInterestRate: number;
  expectedInterest: number;
  extraCapital?: number | null;
  balanceAfter?: number | null;
  expectedInterestAfter?: number | null;
  monthlySaving?: number | null;
}
