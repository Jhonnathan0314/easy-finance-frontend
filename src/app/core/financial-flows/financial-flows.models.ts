/** EF-09: modelos tipados desde el contrato real del backend (docs/api/financial-flows-ef09.md y FlowViews.java). Importes en COP. */

import { LiquidityWarning } from '../liquidity/liquidity.models';

export type FlowsCompleteness = 'COMPLETE' | 'PARTIAL';
export type FlowsGroupBy = 'TOTAL' | 'PERIOD';

export interface FinancialCost {
  paid: number;
  withheld: number;
}

/** total = nonFinancial + financialCost.paid + financialCost.withheld; monetaryTotal = total - withheld. */
export interface FlowConsumption {
  /** EF-12 (aditivo, forma asumida): inversión capitalizada en activos; el consumo ya la excluye. */
  capitalizedInvestment?: number | null;
  nonFinancial: number;
  financialCost: FinancialCost;
  total: number;
  monetaryTotal: number;
}

export interface FlowIncome {
  /** EF-12 (aditivo, forma asumida): recibido por venta de activos; ya no es ingreso operativo. */
  assetDisposalProceeds?: number | null;
  operating: number;
  financial: number;
  total: number;
}

export interface FlowOperating {
  inflows: number;
  outflows: number;
}

export interface FlowFinancing {
  loanProceeds: number;
  principalRepaid: number;
  interestPaid: number;
}

export interface FlowLending {
  disbursed: number;
  recovered: number;
}

export interface FlowCash {
  operating: FlowOperating;
  financing: FlowFinancing;
  lending: FlowLending;
  financialIncome: number;
  transfersNet: number;
  netLiquidityChange: number;
  cardLiabilityChange: number;
}

/** Sin movimiento de dinero: el interés retenido es informativo (el ingreso registrado ya viene neto). */
export interface FlowNonMonetary {
  withheldInterestCost: number;
  withheldPrincipal: number;
}

export interface FlowByFlows {
  incomes: number;
  monetaryConsumption: number;
  withheldPrincipal: number;
  total: number;
}

export interface FlowBySnapshots {
  start: number;
  end: number;
  delta: number;
}

export interface FlowExplanation {
  code: string;
  amount: number | null;
  message?: string | null;
}

export interface FinancialNetWorthChange {
  byFlows: FlowByFlows;
  bySnapshots: FlowBySnapshots | null;
  difference: number | null;
  explanations: FlowExplanation[];
  unexplained: number | null;
}

export interface FlowPeriodInfo {
  label: string | null;
  start: string;
  end: string;
}

export interface PeriodFlows {
  /** EF-12 (aditivos, forma asumida a nivel de período; también se acepta dentro de consumption/income). */
  capitalizedInvestment?: number | null;
  assetDisposalProceeds?: number | null;
  period: FlowPeriodInfo | null;
  consumption: FlowConsumption;
  income: FlowIncome;
  economicResult: number;
  cash: FlowCash | null;
  nonMonetary: FlowNonMonetary;
  financialNetWorthChange: FinancialNetWorthChange;
}

export interface BridgeLine {
  code: string;
  label: string;
  amount: number;
}

export interface FlowsCoverage {
  consumption: string | null;
  cash: string | null;
  cashFrom: string | null;
  netWorthBySnapshots: string | null;
  debtsAndReceivablesBalance: string | null;
}

export interface FinancialFlowsView {
  accountId: number;
  from: string;
  to: string;
  groupBy: FlowsGroupBy | string;
  periodType: string | null;
  scope: 'FINANCIAL' | string;
  /** Patrimonio total (EF-12) cuando es calculable; si no, null. */
  totalNetWorth: number | null;
  periods: PeriodFlows[];
  total: PeriodFlows;
  coverage: FlowsCoverage | null;
  legacyBridge: BridgeLine[];
  completeness: FlowsCompleteness | string;
  limitations: LiquidityWarning[];
  structuralWarnings: LiquidityWarning[];
  dataWarnings: LiquidityWarning[];
}

export interface FlowsQuery {
  from: string;
  to: string;
  groupBy?: FlowsGroupBy | null;
  periodType?: string | null;
  cycleStartDay?: number | null;
  participantId?: number | null;
}

export interface PositionComponents {
  liquidity: number | null;
  receivablesPrincipal: number | null;
  debtsPrincipal: number | null;
  cardLiabilities: number | null;
  /** Activos no financieros (EF-12) cuando existen; null = pendiente de registrar activos. */
  otherAssets: number | null;
  otherLiabilities: number | null;
  otherLiabilitiesBasis?: string | null;
}

export interface PositionCoverage {
  liquidity: string | null;
  liquidityFrom: string | null;
  debts: string | null;
  receivables: string | null;
}

/** Puente: liquidez neta + por cobrar − deudas = patrimonio financiero. */
export interface ReconciliationToLiquidity {
  liquidity: number | null;
  cardLiabilities: number | null;
  liquidNetPosition: number | null;
  receivablesPrincipal: number | null;
  debtsPrincipal: number | null;
  financialNetPosition: number | null;
  formula?: string | null;
}

export interface FinancialPositionView {
  accountId: number;
  asOf: string;
  scope: 'FINANCIAL' | string;
  components: PositionComponents;
  financialNetPosition: number | null;
  reconciliationToLiquidity?: ReconciliationToLiquidity | null;
  totalNetWorth: number | null;
  coverage: PositionCoverage | null;
  completeness: FlowsCompleteness | string;
  limitations: LiquidityWarning[];
  structuralWarnings: LiquidityWarning[];
  dataWarnings: LiquidityWarning[];
  /** EF-11: base del pasivo de tarjeta (`ALL_CARD_CHARGES`). */
  cardLiabilityBasis?: string;
}

export interface FinancialEventView {
  eventId: string;
  date: string;
  sourceType: string;
  sourceId: number | null;
  component: string | null;
  economicClass: string;
  cashSection: string | null;
  monetary: boolean;
  amount: number;
  consumptionAmount: number;
  financingCostAmount: number;
  liquidityDelta: number;
  cardLiabilityDelta: number;
  debtDelta: number;
  receivableDelta: number;
  financialNetWorthDelta: number;
  financialAccountId: number | null;
  paymentMethodId: number | null;
  participantId: number | null;
  domain: string | null;
  flags: string | null;
}

export interface FinancialEventsPage {
  content: FinancialEventView[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  countsByClass: Record<string, number>;
}

export interface EventsQuery {
  from: string;
  to: string;
  economicClass?: string | null;
  page?: number | null;
  size?: number | null;
}
