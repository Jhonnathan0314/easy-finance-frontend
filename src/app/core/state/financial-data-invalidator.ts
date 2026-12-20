import { Injectable, inject } from '@angular/core';

import { AnalyticsStore } from '../analytics/analytics.store';
import { FinancialFlowsStore } from '../financial-flows/financial-flows.store';
import { LiquidityStore } from '../liquidity/liquidity.store';
import { NetWorthStore } from '../net-worth/net-worth.store';

/**
 * Un ingreso pertenece a un único período efectivo; si cambia (edición, asignación AUTO/MANUAL, alta, anulación,
 * importación) los datos derivados cacheados quedan obsoletos. Se reutiliza el patrón existente (`store.clear()`, como en
 * DebtsStore): las pantallas dependientes (dashboard, flujos, patrimonio, liquidez) recargan al montarse y las previsiones y
 * alertas se consultan siempre al abrir su pantalla, sin caché.
 */
@Injectable({ providedIn: 'root' })
export class FinancialDataInvalidator {
  private readonly analytics = inject(AnalyticsStore);
  private readonly flows = inject(FinancialFlowsStore);
  private readonly netWorth = inject(NetWorthStore);
  private readonly liquidity = inject(LiquidityStore);

  invalidateAfterIncomeChange(): void {
    this.analytics.clear();
    this.flows.clear();
    this.netWorth.clear();
    this.liquidity.liquidity.set(null);
    this.liquidity.dataQuality.set(null);
  }
}
