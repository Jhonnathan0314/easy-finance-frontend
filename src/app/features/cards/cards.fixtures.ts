import { of } from 'rxjs';

import { CardsApiService } from '../../core/cards/cards-api.service';
import {
  BillingPeriodView,
  BillingPeriodsView,
  CardReconciliationView,
  CardSummaryView,
  CardsOverviewView,
  MovementView,
  OpeningCompositionView,
  StatementComparisonView,
  StatementView,
  TermsListView,
  TermsView
} from '../../core/cards/cards.models';
import { ExpensesApiService } from '../../core/expenses/expenses-api.service';
import { expensesApiSpy } from '../funds/funds.fixtures';
import { liquidityProviders } from '../liquidity/liquidity.fixtures';

export { ADMIN_PARTICIPANT, MEMBER_PARTICIPANT } from '../liquidity/liquidity.fixtures';
export { httpError } from '../funds/funds.fixtures';

export function terms(partial: Partial<TermsView> = {}): TermsView {
  return {
    id: 1,
    financialAccountId: 13,
    effectiveFrom: '2026-01-01',
    creditLimit: 10_000_000,
    cutRule: 'FIXED_DAY',
    cutDay: 15,
    dueRule: 'DAYS_AFTER_CUT',
    dueDays: 20,
    eaRate: 28.5,
    status: 'ACTIVE',
    basis: 'DECLARED',
    replayed: false,
    ...partial
  };
}

export function termsList(partial: Partial<TermsListView> = {}): TermsListView {
  const current = terms();
  return { financialAccountId: 13, asOf: '2026-12-12', current, versions: [current, terms({ id: 0, effectiveFrom: '2025-01-01', effectiveTo: '2025-12-31', cutDay: 10, status: 'CLOSED' })], basis: 'DECLARED', ...partial };
}

export function opening(partial: Partial<OpeningCompositionView> = {}): OpeningCompositionView {
  return {
    id: 1,
    financialAccountId: 13,
    asOfDate: '2026-12-14',
    declaredTotal: 3_000_000,
    installmentCapital: 1_000_000,
    installmentDebtIds: [4, 5],
    revolvingBalance: 2_000_000,
    openingAmount: 2_000_000,
    status: 'OK',
    difference: 0,
    declaredBasis: 'DECLARED',
    installmentCapitalBasis: 'CALCULATED',
    currentInstallmentCapital: 900_000,
    replayed: false,
    ...partial
  };
}

export function period(partial: Partial<BillingPeriodView> = {}): BillingPeriodView {
  return {
    index: 1,
    periodStart: '2026-11-16',
    cut: { date: '2026-12-15', basis: 'ESTIMATED' },
    due: { date: '2027-01-04', basis: 'ESTIMATED' },
    status: 'BILLED',
    minimumKnown: false,
    previousUnpaid: 100_000,
    charges: 900_000,
    credits: 0,
    paymentsInPeriod: 0,
    totalDue: 1_000_000,
    totalDueBasis: 'ESTIMATED',
    paymentsApplied: 250_000,
    pending: 750_000,
    cumulativePending: 750_000,
    basis: 'CALCULATED',
    paymentApplication: 'ESTIMATED_FIFO',
    flags: [],
    ...partial
  };
}

export function periods(partial: Partial<BillingPeriodsView> = {}): BillingPeriodsView {
  return {
    financialAccountId: 13,
    asOf: '2026-12-12',
    openingCarry: { opening: 500_000, paymentsApplied: 200_000, remaining: 300_000, basis: 'ESTIMATED' },
    periods: [
      period(),
      period({
        index: 2,
        periodStart: '2026-12-16',
        cut: { basis: 'NOT_ESTIMABLE' },
        due: { basis: 'NOT_ESTIMABLE' },
        status: 'OPEN',
        paymentsApplied: 0,
        pending: undefined,
        totalDue: undefined
      })
    ],
    paymentApplication: 'ESTIMATED_FIFO',
    cardLiabilityBasis: 'ALL_CARD_CHARGES',
    completeness: 'COMPLETE',
    limitations: [],
    dataWarnings: [],
    ...partial
  };
}

