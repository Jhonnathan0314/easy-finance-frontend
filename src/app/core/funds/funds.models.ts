/** EF-10: modelos tipados desde el contrato real del backend (docs/api/funds-ef10.md y FundViews.java). Importes en COP. Jackson omite los campos null: usa presencia (`?.`). */
import { LiquidityWarning, PagedView } from '../liquidity/liquidity.models';

export type FundKind = 'FUTURE_EXPENSE' | 'RECURRING' | 'CONTINGENCY';
export type FundScope = 'FAMILY' | 'INDIVIDUAL';
export type FundState = 'ACTIVE' | 'CLOSED' | 'ARCHIVED';
export type FundDatePrecision = 'EXACT' | 'MONTH' | 'NONE';
export type FundMovementType = 'OPENING_BALANCE' | 'CONTRIBUTION' | 'WITHDRAWAL' | 'UTILIZATION';
export type FundingMode = 'VIRTUAL' | 'TRANSFERRED';
export type SuggestionStatus = 'NO_TARGET' | 'NO_TARGET_DATE' | 'FUNDED' | 'OVERDUE' | 'OK';
export type FundWarning = LiquidityWarning;

export interface FundTarget {
  amount?: number;
  date?: string;
  datePrecision?: FundDatePrecision | string;
  expectedAmount?: number;
  recurrenceMonths?: number;
}

export interface FundSuggestedContribution {
  status: SuggestionStatus | string;
  shortfall?: number;
  perCycle?: number;
  remainingCycles?: number;
  remainingCyclesMax?: number;
  approximate: boolean;
  rangeMin?: number;
  rangeMax?: number;
  periodType?: string;
  currentCycleLabel?: string;
  currentCycleStart?: string;
  currentCycleEnd?: string;
  cycleStartDay?: number;
  cycleSource?: 'ACCOUNT_CONFIG' | 'OVERRIDE' | string;
  cycleTransition?: boolean;
}

export interface FundReconciliation {
  accountBalance?: number;
  expectedAccountShare?: number;
  difference?: number;
  status?: string;
  note?: string;
}

export interface FundHeld {
  financialAccountId?: number;
  name?: string;
  kind?: string;
  ownerParticipantId?: number;
  accountStatus?: string;
  reconciliation?: FundReconciliation;
}

export interface FundView {
  id: number;
  name: string;
  kind: FundKind;
  scope: FundScope;
  ownerParticipantId?: number;
  state: FundState;
  notes?: string;
  version: number;
  renewalCount: number;
  heldFinancialAccountId?: number;
  target?: FundTarget;
  balance: number;
  declaredOpeningBalance?: number;
  shortfall?: number;
  coverage?: number;
  overFunded: boolean;
  suggestedContribution?: FundSuggestedContribution;
  held?: FundHeld;
  dataWarnings?: FundWarning[];
  balanceAsOf?: string;
  createdAt?: string;
  updatedAt?: string;
  replayed: boolean;
}

export interface FundMovementView {
  id: number;
  fundId: number;
  movementType: FundMovementType;
  amount: number;
  movementDate: string;
  fundingMode: FundingMode;
  transferId?: number;
  expenseId?: number;
  participantId?: number;
  reason?: string;
  status: 'ACTIVE' | 'CANCELLED';
  cancelReason?: string;
  replacesMovementId?: number;
  createdAt?: string;
}

export interface FundMovementResult {
  movement: FundMovementView;
  fund: FundView;
  replayed: boolean;
}

export interface FundTargetHistoryView {
  id: number;
  changeType: string;
  sequenceNumber: number;
  previousTarget?: FundTarget;
  previousState?: string;
  newTarget?: FundTarget;
  balanceAtChange?: number;
  reason?: string;
  changedAt?: string;
  changedBy?: number;
}

export interface FundRenewalResult {
  fund: FundView;
  renewal: FundTargetHistoryView;
  replayed: boolean;
}

export interface FundSummaryLine {
  fundId: number;
  name: string;
  kind: FundKind;
  scope: FundScope;
  ownerParticipantId?: number;
  balance: number;
  target?: FundTarget;
  shortfall?: number;
  suggestedContribution?: FundSuggestedContribution;
}

