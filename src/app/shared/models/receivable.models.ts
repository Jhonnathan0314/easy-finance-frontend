/** EF-06: cuentas por cobrar a terceros. Contrato: CONTRATO_FRONTEND_EF06.md. Los importes son COP con 2 decimales máx. */

export type RecDatePrecision = 'EXACT' | 'MONTH' | 'YEAR' | 'UNKNOWN';
export type ReceivableState = 'ACTIVE' | 'PAID' | 'CANCELLED';
export type CounterpartyStatus = 'ACTIVE' | 'INACTIVE';
export type CounterpartyRelationship = 'FAMILY' | 'FRIEND' | 'OTHER';
export type PriorRecoveryEvidence = 'NONE' | 'INFERRED' | 'DOCUMENTED';
export type RecMovementType = 'OPENING_BALANCE' | 'DISBURSEMENT' | 'COLLECTION';
export type RecMovementStatus = 'ACTIVE' | 'CANCELLED';
export type RecCashEffect = 'NONE' | 'CASH_OUTFLOW' | 'CASH_INFLOW';
export type CashNoneReason = 'ALREADY_RECORDED_ELSEWHERE' | 'NON_CASH' | 'HISTORICAL_PRE_REGISTRATION';
export type CashReferenceKind = 'EF_EXPENSE' | 'EF_INCOME' | 'EXTERNAL_DOCUMENT';
export type TermsScope = 'ORIGINAL' | 'AMENDMENT';
export type ScheduleKind = 'UNSPECIFIED' | 'FIXED_INSTALLMENTS' | 'FIXED_AMOUNT';
export type Periodicity = 'MONTHLY' | 'UNKNOWN';
export type InterestPolicy = 'UNKNOWN' | 'NONE' | 'FORGIVEN_FUTURE' | 'STATED_RATE';
export type TermsStatus = 'ACTIVE' | 'VOIDED';

export interface PartialDateView {
  date: string | null;
  precision: RecDatePrecision;
}

