import { signal } from '@angular/core';
import { of } from 'rxjs';

import { FinancialFlowsApiService } from '../../core/financial-flows/financial-flows-api.service';
import { FinancialEventsPage, FinancialFlowsView, FinancialPositionView, PeriodFlows } from '../../core/financial-flows/financial-flows.models';
import { PeriodStore } from '../../core/periods/period.store';
import { AccountStore } from '../../core/state/account.store';

/** Cifras coherentes con el contrato: total = 400 + 50 + 30; monetario = total - 30; resultado = ingresos - monetario; byFlows = resultado + capital retenido. */
export function periodFlows(partial: Partial<PeriodFlows> = {}): PeriodFlows {
  return {
    period: { label: '2026-12', start: '2026-12-01', end: '2026-12-12' },
    consumption: { nonFinancial: 400_000, financialCost: { paid: 50_000, withheld: 30_000 }, total: 480_000, monetaryTotal: 450_000 },
    income: { operating: 1_000_000, financial: 20_000, total: 1_020_000 },
    economicResult: 570_000,
    cash: {
      operating: { inflows: 1_000_000, outflows: -400_000 },
      financing: { loanProceeds: 2_000_000, principalRepaid: -150_000, interestPaid: -50_000 },
      lending: { disbursed: -300_000, recovered: 100_000 },
      financialIncome: 20_000,
      transfersNet: -10_000,
      netLiquidityChange: 2_210_000,
      cardLiabilityChange: 80_000
    },
    nonMonetary: { withheldInterestCost: 30_000, withheldPrincipal: 120_000 },
    financialNetWorthChange: {
      byFlows: { incomes: 1_020_000, monetaryConsumption: -450_000, withheldPrincipal: 120_000, total: 690_000 },
      bySnapshots: { start: -5_000_000, end: -4_300_000, delta: 700_000 },
      difference: 10_000,
      explanations: [{ code: 'UNASSIGNED_MOVEMENTS', amount: 8_000, message: 'x' }, { code: 'NON_CASH_MOVEMENTS', amount: 2_000, message: 'y' }],
      unexplained: 0
    },
    ...partial
  };
}

export function flowsView(partial: Partial<FinancialFlowsView> = {}): FinancialFlowsView {
  return {
    accountId: 1,
    from: '2026-12-01',
    to: '2026-12-12',
    groupBy: 'TOTAL',
    periodType: 'CALENDAR_MONTH',
    scope: 'FINANCIAL',
    totalNetWorth: null,
    periods: [],
    total: periodFlows(),
    coverage: { consumption: 'FULL_RANGE', cash: 'FROM_CUTOFF', cashFrom: '2026-12-01', netWorthBySnapshots: 'AVAILABLE', debtsAndReceivablesBalance: 'EXACT_DATED_CHANGES_ONLY' },
    legacyBridge: [
      { code: 'LEGACY_CASH_OUTFLOW', label: 'Caja legada', amount: 600_000 },
      { code: 'INSTALLMENT_PURCHASES', label: 'cuotas', amount: 100_000 },
      { code: 'PRINCIPAL_REPAYMENTS', label: 'capital', amount: -150_000 },
      { code: 'WITHHELD_INTEREST', label: 'retenido', amount: 30_000 },
      { code: 'ECONOMIC_CONSUMPTION', label: 'consumo', amount: 480_000 }
    ],
    completeness: 'COMPLETE',
    limitations: [],
    structuralWarnings: [
      { code: 'NON_FINANCIAL_ASSETS_NOT_INCLUDED_EF12', message: 'en' },
      { code: 'CONSUMPTION_MAY_INCLUDE_ASSET_ACQUISITIONS_EF12', message: 'en' }
    ],
    dataWarnings: [],
    ...partial
  };
}