export interface FundSummaryView {
  asOf: string;
  periodType?: string;
  currentCycleLabel?: string;
  currentCycleStart?: string;
  currentCycleEnd?: string;
  cycleStartDay?: number;
  cycleSource?: 'ACCOUNT_CONFIG' | 'OVERRIDE' | string;
  cycleTransition?: boolean;
  funds: FundSummaryLine[];
  totalPerCycle?: number;
  totalPerCycleMin?: number;
  totalPerCycleMax?: number;
  fundsWithoutSuggestion: number;
}

export interface FundAccountAvailability {
  financialAccountId: number;
  name: string;
  kind: string;
  ownerParticipantId?: number;
  balance: number;
  reservedHeld: number;
  free: number;
  availableToSpend: number;
}

export interface FundAvailabilityView {
  asOf: string;
  scope: 'FAMILY' | 'INDIVIDUAL' | string;
  participantId?: number;
  availability: 'AVAILABLE' | 'NOT_AVAILABLE' | string;
  total?: number;
  reserved: number;
  reservedLabel?: string;
  free?: number;
  availableToSpend?: number;
  familyReserved: number;
  individualReserved: number;
  individualReservedAggregate?: number;
  byAccount: FundAccountAvailability[];
  completeness?: string;
  limitations?: FundWarning[];
  dataWarnings?: FundWarning[];
}

export interface FundExpenseCoverageLine {
  fundId: number;
  fundName: string;
  movementId: number;
  amount: number;
  movementDate: string;
}

export interface FundExpenseCoverageView {
  expenseId: number;
  effectiveAmount: number;
  covered: number;
  uncovered: number;
  hiddenCovered: number;
  funds: FundExpenseCoverageLine[];
  dataWarnings?: FundWarning[];
}

export interface CreateFundRequest {
  name: string;
  kind: FundKind;
  scope: FundScope;
  ownerParticipantId?: number | null;
  heldFinancialAccountId?: number | null;
  targetAmount?: number | null;
  targetDate?: string | null;
  targetDatePrecision?: FundDatePrecision | null;
  expectedAmount?: number | null;
  recurrenceMonths?: number | null;
  notes?: string | null;
  idempotencyKey: string;
}

export interface UpdateFundRequest {
  version: number;
  name?: string | null;
  notes?: string | null;
  targetAmount?: number | null;
  targetDate?: string | null;
  targetDatePrecision?: FundDatePrecision | null;
  expectedAmount?: number | null;
  recurrenceMonths?: number | null;
  clearTarget?: boolean | null;
}

export interface RenewFundRequest {
  targetAmount?: number | null;
  targetDate?: string | null;
  targetDatePrecision?: FundDatePrecision | null;
  expectedAmount?: number | null;
  recurrenceMonths?: number | null;
  reason?: string | null;
  idempotencyKey: string;
}

export interface RegisterFundMovementRequest {
  movementType: FundMovementType;
  amount: number;
  movementDate: string;
  fundingMode: FundingMode;
  transferId?: number | null;
  expenseId?: number | null;
  participantId?: number | null;
  reason?: string | null;
  idempotencyKey: string;
}

export interface FundEligibleTransfer {
  transferId: number;
  date: string;
  amount: number;
  referenced: number;
  remaining: number;
  fromFinancialAccountId?: number;
  fromFinancialAccountName?: string;
  description?: string;
}

export interface FundEligibleTransfersView {
  fundId: number;
  heldFinancialAccountId?: number;
  replacingMovementId?: number;
  transfers: FundEligibleTransfer[];
}

export interface FundStateChangeRequest {
  reason: string | null;
  confirmReleaseBalance?: boolean;
}

export interface FundListFilters {
  kind?: FundKind | null;
  scope?: FundScope | null;
  state?: FundState | null;
  periodType?: string | null;
  cycleStartDay?: number | null;
}

export type FundMovementsPage = PagedView<FundMovementView>;
