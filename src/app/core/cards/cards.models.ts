/**
 * EF-11: modelos tipados desde el contrato real del backend (docs/api/cards-ef11.md y CardViews.java). Importes en COP.
 * Jackson omite los campos null: todo opcional se declara con `?` y se consulta por presencia (`?.`).
 * Calculado, declarado y estimado nunca se mezclan: cada cifra trae su `basis`.
 */
import { LiquidityWarning, PagedView } from '../liquidity/liquidity.models';

export type Basis = 'CALCULATED' | 'DECLARED' | 'ESTIMATED';
export type DateBasis = 'DECLARED' | 'ESTIMATED' | 'NOT_ESTIMABLE';
export type PeriodStatus = 'OPEN' | 'BILLED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE';
export type OverdueKind = 'BELOW_MINIMUM' | 'ABOVE_MINIMUM_BELOW_TOTAL' | 'MINIMUM_UNKNOWN';
export type CutRule = 'FIXED_DAY' | 'PER_STATEMENT';
export type DueRule = 'DAYS_AFTER_CUT' | 'FIXED_DAY' | 'PER_STATEMENT';
export type CardMovementKind =
  | 'INTEREST'
  | 'LATE_INTEREST'
  | 'FEE'
  | 'INSURANCE'
  | 'TAX'
  | 'OTHER_CHARGE'
  | 'REFUND'
  | 'CHARGE_REVERSAL'
  | 'OTHER_CREDIT';
export type RecordingMode = 'NEW_CHARGE' | 'CLASSIFY_EXISTING_EXPENSE';
export type StatementComponent = 'PREVIOUS_BALANCE' | 'PURCHASES' | 'INSTALLMENTS' | 'INTEREST' | 'FEES' | 'OTHER_CHARGES' | 'CREDITS' | 'PAYMENTS' | 'STATEMENT_TOTAL';
export type CardReconciliationCause = 'UNRECORDED_PURCHASE' | 'PAYMENT_NOT_REGISTERED' | 'INTEREST_FEE_NOT_REGISTERED' | 'INSTALLMENT_TIMING' | 'BANK_ERROR' | 'ROUNDING' | 'OTHER';
export type CardWarning = LiquidityWarning;

export interface DateValue {
  date?: string;
  basis: DateBasis;
}

export interface AmountValue {
  amount?: number;
  basis: Basis;
}

// ---- terms
export interface TermsView {
  id: number;
  financialAccountId: number;
  effectiveFrom: string;
  effectiveTo?: string;
  creditLimit?: number;
  cutRule: CutRule;
  cutDay?: number;
  dueRule: DueRule;
  dueDays?: number;
  dueDay?: number;
  eaRate?: number;
  monthlyRate?: number;
  defaultRate?: number;
  source?: string;
  note?: string;
  status?: string;
  basis: Basis;
  createdAt?: string;
  replayed: boolean;
  warnings?: CardWarning[];
}

export interface TermsListView {
  financialAccountId: number;
  asOf?: string;
  current?: TermsView;
  versions?: TermsView[];
  basis: Basis;
}

export interface CreateTermsRequest {
  effectiveFrom: string;
  creditLimit?: number | null;
  cutRule: CutRule;
  cutDay?: number | null;
  dueRule: DueRule;
  dueDays?: number | null;
  dueDay?: number | null;
  eaRate?: number | null;
  monthlyRate?: number | null;
  defaultRate?: number | null;
  note?: string | null;
  idempotencyKey: string;
}

// ---- opening composition
export interface OpeningCompositionView {
  id?: number;
  financialAccountId: number;
  asOfDate?: string;
  declaredTotal?: number;
  installmentCapital?: number;
  installmentDebtIds?: number[];
  installmentHash?: string;
  revolvingBalance?: number;
  openingAmount?: number;
  /** OK | CARD_OPENING_MISMATCH | NOT_INITIALIZED (o ausente sin composición). */
  status?: string;
  difference?: number;
  note?: string;
  declaredBasis?: Basis;
  installmentCapitalBasis?: Basis;
  currentInstallmentCapital?: number;
  createdAt?: string;
  replayed: boolean;
  warnings?: CardWarning[];
}

