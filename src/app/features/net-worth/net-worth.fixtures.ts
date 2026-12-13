import { of } from 'rxjs';

import { NetWorthApiService } from '../../core/net-worth/net-worth-api.service';
import { PeriodStore } from '../../core/periods/period.store';
import { NetWorthChangesView, NetWorthView } from '../../shared/models';
import { assetsProviders } from '../assets/assets.fixtures';

export function netWorth(partial: Partial<NetWorthView> = {}): NetWorthView {
  return {
    accountId: 1,
    asOf: '2026-12-12',
    scope: 'TOTAL',
    components: {
      liquidity: 10_000_000,
      receivablesPrincipal: 2_000_000,
      nonFinancialAssets: 250_000_000,
      debtsPrincipal: { linked: 120_000_000, unlinked: 5_000_000, total: 125_000_000 },
      cardLiabilities: 1_000_000,
      otherLiabilities: 0,
      otherLiabilitiesBasis: 'NOT_MODELED_BY_DESIGN'
    },
    financialNetPosition: -114_000_000,
    totalNetWorth: 136_000_000,
    netWorthExcludingLiquidity: 126_000_000,
    fundsReservedWithinLiquidity: 1_500_000,
    assets: [
      {
        assetId: 1, name: 'Apartamento Chapinero', kind: 'REAL_ESTATE', recognition: 'RECOGNIZED', commercialValue: 500_000_000, attributableValue: 250_000_000, ownershipPercent: 50,
        improvementsSinceValuation: 8_000_000, investmentNotYetValued: 0, costBasis: 320_000_000, linkedDebtRemaining: 120_000_000, equity: 130_000_000, valuationDate: '2026-06-01', stale: false
      },
      {
        assetId: 2, name: 'Lote sin valorar', kind: 'LAND', recognition: 'NOT_RECOGNIZED', commercialValue: null, attributableValue: null, ownershipPercent: 100,
        improvementsSinceValuation: null, investmentNotYetValued: 0, costBasis: 10_000_000, linkedDebtRemaining: null, equity: null, valuationDate: null, stale: false
      }
    ],
    byOwner: [{ participantId: 7, value: 100_000_000 }, { participantId: null, value: 36_000_000 }],
    reconciliationToFinancialPosition: { financialNetPosition: -114_000_000, nonFinancialAssets: 250_000_000, totalNetWorth: 136_000_000, formula: 'financialNetPosition + nonFinancialAssets' },
    completeness: 'COMPLETE',
    limitations: [],
    structuralWarnings: [],
    dataWarnings: [],
    ...partial
  };
}

export function changes(partial: Partial<NetWorthChangesView> = {}): NetWorthChangesView {
  return {
    from: '2026-12-01',
    to: '2026-12-12',
    financialByFlows: { operatingIncome: 5_000_000, financialIncome: 20_000, economicConsumption: -3_000_000, capitalizedInvestment: -8_000_000, nonMonetary: 120_000, disposalProceedsReceived: 0 },
    assetsByValuation: { recognition: 0, revaluation: 20_000_000, ownershipAdjustment: -2_000_000, disposal: 0 },
    totalByFlows: -5_860_000,
    bySnapshots: { start: 100_000_000, end: 112_140_000, delta: 12_140_000 },
    difference: 0,
    explanations: [],
    completeness: 'COMPLETE',
    limitations: [],
    ...partial
  };
}

export function netWorthApiSpy(): jasmine.SpyObj<NetWorthApiService> {
  const spy = jasmine.createSpyObj<NetWorthApiService>('NetWorthApiService', ['get', 'changes']);
  spy.get.and.returnValue(of(netWorth()));
  spy.changes.and.returnValue(of(changes()));
  return spy;
}

export function netWorthProviders(options: { role?: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER'; archived?: boolean } = {}) {
  const base = assetsProviders(options);
  const nwApi = netWorthApiSpy();
  const periods = { usesCycles: () => false, labelForToday: () => ({ year: 2026, month: 12 }), entries: () => [], ensureLoaded: () => of(null) };

  return { ...base, nwApi, providers: [...base.providers, { provide: NetWorthApiService, useValue: nwApi }, { provide: PeriodStore, useValue: periods }] };
}