export function summary(partial: Partial<CardSummaryView> = {}): CardSummaryView {
  return {
    financialAccountId: 13,
    name: 'Visa',
    status: 'ACTIVE',
    inactive: false,
    ownerParticipantId: 7,
    asOf: '2026-12-12',
    limit: { amount: 10_000_000, basis: 'DECLARED', termsId: 1, effectiveFrom: '2026-01-01' },
    used: { amount: 3_200_000, basis: 'ESTIMATED', components: { revolvingLiability: 2_300_000, installmentCapital: 900_000, installmentDebtIds: [4, 5] } },
    available: { amount: 6_800_000, basis: 'ESTIMATED', overLimit: false },
    declared: { statementId: 9, cutDate: '2026-11-15', limit: 10_000_000, used: 3_000_000, available: 7_000_000, basis: 'DECLARED' },
    nextCut: { date: '2026-12-15', basis: 'ESTIMATED' },
    nextDue: { date: '2027-01-04', basis: 'ESTIMATED' },
    billed: { amount: 1_000_000, basis: 'ESTIMATED' },
    unbilled: { amount: 400_000, basis: 'CALCULATED' },
    totalBalance: { amount: 3_200_000, basis: 'ESTIMATED' },
    periodStatus: 'BILLED',
    paymentApplication: 'ESTIMATED_FIFO',
    cardLiabilityBasis: 'ALL_CARD_CHARGES',
    openingStatus: 'OK',
    completeness: 'COMPLETE',
    limitations: [],
    dataWarnings: [],
    ...partial
  };
}

export function overview(partial: Partial<CardsOverviewView> = {}): CardsOverviewView {
  return {
    asOf: '2026-12-12',
    cards: [
      summary(),
      summary({
        financialAccountId: 17,
        name: 'Mastercard vieja',
        status: 'INACTIVE',
        inactive: true,
        ownerParticipantId: 9,
        limit: undefined,
        available: undefined,
        nextCut: { basis: 'NOT_ESTIMABLE' },
        nextDue: { basis: 'NOT_ESTIMABLE' },
        used: { amount: 150_000, basis: 'ESTIMATED' },
        dataWarnings: [{ code: 'INACTIVE_CARD_WITH_BALANCE' }]
      })
    ],
    totalLiability: 2_450_000,
    totalUsed: 3_350_000,
    cardLiabilityBasis: 'ALL_CARD_CHARGES',
    paymentApplication: 'ESTIMATED_FIFO',
    dataWarnings: [],
    ...partial
  };
}

export function statement(partial: Partial<StatementView> = {}): StatementView {
  return {
    id: 9,
    financialAccountId: 13,
    periodStart: '2026-10-16',
    cutDate: '2026-11-15',
    dueDate: '2026-12-05',
    previousBalance: 500_000,
    purchases: 800_000,
    installments: 100_000,
    interest: 20_000,
    fees: 10_000,
    otherCharges: 0,
    credits: 0,
    payments: 400_000,
    statementTotal: 1_030_000,
    paymentTotal: 1_030_000,
    minimumPayment: 150_000,
    minimumKnown: true,
    status: 'ACTIVE',
    basis: 'DECLARED',
    replayed: false,
    warnings: [],
    ...partial
  };
}

export function movement(partial: Partial<MovementView> = {}): MovementView {
  return {
    id: 30,
    financialAccountId: 13,
    kind: 'INTEREST',
    direction: 'CHARGE',
    recordingMode: 'NEW_CHARGE',
    amount: 20_000,
    movementDate: '2026-11-15',
    status: 'ACTIVE',
    economicClass: 'FINANCIAL_COST',
    replayed: false,
    warnings: [],
    ...partial
  };
}

