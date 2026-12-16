/** EF-08: modelos tipados desde el contrato real del backend (docs/api/liquidity-ef08.md y LiquidityViews.java). Importes en COP. */

export type FinancialAccountKind = 'CASH' | 'BANK_ACCOUNT' | 'DIGITAL_WALLET' | 'CREDIT_CARD';
export type FinancialAccountClass = 'LIQUID' | 'LIABILITY';
export type FinancialAccountStatus = 'ACTIVE' | 'INACTIVE';
export type LiquidityViewMode = 'FAMILY' | 'INDIVIDUAL';
export type BalanceStatus = 'OK' | 'NOT_INITIALIZED' | 'NOT_YET_OPEN';
/** EF-09: COMPLETE | PARTIAL (con `limitations[]`). `PARTIAL_EF09_PENDING` solo puede venir de conciliaciones registradas antes de EF-09. */
export type Completeness = 'COMPLETE' | 'PARTIAL' | 'PARTIAL_EF09_PENDING' | string;
export type TransferKind = 'ASSET_TRANSFER' | 'LIABILITY_PAYMENT';
export type TransferSubtype = 'CASH_WITHDRAWAL' | string | null;
export type ReconciliationStatus = 'MATCHED' | 'DIFFERENCE_OPEN' | 'DIFFERENCE_EXPLAINED' | 'CANCELLED';
export type ReconciliationCause = 'UNREGISTERED_MOVEMENT' | 'TIMING' | 'BANK_FEE' | 'PENDING_EF09' | 'DATA_ERROR' | 'OTHER';
export type LinkChange = 'CREATED' | 'CHANGED' | 'REMOVED' | 'UNCHANGED';

/** Aviso estructural, de datos o limitación de cobertura (`details` según el código): SIEMPRE listas separadas. */
export interface LiquidityWarning {
  code: string;
  message?: string | null;
  details?: Record<string, unknown> | null;
}

