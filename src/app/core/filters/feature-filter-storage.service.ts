import { Injectable } from '@angular/core';

/** Funcionalidades cuyos filtros guardan períodos (año/mes o from/to) y dependen de la configuración de ciclos. */
export const PERIOD_DEPENDENT_FEATURES: readonly string[] = ['analytics', 'budgets', 'income', 'expenses'];

/** Firma que identifica el modo calendario: mantiene las claves históricas sin versionar. */
export const CALENDAR_PERIOD_SIGNATURE = 'calendar';

@Injectable({ providedIn: 'root' })
export class FeatureFilterStorageService {
  private readonly periodSignatures = new Map<number, string>();

  /**
   * EF-07: versiona las claves de filtros con período según la configuración de ciclos de la cuenta.
   * Con modo calendario (o sin firma) se usa la clave histórica `easyFinance.filters.{feature}.{accountId}`;
   * con ciclos se usa `easyFinance.filters.v2.{firma}.{feature}.{accountId}`, de modo que un cambio de
   * configuración nunca reutiliza `selectedYear/selectedMonth` ni `from/to` guardados con otra configuración.
   */
  setPeriodSignature(accountId: number, signature: string | null): void {
    if (!signature || signature === CALENDAR_PERIOD_SIGNATURE) {
      this.periodSignatures.delete(accountId);
      return;
    }

    this.periodSignatures.set(accountId, signature);
  }

  getFilters<T>(feature: string, accountId: number): T | null {
    try {
      const raw = globalThis.localStorage?.getItem(this.key(feature, accountId));

      if (!raw) {
        return null;
      }

      const parsed = JSON.parse(raw) as unknown;

      return parsed && typeof parsed === 'object' ? (parsed as T) : null;
    } catch {
      this.clearFilters(feature, accountId);
      return null;
    }
  }

  setFilters<T>(feature: string, accountId: number, filters: T): void {
    try {
      globalThis.localStorage?.setItem(this.key(feature, accountId), JSON.stringify(filters));
    } catch {
      // Storage can be unavailable or full; filters are a convenience only.
    }
  }

  clearFilters(feature: string, accountId: number): void {
    try {
      globalThis.localStorage?.removeItem(this.key(feature, accountId));
    } catch {
      // Ignore storage failures so filters never break the app.
    }
  }

  private key(feature: string, accountId: number): string {
    const signature = this.periodSignatures.get(accountId);

    if (signature && PERIOD_DEPENDENT_FEATURES.includes(feature)) {
      return `easyFinance.filters.v2.${signature}.${feature}.${accountId}`;
    }

    return `easyFinance.filters.${feature}.${accountId}`;
  }
}
