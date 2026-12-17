/** EF-12: modelos de activos, valoraciones, participación, capitalizaciones, ventas y patrimonio (contrato docs/api/assets-ef12.md del backend). */

export type AssetKind = 'REAL_ESTATE' | 'LAND' | 'VEHICLE' | 'MOVABLE' | 'BUSINESS_INTEREST' | 'OTHER';
export type AssetScope = 'FAMILY' | 'INDIVIDUAL';
export type AssetState = 'ACTIVE' | 'DISPOSED' | 'ARCHIVED';
export type AssetRecognition = 'RECOGNIZED' | 'NOT_RECOGNIZED' | 'DISPOSED';
export type AcquisitionDatePrecision = 'EXACT' | 'MONTH' | 'UNKNOWN';
export type ValuationMethod = 'PURCHASE_COST' | 'APPRAISAL' | 'COMMERCIAL_ESTIMATE' | 'CADASTRAL' | 'MARKET_REFERENCE' | 'USER_DECLARED';
export type CapitalizationTreatment = 'ACQUISITION' | 'IMPROVEMENT' | 'MAINTENANCE';
export type RecordStatus = 'ACTIVE' | 'CANCELLED' | 'REPLACED' | string;

export interface AssetWarning {
  code: string;
  message?: string | null;
}

export interface AssetAcquisitionCost {
  amount: number | null;
  basis: 'DECLARED' | 'CAPITALIZED' | string;
}

/** Último valor comercial declarado. Nunca incluye mejoras posteriores (§12-J). */
export interface AssetCommercialValue {
  amount: number;
  valuationId: number;
  valuationDate: string;
  method: ValuationMethod | string;
  basis: 'DECLARED' | string;
  ageMonths: number | null;
  stale: boolean;
}

export interface AssetLinkedDebt {
  debtId: number;
  name: string;
  remainingAmount: number;
}

export interface AssetView {
  id: number;
  accountId: number;
  name: string;
  kind: AssetKind;
  scope: AssetScope;
  ownerParticipantId?: number | null;
  acquisitionDate?: string | null;
  acquisitionDatePrecision?: AcquisitionDatePrecision | null;
  declaredAcquisitionCost?: number | null;
  state: AssetState;
  notes?: string | null;
  version: number;
  ownershipPercent: number | null;
  acquisitionCost?: AssetAcquisitionCost | null;
  capitalizedImprovements: number | null;
  costBasis: number | null;
  commercialValue: AssetCommercialValue | null;
  attributableValue: number | null;
  improvementsSinceValuation: number | null;
  investmentNotYetValued: number | null;
  linkedDebt: AssetLinkedDebt | null;
  equity: number | null;
  recognition: AssetRecognition;
  warnings?: AssetWarning[] | null;
}

export interface AssetFilters {
  kind?: AssetKind | null;
  state?: AssetState | null;
  scope?: AssetScope | null;
}

export interface CreateAssetRequest {
  name: string;
  kind: AssetKind;
  scope: AssetScope;
  ownerParticipantId?: number | null;
  acquisitionDate?: string | null;
  acquisitionDatePrecision?: AcquisitionDatePrecision | null;
  declaredAcquisitionCost?: number | null;
  ownershipPercent?: number | null;
  ownershipEffectiveFrom?: string | null;
  notes?: string | null;
  idempotencyKey: string;
}

export interface UpdateAssetRequest {
  name?: string | null;
  notes?: string | null;
  acquisitionDate?: string | null;
  acquisitionDatePrecision?: AcquisitionDatePrecision | null;
  declaredAcquisitionCost?: number | null;
  version: number;
}

export interface AssetResult {
  asset: AssetView;
  replayed?: boolean;
}

/* ---- Valoraciones ---- */
export interface ValuationView {
  id: number;
  assetId: number;
  valuationDate: string;
  amount: number;
  method: ValuationMethod | string;
  sourceNote?: string | null;
  status: RecordStatus;
  cancelReason?: string | null;
}