export interface CounterpartyView {
  id: number;
  name: string;
  relationship: CounterpartyRelationship | null;
  notes: string | null;
  status: CounterpartyStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CounterpartyResult {
  counterparty: CounterpartyView;
  replayed: boolean;
}

export interface CreateCounterpartyRequest {
  idempotencyKey: string;
  name: string;
  relationship?: CounterpartyRelationship | null;
  notes?: string | null;
}

export interface UpdateCounterpartyRequest {
  name?: string;
  relationship?: CounterpartyRelationship;
  notes?: string;
}

export interface PriorRecoveryView {
  amount: number;
  evidence: PriorRecoveryEvidence;
  informational: boolean;
  label: string;
}

export interface AmountsView {
  reportedOriginalPrincipal: number | null;
  openingPrincipal: number;
  disbursedPrincipalRegistered: number;
  recoveredPrincipalRegistered: number;
  interestCollectedRegistered: number;
  outstandingPrincipal: number;
  priorRecoveryInferred: PriorRecoveryView | null;
}

export interface TermsView {
  id: number;
  receivableId: number;
  versionNumber: number;
  logicalPosition: number;
  scope: TermsScope;
  scheduleKind: ScheduleKind;
  agreedInstallmentCount: number | null;
  installmentAmount: number | null;
  periodicity: Periodicity | null;
  interestPolicy: InterestPolicy;
  statedPeriodicRate: number | null;
  effective: PartialDateView | null;
  reason: string;
  notes: string | null;
  status: TermsStatus;
  voidedAt: string | null;
  voidReason: string | null;
  replacesVersionId: number | null;
  createdAt: string;
}

export interface ReceivableView {
  id: number;
  counterpartyId: number;
  counterpartyName: string;
  ownerParticipantId: number;
  name: string;
  description: string | null;
  notes: string | null;
  state: ReceivableState;
  amounts: AmountsView;
  originated: PartialDateView | null;
  ledgerRevision: number;
  cancelledAt: string | null;
  cancelReason: string | null;
  originalTerms: TermsView | null;
  currentTerms: TermsView | null;
  createdAt: string;
  updatedAt: string;
  generatedAt: string;
}

export interface ReceivableResult {
  receivable: ReceivableView;
  replayed: boolean;
}

export interface RecMovementView {
  id: number;
  receivableId: number;
  type: RecMovementType;
  capitalAmount: number;
  interestAmount: number | null;
  date: PartialDateView | null;
  cashEffect: RecCashEffect | null;
  cashNoneReason: CashNoneReason | null;
  paymentMethodId: number | null;
  participantId: number | null;
  status: RecMovementStatus;
  cancelKind: 'CANCELLED' | 'REPLACED' | string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  replacesMovementId: number | null;
  notes: string | null;
  cashIncludedInGeneralCashflow: boolean;
  createdAt: string;
  cashReferenceKind: CashReferenceKind | null;
  cashReferenceId: number | null;
  cashReferenceText: string | null;
}

export interface MovementResult {
  movement: RecMovementView;
  replaced: RecMovementView | null;
  receivable: ReceivableView;
  warnings: string[];
  replayed: boolean;
}

export interface PreviewResult {
  valid: boolean;
  resultingOutstandingPrincipal: number;
  resultingState: ReceivableState;
  warnings: string[];
  cashEffectNotice: string | null;
  previewHash: string;
  ledgerRevision: number;
  generatedAt: string;
}

export interface TermsResult {
  terms: TermsView;
  voided: TermsView | null;
  replayed: boolean;
}

export interface MovementBody {
  type: RecMovementType;
  capitalAmount: number;
  interestAmount?: number | null;
  date?: string | null;
  datePrecision: RecDatePrecision;
  cashEffect?: RecCashEffect | null;
  cashNoneReason?: CashNoneReason | null;
  paymentMethodId?: number | null;
  participantId?: number | null;
  notes?: string | null;
  cashReferenceKind?: CashReferenceKind | null;
  cashReferenceId?: number | null;
  cashReferenceText?: string | null;
}

export interface TermsBody {
  scope: TermsScope;
  scheduleKind: ScheduleKind;
  agreedInstallmentCount?: number | null;
  installmentAmount?: number | null;
  periodicity?: Periodicity | null;
  interestPolicy: InterestPolicy;
  statedPeriodicRate?: number | null;
  effectiveDate?: string | null;
  effectivePrecision: RecDatePrecision;
  reason: string;
  notes?: string | null;
  replacesVersionId?: number | null;
}

export interface CreateReceivableRequest {
  idempotencyKey: string;
  counterpartyId: number;
  ownerParticipantId: number;
  name: string;
  description?: string | null;
  notes?: string | null;
  reportedOriginalPrincipal?: number | null;
  priorRecoveryEvidence?: PriorRecoveryEvidence | null;
  originatedDate?: string | null;
  originatedPrecision: RecDatePrecision;
  origin: MovementBody;
  initialTerms?: TermsBody | null;
}

export interface UpdateReceivableRequest {
  name?: string;
  description?: string;
  notes?: string;
  reportedOriginalPrincipal?: number;
  clearReportedOriginalPrincipal?: boolean;
  priorRecoveryEvidence?: PriorRecoveryEvidence;
}

export interface ReceivableListFilters {
  state?: ReceivableState | null;
  counterpartyId?: number | null;
  sort?: 'name' | 'outstanding' | null;
  descending?: boolean | null;
  page?: number | null;
  size?: number | null;
}

export interface RecPage<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface CountsByState {
  active: number;
  paid: number;
  cancelled: number;
}

export interface CurrentTotals {
  openingPrincipal: number;
  disbursedPrincipalRegistered: number;
  recoveredPrincipalRegistered: number;
  interestCollectedRegistered: number;
  outstandingPrincipal: number;
  receivablesCount: CountsByState;
}

export interface CounterpartyTotals {
  counterpartyId: number;
  name: string;
  openingPrincipal: number;
  disbursedPrincipalRegistered: number;
  recoveredPrincipalRegistered: number;
  interestCollectedRegistered: number;
  outstandingPrincipal: number;
}

export interface MovementAmounts {
  disbursementsRegistered: number;
  principalRecoveredRegistered: number;
  interestCollectedRegistered: number;
}

export interface CashEffectAmounts extends MovementAmounts {
  cashEffect: RecCashEffect;
}

export interface PeriodRow {
  period: string;
  approximate: boolean;
  amounts: MovementAmounts;
  byCashEffect: CashEffectAmounts[];
}

export interface AmountBucket {
  movementsCount: number;
  amounts: MovementAmounts;
}

export interface ReceivablesSummary {
  current: {
    generatedAt: string;
    label: string;
    notLiquidity: boolean;
    totals: CurrentTotals;
    byCounterparty: CounterpartyTotals[];
  };
  periodMovements: {
    from: string;
    to: string;
    includedInGeneralCashflow: boolean;
    confirmedTotals: MovementAmounts;
    months: PeriodRow[];
    yearOnlyWithinRange: AmountBucket;
    partialOverlapWithRange: AmountBucket;
    undated: AmountBucket;
  };
}