export interface FinancialAccountView {
  id: number;
  accountId: number;
  name: string;
  kind: FinancialAccountKind;
  accountClass: FinancialAccountClass;
  ownerParticipantId: number | null;
  status: FinancialAccountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFinancialAccountRequest {
  name: string;
  kind: FinancialAccountKind;
  ownerParticipantId?: number | null;
}

/** `clearOwner: true` convierte la cuenta en compartida del hogar; los campos nulos no se tocan. */
export interface UpdateFinancialAccountRequest {
  name?: string | null;
  ownerParticipantId?: number | null;
  clearOwner?: boolean | null;
  status?: FinancialAccountStatus | null;
}

export interface OpeningBalanceRequest {
  balanceDate: string;
  amount: number;
  note?: string | null;
  idempotencyKey: string;
}

export interface OpeningBalanceView {
  id: number;
  financialAccountId: number;
  balanceDate: string;
  amount: number;
  note: string | null;
  status: string;
  createdAt: string;
  replayed: boolean;
  replacedPrevious: boolean;
}

export interface UnassignedView {
  count: number;
  amount: number;
  inflows?: number | null;
  outflows?: number | null;
}

export interface BalanceView {
  financialAccountId: number;
  name: string;
  kind: FinancialAccountKind;
  accountClass: FinancialAccountClass;
  asOf: string;
  balanceDate: string | null;
  openingAmount: number | null;
  inflows: number | null;
  outflows: number | null;
  transfersIn: number | null;
  transfersOut: number | null;
  charges: number | null;
  payments: number | null;
  computedBalance: number | null;
  status: BalanceStatus | string;
  completeness: Completeness;
  structuralWarnings: LiquidityWarning[];
  dataWarnings: LiquidityWarning[];
  unassigned: UnassignedView | null;
  /** EF-09: motivos concretos de `completeness = PARTIAL`. */
  limitations: LiquidityWarning[];
  /** EF-09: préstamos recibidos (entrada), dinero prestado (salida) y cobros del período de la cuenta. */
  loanProceeds: number | null;
  moneyLent: number | null;
  collections: number | null;
  /** EF-11: base del pasivo de tarjeta (`ALL_CARD_CHARGES`: todos los cargos no cancelados, sin importar su estado de pago). */
  cardLiabilityBasis?: string;
}

export interface LedgerEntry {
  date: string;
  sourceType: string;
  sourceId: number | null;
  description: string | null;
  signedAmount: number;
  runningBalance: number | null;
  paymentMethodId: number | null;
}

export interface LedgerPage {
  financialAccountId: number;
  balanceDate: string | null;
  openingAmount: number | null;
  content: LedgerEntry[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface PagedView<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface LinkView {
  id: number;
  financialAccountId: number | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
  backdated: boolean;
  createdAt: string;
}

export interface PaymentMethodLinkView {
  paymentMethodId: number;
  change: LinkChange;
  current: LinkView | null;
  previous: LinkView | null;
}

/** `financialAccountId: null` desvincula. Sin `effectiveFrom` rige desde hoy (la UI nunca lo envía: no reinterpreta el pasado). */
export interface PaymentMethodLinkRequest {
  financialAccountId: number | null;
  effectiveFrom?: string | null;
}

export interface AccountLine {
  financialAccountId: number | null;
  name: string;
  kind: FinancialAccountKind;
  ownerParticipantId: number | null;
  status: BalanceStatus | string;
  balanceDate: string | null;
  balance: number | null;
}

export interface OwnerTotal {
  ownerParticipantId: number;
  total: number;
}

export interface PeriodInfo {
  periodType: string;
  start: string;
  end: string;
  clamped: boolean;
}

export interface LiquidityView {
  asOf: string;
  period: PeriodInfo | null;
  view: LiquidityViewMode;
  participantId: number | null;
  liquid: AccountLine[];
  liquidTotal: number;
  byOwner: OwnerTotal[];
  household: AccountLine[];
  householdTotal: number;
  cardLiabilities: AccountLine[];
  liabilityTotal: number;
  /** Liquidez menos deuda de tarjetas. (`financialNetPosition` del backend está deprecado y no se usa.) */
  liquidNetPosition: number;
  /** EF-11: base del pasivo de tarjeta (`ALL_CARD_CHARGES`). */
  cardLiabilityBasis?: string;
  unassigned: UnassignedView;
  unassignedCardCharges: UnassignedView | null;
  completeness: Completeness;
  structuralWarnings: LiquidityWarning[];
  dataWarnings: LiquidityWarning[];
  limitations: LiquidityWarning[];
}

export interface LiquidityQuery {
  asOf?: string | null;
  view?: LiquidityViewMode | null;
  participantId?: number | null;
  periodType?: string | null;
  year?: number | null;
  month?: number | null;
  cycleStartDay?: number | null;
}

export interface UnassignedMovement {
  date: string;
  domain: string;
  sourceType: string;
  sourceId: number | null;
  description: string | null;
  signedAmount: number;
  paymentMethodId: number | null;
}

export interface UnlinkedMethod {
  paymentMethodId: number;
  name: string;
  type: string;
}

export interface PossibleWithdrawal {
  expenseId: number;
  date: string;
  amount: number;
  description: string | null;
  paymentMethodId: number | null;
}

export interface DataQualityView {
  asOf: string;
  cutoffDate: string | null;
  completeness: Completeness;
  structuralWarnings: LiquidityWarning[];
  limitations: LiquidityWarning[];
  unassigned: UnassignedView;
  unassignedMovements: UnassignedMovement[];
  unlinkedPaymentMethods: UnlinkedMethod[];
  incomesWithoutDestination: { count: number; amount: number };
  possibleWithdrawalsRegisteredAsExpense: PossibleWithdrawal[];
}

export interface CreateTransferRequest {
  fromFinancialAccountId: number;
  toFinancialAccountId: number;
  amount: number;
  transferDate: string;
  description?: string | null;
  idempotencyKey: string;
}

export interface TransferView {
  id: number;
  fromFinancialAccountId: number;
  toFinancialAccountId: number;
  amount: number;
  transferDate: string;
  transferKind: TransferKind;
  transferSubtype: TransferSubtype;
  description: string | null;
  status: string;
  cancelReason: string | null;
  createdAt: string;
  replayed: boolean;
}

export interface TransferListFilters {
  from?: string | null;
  to?: string | null;
  financialAccountId?: number | null;
  kind?: TransferKind | null;
  status?: string | null;
  page?: number | null;
  size?: number | null;
}

export interface ReconciliationPreviewRequest {
  asOfDate: string;
  declaredBalance: number;
}

export interface ReconciliationPreviewView {
  financialAccountId: number;
  asOfDate: string;
  declaredBalance: number;
  computedBalance: number;
  difference: number;
  unassignedCount: number;
  unassignedAmount: number;
  differenceAfterUnassigned: number;
  status: ReconciliationStatus | string;
  completeness: Completeness;
  structuralWarnings: LiquidityWarning[];
  dataWarnings: LiquidityWarning[];
  limitations: LiquidityWarning[];
  movementsHash: string;
  planHash: string;
}

export interface CreateReconciliationRequest {
  asOfDate: string;
  declaredBalance: number;
  idempotencyKey: string;
  planHash: string;
}

export interface ReconciliationView {
  id: number;
  financialAccountId: number;
  asOfDate: string;
  declaredBalance: number;
  computedBalance: number;
  difference: number;
  unassignedCount: number;
  unassignedAmount: number;
  differenceAfterUnassigned: number;
  status: ReconciliationStatus | string;
  causeCode: ReconciliationCause | string | null;
  note: string | null;
  completeness: Completeness;
  structuralWarnings: LiquidityWarning[];
  dataWarnings: LiquidityWarning[];
  limitations: LiquidityWarning[];
  stale: boolean;
  createdAt: string;
  replayed: boolean;
}
