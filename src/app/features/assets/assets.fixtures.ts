import { of } from 'rxjs';

import { AssetsApiService } from '../../core/assets/assets-api.service';
import { DebtsApiService } from '../../core/debts/debts-api.service';
import { IncomeApiService } from '../../core/income/income-api.service';
import { AssetFinancingView, AssetView, CapitalizationView, DebtLinkView, DisposalView, OwnershipVersionView, ValuationView } from '../../shared/models';
import { ADMIN_PARTICIPANT, MEMBER_PARTICIPANT, liquidityProviders } from '../liquidity/liquidity.fixtures';

export { ADMIN_PARTICIPANT, MEMBER_PARTICIPANT };

export function asset(partial: Partial<AssetView> = {}): AssetView {
  return {
    id: 1,
    accountId: 1,
    name: 'Apartamento Chapinero',
    kind: 'REAL_ESTATE',
    scope: 'FAMILY',
    ownerParticipantId: null,
    acquisitionDate: '2020-05-01',
    acquisitionDatePrecision: 'EXACT',
    declaredAcquisitionCost: 300_000_000,
    state: 'ACTIVE',
    version: 4,
    ownershipPercent: 50,
    acquisitionCost: { amount: 300_000_000, basis: 'DECLARED' },
    capitalizedImprovements: 20_000_000,
    costBasis: 320_000_000,
    commercialValue: { amount: 500_000_000, valuationId: 7, valuationDate: '2026-06-01', method: 'APPRAISAL', basis: 'DECLARED', ageMonths: 6, stale: false },
    attributableValue: 250_000_000,
    improvementsSinceValuation: 8_000_000,
    investmentNotYetValued: 0,
    linkedDebt: { debtId: 5, name: 'Hipoteca', remainingAmount: 120_000_000 },
    equity: 130_000_000,
    recognition: 'RECOGNIZED',
    warnings: [],
    ...partial
  };
}

export function valuation(partial: Partial<ValuationView> = {}): ValuationView {
  return { id: 7, assetId: 1, valuationDate: '2026-06-01', amount: 500_000_000, method: 'APPRAISAL', sourceNote: 'Avalúo 2026', status: 'ACTIVE', ...partial };
}

export function ownership(partial: Partial<OwnershipVersionView> = {}): OwnershipVersionView {
  return { id: 3, assetId: 1, effectiveFrom: '2020-05-01', percent: 50, origin: 'INITIAL', status: 'ACTIVE', ...partial };
}

export function debtLink(partial: Partial<DebtLinkView> = {}): DebtLinkView {
  return { id: 9, assetId: 1, debtId: 5, allocationPercent: 100, debtName: 'Hipoteca', remainingAmount: 120_000_000, status: 'ACTIVE', ...partial };
}

export function financing(partial: Partial<AssetFinancingView> = {}): AssetFinancingView {
  return { assetId: 1, summary: { capitalFinanced: 120_000_000, capitalAmortized: 0, interestPaid: 0, totalPaid: 0, capitalPending: 120_000_000, excessPaid: 0, attributableValue: 250_000_000, netWorth: 130_000_000 }, debts: [], historicalDataComplete: true, historicalLimitations: [], ...partial };
}

export function capitalization(partial: Partial<CapitalizationView> = {}): CapitalizationView {
  return { id: 11, assetId: 1, treatment: 'IMPROVEMENT', expenseId: 40, expenseDescription: 'Remodelación cocina', amount: 8_000_000, capitalizationDate: '2026-09-10', status: 'ACTIVE', ...partial };
}

export function disposal(partial: Partial<DisposalView> = {}): DisposalView {
  return {
    id: 21,
    assetId: 1,
    disposalDate: '2026-11-01',
    percentBefore: 50,
    disposedPercent: 20,
    valuationId: 7,
    valuationAmount: 500_000_000,
    carryingValue: 100_000_000,
    proceedsAmount: 90_000_000,
    recoveryOfValue: 90_000_000,
    gainLoss: -10_000_000,
    incomes: [{ incomeId: 61, amount: 90_000_000 }],
    status: 'ACTIVE',
    ...partial
  };
}

export const ASSETS_API_METHODS = [
  'list', 'get', 'create', 'update', 'changeState', 'listValuations', 'createValuation', 'cancelValuation', 'replaceValuation', 'listOwnership', 'adjustOwnership', 'cancelOwnership', 'replaceOwnership',
  'listDebtLinks', 'debtAllocationOptions', 'linkDebt', 'replaceDebtLink', 'cancelDebtLink', 'financing', 'listCapitalizations', 'capitalize', 'cancelCapitalization', 'replaceCapitalization', 'capitalizationCandidates', 'listDisposals', 'dispose', 'cancelDisposal'
] as const;

export function assetsApiSpy(): jasmine.SpyObj<AssetsApiService> {
  const spy = jasmine.createSpyObj<AssetsApiService>('AssetsApiService', [...ASSETS_API_METHODS]);
  spy.list.and.returnValue(of([asset()]));
  spy.get.and.returnValue(of(asset()));
  spy.listValuations.and.returnValue(of([valuation()]));
  spy.listOwnership.and.returnValue(of([ownership()]));
  spy.listDebtLinks.and.returnValue(of([debtLink()]));
  spy.debtAllocationOptions.and.returnValue(of([{ debtId: 5, name: 'Hipoteca', state: 'ACTIVE', financedCapital: 120_000_000, remainingCapital: 120_000_000, allocatedPercent: 0, availablePercent: 100, availableCapital: 120_000_000 }]));
  spy.financing.and.returnValue(of(financing()));
  spy.listCapitalizations.and.returnValue(of([capitalization()]));
  spy.listDisposals.and.returnValue(of([]));
  spy.capitalizationCandidates.and.returnValue(of({ content: [{ expenseId: 40, description: 'Remodelación cocina', expenseDate: '2026-09-10', effectiveAmount: 10_000_000, unclassifiedAmount: 8_000_000 }], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
  return spy;
}

/** Proveedores comunes de EF-12: liquidez (cuenta 1, ADMIN/MEMBER, ACTIVE/ARCHIVED) + API de activos, deudas e ingresos. */
export function assetsProviders(options: { role?: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER'; archived?: boolean } = {}) {
  const base = liquidityProviders(options);
  const api = assetsApiSpy();
  const debts = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', ['listDebts']);
  debts.listDebts.and.returnValue(of({ content: [{ id: 5, name: 'Hipoteca', state: 'ACTIVE', remainingAmount: 120_000_000 }], page: 0, size: 100, totalElements: 1, totalPages: 1 }) as never);
  const incomes = jasmine.createSpyObj<IncomeApiService>('IncomeApiService', ['listIncomes']);
  incomes.listIncomes.and.returnValue(
    of({ content: [{ id: 61, description: 'Venta apartamento', amount: 90_000_000, incomeDate: '2026-11-01', status: 'ACTIVE' }], page: 0, size: 50, totalElements: 1, totalPages: 1 }) as never
  );

  return {
    api,
    debts,
    incomes,
    liquidityApi: base.api,
    providers: [...base.providers, { provide: AssetsApiService, useValue: api }, { provide: DebtsApiService, useValue: debts }, { provide: IncomeApiService, useValue: incomes }]
  };
}

export function httpError(status: number, code: string, details?: Array<{ field: string; message: string }>): unknown {
  return { status, error: { code, message: 'English server text', details: details ?? [] } };
}