export interface SetOpeningCompositionRequest {
  declaredTotal: number;
  note?: string | null;
  idempotencyKey: string;
}

// ---- statements
export interface StatementView {
  id: number;
  financialAccountId: number;
  periodStart: string;
  cutDate: string;
  dueDate?: string;
  previousBalance?: number;
  purchases?: number;
  installments?: number;
  interest?: number;
  fees?: number;
  otherCharges?: number;
  credits?: number;
  payments?: number;
  statementTotal: number;
  paymentTotal?: number;
  minimumPayment?: number;
  minimumKnown: boolean;
  declaredCreditLimit?: number;
  declaredUsed?: number;
  declaredAvailable?: number;
  sourceRef?: string;
  status: 'ACTIVE' | 'CANCELLED' | string;
  replacesStatementId?: number;
  cancelReason?: string;
  basis: Basis;
  createdAt?: string;
  replayed: boolean;
  warnings?: CardWarning[];
}

export interface DeclareStatementRequest {
  periodStart: string;
  cutDate: string;
  dueDate?: string | null;
  previousBalance?: number | null;
  purchases?: number | null;
  installments?: number | null;
  interest?: number | null;
  fees?: number | null;
  otherCharges?: number | null;
  credits?: number | null;
  payments?: number | null;
  statementTotal: number;
  paymentTotal?: number | null;
  minimumPayment?: number | null;
  declaredCreditLimit?: number | null;
  declaredUsed?: number | null;
  declaredAvailable?: number | null;
  sourceRef?: string | null;
  reason?: string | null;
  idempotencyKey: string;
}

// ---- movements
export interface MovementView {
  id: number;
  financialAccountId: number;
  kind: CardMovementKind;
  direction: 'CHARGE' | 'CREDIT';
  recordingMode: RecordingMode;
  amount: number;
  movementDate: string;
  expenseId?: number;
  reversedKind?: CardMovementKind;
  statementId?: number;
  description?: string;
  economicClass?: string;
  status: 'ACTIVE' | 'CANCELLED' | string;
  cancelReason?: string;
  createdAt?: string;
  replayed: boolean;
  warnings?: CardWarning[];
}

export type MovementPage = PagedView<MovementView>;

export interface CreateMovementRequest {
  kind: CardMovementKind;
  recordingMode?: RecordingMode | null;
  amount: number;
  movementDate: string;
  expenseId?: number | null;
  reversedKind?: CardMovementKind | null;
  description?: string | null;
  idempotencyKey: string;
}

export interface MovementFilters {
  from?: string | null;
  to?: string | null;
  kind?: CardMovementKind | null;
  status?: string | null;
  page?: number;
  size?: number;
}

// ---- billing periods
export interface DeclaredSummary {
  statementId: number;
  statementTotal?: number;
  paymentTotal?: number;
  minimumPayment?: number;
  minimumKnown: boolean;
}

export interface BillingPeriodView {
  index: number;
  periodStart: string;
  cut: DateValue;
  due: DateValue;
  status: PeriodStatus;
  overdueKind?: OverdueKind;
  minimumKnown: boolean;
  minimumPayment?: number;
  minimumBasis?: Basis;
  previousUnpaid?: number;
  charges?: number;
  credits?: number;
  paymentsInPeriod?: number;
  totalDue?: number;
  totalDueBasis?: Basis;
  paymentsApplied?: number;
  pending?: number;
  cumulativePending?: number;
  basis: Basis;
  paymentApplication: string;
  declared?: DeclaredSummary;
  flags?: string[];
}

export interface CarryView {
  opening?: number;
  paymentsApplied?: number;
  remaining?: number;
  basis: Basis;
}

export interface BillingPeriodsView {
  financialAccountId: number;
  asOf?: string;
  openingCarry?: CarryView;
  periods: BillingPeriodView[];
  paymentApplication: string;
  cardLiabilityBasis: string;
  completeness: string;
  limitations?: CardWarning[];
  dataWarnings?: CardWarning[];
}