export function positionView(partial: Partial<FinancialPositionView> = {}): FinancialPositionView {
  return {
    accountId: 1,
    asOf: '2026-12-12',
    scope: 'FINANCIAL',
    components: { liquidity: 3_000_000, receivablesPrincipal: 700_000, debtsPrincipal: 248_000_000, cardLiabilities: 300_000, otherAssets: null, otherLiabilities: null },
    cardLiabilityBasis: 'ALL_CARD_CHARGES',
    financialNetPosition: -244_600_000,
    reconciliationToLiquidity: { liquidity: 3_000_000, cardLiabilities: 300_000, liquidNetPosition: 2_700_000, receivablesPrincipal: 700_000, debtsPrincipal: 248_000_000, financialNetPosition: -244_600_000, formula: 'liquidNetPosition + receivablesPrincipal - debtsPrincipal' },
    totalNetWorth: null,
    coverage: { liquidity: 'AVAILABLE', liquidityFrom: '2026-12-01', debts: 'EXACT_DATED_CHANGES_ONLY', receivables: 'EXACT_DATED_CHANGES_ONLY' },
    completeness: 'PARTIAL',
    limitations: [{ code: 'UNDATED_FINANCING_MOVEMENTS', details: { count: 1, amount: 50_000_000 } }],
    structuralWarnings: [{ code: 'NON_FINANCIAL_ASSETS_NOT_INCLUDED_EF12' }],
    dataWarnings: [{ code: 'HISTORICAL_MOVEMENTS_WITHOUT_CASH_EFFECT' }],
    ...partial
  };
}

export function eventsPage(partial: Partial<FinancialEventsPage> = {}): FinancialEventsPage {
  return {
    content: [
      {
        eventId: 'DEBT_PAYMENT:9:INTEREST', date: '2026-12-05', sourceType: 'DEBT_PAYMENT', sourceId: 9, component: 'INTEREST', economicClass: 'FINANCIAL_COST', cashSection: 'FINANCING',
        monetary: true, amount: 50_000, consumptionAmount: 50_000, financingCostAmount: 50_000, liquidityDelta: -50_000, cardLiabilityDelta: 0, debtDelta: 0, receivableDelta: 0,
        financialNetWorthDelta: -50_000, financialAccountId: 11, paymentMethodId: 101, participantId: 7, domain: 'LIQUIDITY', flags: null
      },
      {
        eventId: 'DEBT_PAYMENT:10:CAPITAL', date: '2026-12-06', sourceType: 'DEBT_PAYMENT', sourceId: 10, component: 'CAPITAL', economicClass: 'NON_CASH_PRINCIPAL', cashSection: 'NONE',
        monetary: false, amount: 120_000, consumptionAmount: 0, financingCostAmount: 0, liquidityDelta: 0, cardLiabilityDelta: 0, debtDelta: -120_000, receivableDelta: 0,
        financialNetWorthDelta: 120_000, financialAccountId: null, paymentMethodId: null, participantId: 7, domain: 'LIQUIDITY', flags: 'ALREADY_WITHHELD'
      }
    ],
    page: 0,
    size: 50,
    totalElements: 120,
    totalPages: 3,
    countsByClass: { FINANCIAL_COST: 1, NON_CASH_PRINCIPAL: 1 },
    ...partial
  };
}

export function flowsApiSpy(): jasmine.SpyObj<FinancialFlowsApiService> {
  const spy = jasmine.createSpyObj<FinancialFlowsApiService>('FinancialFlowsApiService', ['getFlows', 'getPosition', 'getEvents']);
  spy.getFlows.and.returnValue(of(flowsView()));
  spy.getPosition.and.returnValue(of(positionView()));
  spy.getEvents.and.returnValue(of(eventsPage()));
  return spy;
}

export function flowsProviders(options: { api?: jasmine.SpyObj<FinancialFlowsApiService>; archived?: boolean } = {}) {
  const api = options.api ?? flowsApiSpy();

  return {
    api,
    providers: [
      { provide: FinancialFlowsApiService, useValue: api },
      {
        provide: AccountStore,
        useValue: {
          selectedAccountId: signal(1),
          selectedAccount: signal({ id: 1, name: 'Casa', status: options.archived ? 'ARCHIVED' : 'ACTIVE', currentUserRole: 'ACCOUNT_MEMBER' }),
          selectedAccountArchived: signal(Boolean(options.archived))
        }
      },
      {
        provide: PeriodStore,
        useValue: {
          usesCycles: () => false,
          labelForToday: () => ({ year: 2026, month: 12 }),
          entries: () => [],
          ensureLoaded: () => of(null)
        }
      }
    ]
  };
}