export interface ValuationRequest {
  valuationDate: string;
  amount: number;
  method: ValuationMethod;
  sourceNote?: string | null;
  idempotencyKey: string;
}

export interface ValuationReplaceRequest extends ValuationRequest {
  reason: string;
}

export interface ValuationResult {
  valuation: ValuationView;
  asset: AssetView;
  replayed?: boolean;
}

/* ---- Participación ---- */
export type OwnershipOrigin = 'INITIAL' | 'ADJUSTMENT' | 'DISPOSAL' | string;

export interface OwnershipVersionView {
  id: number;
  assetId: number;
  effectiveFrom: string;
  percent: number;
  origin: OwnershipOrigin;
  reason?: string | null;
  status: RecordStatus;
  cancelReason?: string | null;
}

export interface OwnershipRequest {
  effectiveFrom: string;
  percent: number;
  reason?: string | null;
  idempotencyKey: string;
}

export interface OwnershipReplaceRequest extends OwnershipRequest {
  reason?: string | null;
}

export interface OwnershipResult {
  ownership?: OwnershipVersionView;
  ownershipVersion?: OwnershipVersionView;
  asset: AssetView;
  replayed?: boolean;
}

/* ---- Vínculo con deuda ---- */
export interface DebtLinkView {
  id: number;
  assetId: number;
  debtId: number;
  allocationPercent: number;
  debtName?: string | null;
  remainingAmount?: number | null;
  status: RecordStatus;
  cancelReason?: string | null;
}

export interface DebtLinkRequest {
  debtId: number;
  allocationPercent?: number | null;
  reason?: string | null;
  idempotencyKey: string;
}

export interface DebtAllocationOption {
  debtId: number;
  name: string;
  state: string;
  financedCapital: number;
  remainingCapital: number;
  allocatedPercent: number;
  availablePercent: number;
  availableCapital: number;
}

export interface DebtLinkResult {
  debtLink?: DebtLinkView;
  link?: DebtLinkView;
  asset: AssetView;
  replayed?: boolean;
}

export interface FinancingExpense {
  id: number;
  description: string;
  technical: boolean;
  reconciled: boolean;
  excessAmount: number;
}

export interface FinancingPayment {
  paymentId: number;
  paymentDate: string;
  status: string;
  originalAmount: number;
  amount: number;
  capitalAmount: number;
  interestAmount: number;
  excessAmount: number;
  expenses: FinancingExpense[];
  visibleExpenseId?: number | null;
}

export interface LinkedDebtFinance {
  debtId: number;
  name: string;
  state: string;
  financedCapital: number;
  capitalAmortized: number;
  interestPaid: number;
  totalPaid: number;
  capitalPending: number;
  payments: FinancingPayment[];
}

export interface FinancingSummary {
  capitalFinanced: number;
  capitalAmortized: number;
  interestPaid: number;
  totalPaid: number;
  capitalPending: number;
  excessPaid: number;
  attributableValue?: number | null;
  netWorth?: number | null;
}

export interface AssetFinancingView {
  assetId: number;
  summary: FinancingSummary;
  debts: LinkedDebtFinance[];
  historicalDataComplete: boolean;
  historicalLimitations?: string[];
}

/* ---- Capitalizaciones ---- */
export interface CapitalizationView {
  id: number;
  assetId: number;
  treatment: CapitalizationTreatment;
  expenseId: number;
  expenseDescription?: string | null;
  amount: number;
  capitalizationDate?: string | null;
  reason?: string | null;
  status: RecordStatus;
  cancelReason?: string | null;
}

export interface CapitalizationRequest {
  treatment: CapitalizationTreatment;
  expenseId: number;
  amount: number;
  reason?: string | null;
  idempotencyKey: string;
}

export interface CapitalizationReplaceRequest extends CapitalizationRequest {
  reason: string;
}

export interface CapitalizationResult {
  capitalization: CapitalizationView;
  asset: AssetView;
  replayed?: boolean;
}