// ---- summary / overview / obligations
export interface LimitView {
  amount?: number;
  basis: Basis;
  termsId?: number;
  effectiveFrom?: string;
}

export interface UsedComponents {
  revolvingLiability?: number;
  installmentCapital?: number;
  installmentDebtIds?: number[];
}

export interface UsedView {
  amount?: number;
  basis: Basis;
  components?: UsedComponents;
}

export interface AvailableView {
  amount?: number;
  basis: Basis;
  overLimit: boolean;
}

export interface DeclaredUsage {
  statementId?: number;
  cutDate?: string;
  limit?: number;
  used?: number;
  available?: number;
  basis: Basis;
}

export interface ObligationView {
  financialAccountId: number;
  cardName?: string;
  inactive: boolean;
  periodIndex: number;
  statementId?: number;
  cut?: DateValue;
  due?: DateValue;
  status: PeriodStatus | string;
  overdueKind?: OverdueKind;
  totalDue?: number;
  totalDueBasis?: Basis;
  minimumPayment?: number;
  minimumKnown: boolean;
  minimumBasis?: Basis;
  pending?: number;
  paymentsApplied?: number;
  paymentApplication: string;
}

export interface CardSummaryView {
  financialAccountId: number;
  name: string;
  status: string;
  inactive: boolean;
  ownerParticipantId?: number;
  asOf?: string;
  limit?: LimitView;
  used?: UsedView;
  available?: AvailableView;
  declared?: DeclaredUsage;
  nextCut?: DateValue;
  nextDue?: DateValue;
  billed?: AmountValue;
  unbilled?: AmountValue;
  totalBalance?: AmountValue;
  periodStatus?: string;
  overdueKind?: OverdueKind;
  nextObligation?: ObligationView;
  paymentApplication: string;
  cardLiabilityBasis: string;
  openingStatus?: string;
  completeness: string;
  limitations?: CardWarning[];
  dataWarnings?: CardWarning[];
}

export interface CardsOverviewView {
  asOf?: string;
  cards: CardSummaryView[];
  totalLiability?: number;
  totalUsed?: number;
  cardLiabilityBasis: string;
  paymentApplication: string;
  dataWarnings?: CardWarning[];
}

export interface ObligationsView {
  from?: string;
  to?: string;
  asOf?: string;
  obligations: ObligationView[];
  dueTotal?: number;
  minimumTotal?: number;
  minimumKnownForAll: boolean;
  basis: Basis;
  paymentApplication: string;
  dataWarnings?: CardWarning[];
}

// ---- comparison / reconciliation
export interface ComponentComparison {
  component: StatementComponent | string;
  declared?: number;
  calculated?: number;
  difference?: number;
  declaredBasis: Basis;
  calculatedBasis: Basis;
}

export interface StatementComparisonView {
  statementId: number;
  financialAccountId: number;
  periodStart?: string;
  cutDate?: string;
  statementStatus?: string;
  components: ComponentComparison[];
  totalDifference?: number;
  movementsHash?: string;
  completeness: string;
  reconcilable: boolean;
  limitations?: CardWarning[];
  dataWarnings?: CardWarning[];
}

export interface CauseView {
  component: StatementComponent | string;
  causeCode: CardReconciliationCause | string;
  explainedAmount?: number;
  note?: string;
}

export interface CardReconciliationView {
  id: number;
  financialAccountId: number;
  statementId: number;
  components?: ComponentComparison[];
  causes?: CauseView[];
  totalDifference?: number;
  explainedAmount?: number;
  unexplained?: number;
  status?: string;
  completeness: string;
  limitations?: CardWarning[];
  note?: string;
  stale: boolean;
  movementsHash?: string;
  createdAt?: string;
  replayed: boolean;
}

export interface CauseRequest {
  component: string;
  causeCode: string;
  explainedAmount?: number | null;
  note?: string | null;
}

export interface RegisterReconciliationRequest {
  causes: CauseRequest[];
  note?: string | null;
  idempotencyKey: string;
}

/** Cierre de tarjeta legado: lista de avisos del servidor (`CLOSING_OVERLAPS_STATEMENT`). */
export type ClosingWarnings = string[] | undefined;