export function comparison(partial: Partial<StatementComparisonView> = {}): StatementComparisonView {
  return {
    statementId: 9,
    financialAccountId: 13,
    periodStart: '2026-10-16',
    cutDate: '2026-11-15',
    statementStatus: 'ACTIVE',
    components: [
      { component: 'PREVIOUS_BALANCE', declared: 500_000, calculated: 500_000, difference: 0, declaredBasis: 'DECLARED', calculatedBasis: 'CALCULATED' },
      { component: 'PURCHASES', declared: 800_000, calculated: 750_000, difference: 50_000, declaredBasis: 'DECLARED', calculatedBasis: 'CALCULATED' },
      { component: 'INTEREST', declared: 20_000, calculatedBasis: 'CALCULATED', declaredBasis: 'DECLARED' }
    ],
    totalDifference: 50_000,
    movementsHash: 'abc',
    completeness: 'COMPLETE',
    reconcilable: true,
    limitations: [],
    dataWarnings: [],
    ...partial
  };
}

export function reconciliation(partial: Partial<CardReconciliationView> = {}): CardReconciliationView {
  return {
    id: 1,
    financialAccountId: 13,
    statementId: 9,
    components: [],
    causes: [{ component: 'PURCHASES', causeCode: 'UNRECORDED_PURCHASE', explainedAmount: 50_000, note: 'Falta una compra' }],
    totalDifference: 50_000,
    explainedAmount: 50_000,
    unexplained: 0,
    status: 'EXPLAINED',
    completeness: 'COMPLETE',
    limitations: [],
    stale: false,
    replayed: false,
    ...partial
  };
}

export const CARDS_API_METHODS = [
  'overview', 'obligations', 'summary', 'billingPeriods', 'currentTerms', 'termsHistory', 'createTerms', 'getOpeningComposition', 'setOpeningComposition',
  'listStatements', 'getStatement', 'declareStatement', 'cancelStatement', 'replaceStatement', 'comparison', 'reconcile', 'listReconciliations',
  'listMovements', 'createMovement', 'cancelMovement'
] as const;

export function cardsApiSpy(): jasmine.SpyObj<CardsApiService> {
  const spy = jasmine.createSpyObj<CardsApiService>('CardsApiService', [...CARDS_API_METHODS]);
  spy.overview.and.returnValue(of(overview()));
  spy.summary.and.returnValue(of(summary()));
  spy.billingPeriods.and.returnValue(of(periods()));
  spy.currentTerms.and.returnValue(of(termsList()));
  spy.termsHistory.and.returnValue(of(termsList()));
  spy.createTerms.and.returnValue(of(terms()));
  spy.getOpeningComposition.and.returnValue(of(opening()));
  spy.setOpeningComposition.and.returnValue(of(opening()));
  spy.listStatements.and.returnValue(of({ content: [statement()], page: 0, size: 50, totalElements: 1, totalPages: 1 }));
  spy.declareStatement.and.returnValue(of(statement()));
  spy.replaceStatement.and.returnValue(of(statement({ id: 10, replacesStatementId: 9 })));
  spy.cancelStatement.and.returnValue(of(statement({ status: 'CANCELLED' })));
  spy.comparison.and.returnValue(of(comparison()));
  spy.reconcile.and.returnValue(of(reconciliation()));
  spy.listReconciliations.and.returnValue(of([reconciliation()]));
  spy.listMovements.and.returnValue(of({ content: [movement()], page: 0, size: 50, totalElements: 1, totalPages: 1 }));
  spy.createMovement.and.returnValue(of(movement()));
  spy.cancelMovement.and.returnValue(of(movement({ status: 'CANCELLED' })));
  spy.obligations.and.returnValue(of({ obligations: [], minimumKnownForAll: false, basis: 'ESTIMATED', paymentApplication: 'ESTIMATED_FIFO' }));

  return spy;
}

/** Proveedores comunes de EF-11: liquidez (cuenta 1, ADMIN/MEMBER, ACTIVE/ARCHIVED; la tarjeta 13 es de ADMIN) + API de tarjetas. */
export function cardsProviders(options: { role?: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER'; archived?: boolean } = {}) {
  const base = liquidityProviders(options);
  const api = cardsApiSpy();

  const expenses = expensesApiSpy();

  return { api, liquidityApi: base.api, expenses, providers: [...base.providers, { provide: CardsApiService, useValue: api }, { provide: ExpensesApiService, useValue: expenses }] };
}
