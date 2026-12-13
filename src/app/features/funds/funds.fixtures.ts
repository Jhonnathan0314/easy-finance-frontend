import { of } from 'rxjs';

import { ExpensesApiService } from '../../core/expenses/expenses-api.service';
import { FundsApiService } from '../../core/funds/funds-api.service';
import { FundAvailabilityView, FundExpenseCoverageView, FundMovementView, FundTargetHistoryView, FundView } from '../../core/funds/funds.models';
import { ADMIN_PARTICIPANT, MEMBER_PARTICIPANT, liquidityProviders } from '../liquidity/liquidity.fixtures';

export { ADMIN_PARTICIPANT, MEMBER_PARTICIPANT };

export function fund(partial: Partial<FundView> = {}): FundView {
  return {
    id: 1,
    name: 'SOAT 2027',
    kind: 'FUTURE_EXPENSE',
    scope: 'FAMILY',
    state: 'ACTIVE',
    version: 3,
    renewalCount: 0,
    target: { amount: 1_200_000, date: '2027-03-01', datePrecision: 'EXACT' },
    balance: 300_000,
    shortfall: 900_000,
    coverage: 0.25,
    overFunded: false,
    suggestedContribution: { status: 'OK', shortfall: 900_000, perCycle: 225_000, remainingCycles: 4, approximate: false, periodType: 'CALENDAR_MONTH', currentCycleLabel: '2026-12' },
    dataWarnings: [],
    replayed: false,
    ...partial
  };
}

export function movement(partial: Partial<FundMovementView> = {}): FundMovementView {
  return { id: 10, fundId: 1, movementType: 'CONTRIBUTION', amount: 300_000, movementDate: '2026-12-01', fundingMode: 'VIRTUAL', participantId: ADMIN_PARTICIPANT, status: 'ACTIVE', ...partial };
}

export const historyRows: FundTargetHistoryView[] = [
  { id: 1, changeType: 'RENEWAL', sequenceNumber: 1, previousTarget: { amount: 1_000_000, date: '2026-06-01', datePrecision: 'EXACT' }, newTarget: { amount: 1_200_000, date: '2027-03-01', datePrecision: 'EXACT' }, balanceAtChange: 250_000, reason: 'Nuevo año', changedAt: '2026-11-01T10:00:00Z' }
];

export function availability(partial: Partial<FundAvailabilityView> = {}): FundAvailabilityView {
  return {
    asOf: '2026-12-12',
    scope: 'FAMILY',
    availability: 'AVAILABLE',
    total: 5_000_000,
    reserved: 1_500_000,
    reservedLabel: 'Reserva: no es dinero disponible',
    free: 3_500_000,
    availableToSpend: 3_500_000,
    familyReserved: 1_000_000,
    individualReserved: 500_000,
    byAccount: [{ financialAccountId: 11, name: 'Bancolombia', kind: 'BANK_ACCOUNT', balance: 5_000_000, reservedHeld: 200_000, free: 4_800_000, availableToSpend: 4_800_000 }],
    completeness: 'COMPLETE',
    limitations: [],
    dataWarnings: [],
    ...partial
  };
}

export function coverage(partial: Partial<FundExpenseCoverageView> = {}): FundExpenseCoverageView {
  return { expenseId: 5, effectiveAmount: 400_000, covered: 150_000, uncovered: 250_000, hiddenCovered: 0, funds: [{ fundId: 1, fundName: 'SOAT 2027', movementId: 10, amount: 150_000, movementDate: '2026-12-02' }], dataWarnings: [], ...partial };
}

export const FUNDS_API_METHODS = [
  'list', 'get', 'create', 'update', 'changeState', 'renew', 'targetHistory', 'summary', 'availability', 'listMovements', 'registerMovement', 'cancelMovement', 'replaceMovement', 'eligibleTransfers', 'eligibleCardPayments', 'expenseCoverage'
] as const;

export function fundsApiSpy(): jasmine.SpyObj<FundsApiService> {
  const spy = jasmine.createSpyObj<FundsApiService>('FundsApiService', [...FUNDS_API_METHODS]);
  spy.list.and.returnValue(of([fund()]));
  spy.get.and.returnValue(of(fund()));
  spy.summary.and.returnValue(of({ asOf: '2026-12-12', funds: [], totalPerCycle: 225_000, totalPerCycleMin: 225_000, totalPerCycleMax: 225_000, fundsWithoutSuggestion: 0 }));
  spy.targetHistory.and.returnValue(of(historyRows));
  spy.listMovements.and.returnValue(of({ content: [movement()], page: 0, size: 50, totalElements: 1, totalPages: 1 }));
  spy.availability.and.returnValue(of(availability()));
  spy.eligibleCardPayments.and.returnValue(of({ fundId: 1, cardFinancialAccountId: 13, payments: [] }));
  spy.expenseCoverage.and.returnValue(of(coverage()));
  spy.eligibleTransfers.and.returnValue(
    of({ fundId: 1, heldFinancialAccountId: 11, transfers: [{ transferId: 21, date: '2026-12-05', amount: 500_000, referenced: 200_000, remaining: 300_000, fromFinancialAccountId: 12, fromFinancialAccountName: 'Efectivo' }] })
  );
  return spy;
}

export function expensesApiSpy(): jasmine.SpyObj<ExpensesApiService> {
  const spy = jasmine.createSpyObj<ExpensesApiService>('ExpensesApiService', ['listExpenses']);
  spy.listExpenses.and.returnValue(
    of({
      content: [{ id: 5, accountId: 1, categoryId: 1, paymentMethodId: 1, participantId: 7, description: 'Seguro SOAT', amount: 400_000, currency: 'COP', expenseDate: '2026-12-02', paymentState: 'PAID', status: 'ACTIVE', expenseType: 'SIMPLE', createdAt: '', updatedAt: '' }],
      page: 0,
      size: 50,
      totalElements: 1,
      totalPages: 1
    }) as never
  );
  return spy;
}

/** Proveedores comunes de EF-10: liquidez (cuenta 1, ADMIN/MEMBER, ACTIVE/ARCHIVED) + API de fondos y de gastos. */
export function fundsProviders(options: { role?: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER'; archived?: boolean } = {}) {
  const base = liquidityProviders(options);
  const api = fundsApiSpy();
  const expenses = expensesApiSpy();

  return {
    api,
    liquidityApi: base.api,
    expenses,
    providers: [...base.providers, { provide: FundsApiService, useValue: api }, { provide: ExpensesApiService, useValue: expenses }]
  };
}

export function httpError(status: number, code: string, details?: Array<{ field: string; message: string }>): unknown {
  return { status, error: { code, message: 'English server text', details: details ?? [] } };
}