/** Gasto elegible para capitalizar. Forma asumida (el contrato solo indica `unclassifiedAmount`). */
export interface CapitalizationCandidate {
  expenseId: number;
  description?: string | null;
  expenseDate?: string | null;
  categoryId?: number | null;
  effectiveAmount?: number | null;
  unclassifiedAmount: number;
}

export interface CapitalizationCandidateFilters {
  from?: string | null;
  to?: string | null;
  minAmount?: number | null;
  categoryId?: number | null;
  page?: number | null;
}

/* ---- Ventas (disposals) ---- */
export interface DisposalIncomeRef {
  incomeId: number;
  amount: number;
}

export interface DisposalView {
  id: number;
  assetId: number;
  disposalDate: string;
  percentBefore: number;
  disposedPercent: number;
  valuationId?: number | null;
  valuationAmount: number;
  carryingValue: number;
  proceedsAmount: number;
  recoveryOfValue: number;
  gainLoss: number;
  incomes: DisposalIncomeRef[];
  status: RecordStatus;
  notes?: string | null;
  cancelReason?: string | null;
}

export interface DisposalRequest {
  disposalDate: string;
  disposedPercent: number;
  incomes: DisposalIncomeRef[];
  notes?: string | null;
  idempotencyKey: string;
}

export interface DisposalResult {
  disposal: DisposalView;
  asset: AssetView;
  replayed?: boolean;
}

/* ---- Patrimonio ---- */
export interface NetWorthWarning {
  code: string;
  message?: string | null;
  details?: Record<string, unknown> | null;
}

export interface NetWorthDebts {
  linked: number;
  unlinked: number;
  total: number;
}

export interface NetWorthComponents {
  liquidity: number | null;
  receivablesPrincipal: number;
  nonFinancialAssets: number;
  debtsPrincipal: NetWorthDebts;
  cardLiabilities: number;
  otherLiabilities?: number;
  otherLiabilitiesBasis?: string;
}

export interface NetWorthAssetLine {
  assetId: number;
  name: string;
  kind: AssetKind | string;
  recognition: AssetRecognition;
  commercialValue: number | null;
  attributableValue: number | null;
  ownershipPercent: number | null;
  improvementsSinceValuation: number | null;
  investmentNotYetValued: number | null;
  costBasis: number | null;
  linkedDebtRemaining: number | null;
  equity: number | null;
  valuationDate: string | null;
  stale: boolean;
}

export interface NetWorthByOwner {
  participantId: number | null;
  value: number;
}

export interface NetWorthReconciliation {
  financialNetPosition: number | null;
  nonFinancialAssets: number;
  totalNetWorth: number | null;
  formula?: string | null;
}

export interface NetWorthView {
  accountId: number;
  asOf: string;
  scope: string;
  components: NetWorthComponents;
  financialNetPosition: number | null;
  totalNetWorth: number | null;
  netWorthExcludingLiquidity: number;
  fundsReservedWithinLiquidity: number | null;
  assets: NetWorthAssetLine[];
  byOwner: NetWorthByOwner[];
  reconciliationToFinancialPosition?: NetWorthReconciliation | null;
  completeness: 'COMPLETE' | 'PARTIAL' | string;
  limitations: NetWorthWarning[];
  structuralWarnings: NetWorthWarning[];
  dataWarnings: NetWorthWarning[];
}

export interface NetWorthChangesView {
  from: string;
  to: string;
  financialByFlows: {
    operatingIncome?: number;
    financialIncome?: number;
    economicConsumption?: number;
    capitalizedInvestment?: number;
    nonMonetary?: number;
    disposalProceedsReceived?: number;
    [key: string]: number | undefined;
  };
  assetsByValuation: {
    recognition?: number;
    revaluation?: number;
    ownershipAdjustment?: number;
    disposal?: number;
    [key: string]: number | undefined;
  };
  totalByFlows?: number | null;
  bySnapshots: { start: number; end: number; delta: number } | null;
  difference: number | null;
  explanations: Array<{ code: string; amount?: number | null; message?: string | null }>;
  completeness: 'COMPLETE' | 'PARTIAL' | string;
  limitations: NetWorthWarning[];
}
