import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AccountStore } from '../../core/state/account.store';
import { LiquidityWarning, UnassignedView } from '../../core/liquidity/liquidity.models';
import { STRUCTURAL_WARNING_TEXT, copText, hasDataWarning, hasStructuralWarning, unassignedText } from '../../core/liquidity/liquidity.utils';

/**
 * Avisos de saldo. SIEMPRE dos bloques distintos: (a) estructural (EF-09 pendiente: préstamos y cobros aún no integrados) y
 * (b) de datos (movimientos sin cuenta asignada). Uno nunca sustituye ni oculta al otro.
 */
@Component({
  selector: 'ef-liquidity-warnings',
  standalone: true,
  imports: [RouterLink],
  styles: `
    :host { display: grid; gap: 0.5rem; }
    .warn { margin: 0; border-radius: 8px; padding: 0.6rem 0.75rem; display: grid; gap: 0.2rem; }
    .warn p { margin: 0; }
    .structural { border: 1px solid var(--color-info-text); background: var(--color-info-bg); color: var(--color-info-text); }
    .data { border: 1px solid var(--color-warning-border); background: var(--color-warning-bg); color: var(--color-warning-text); }
    .tag { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; }
    .detail { font-size: 0.85rem; }
  `,
  template: `
    @if (structural()) {
      <section class="warn structural" role="note" data-testid="warning-structural" aria-label="Aviso estructural">
        <span class="tag">Aviso estructural</span>
        <p><strong>{{ structuralText }}</strong></p>
        <p class="detail">Es esperable: una diferencia por préstamos o cobros se explica con la causa «Pendiente de EF-09». No indica un error de tus datos.</p>
      </section>
    }
    @if (data()) {
      <section class="warn data" role="alert" data-testid="warning-data" aria-label="Aviso de datos">
        <span class="tag">Aviso de datos</span>
        <p><strong>{{ dataText() }}</strong></p>
        @if (unassigned(); as u) {
          @if (u.inflows != null || u.outflows != null) {
            <p class="detail">Entradas {{ money(abs(u.inflows)) }} · salidas {{ money(abs(u.outflows)) }}. No se imputan a ninguna cuenta ni suman en los saldos.</p>
          }
        }
        @if (showLink()) {
          <a [routerLink]="dataQualityLink()" data-testid="warning-data-link">Ver calidad de datos</a>
        }
      </section>
    }
  `
})
export class LiquidityWarningsComponent {
  readonly completeness = input<string | null>(null);
  readonly structuralWarnings = input<LiquidityWarning[] | null>(null);
  readonly dataWarnings = input<LiquidityWarning[] | null>(null);
  readonly unassigned = input<UnassignedView | null>(null);
  readonly showLink = input(true);
  /** Fuerza el aviso estructural aunque la respuesta aún no lo traiga (EF-08 siempre es parcial). */
  readonly forceStructural = input(false);

  private readonly accountStore = inject(AccountStore);
  protected readonly dataQualityLink = computed(() => ['/app/accounts', this.accountStore.selectedAccountId() ?? '', 'liquidity', 'data-quality']);
  protected readonly structuralText = STRUCTURAL_WARNING_TEXT;
  protected readonly structural = computed(() => this.forceStructural() || hasStructuralWarning(this.completeness(), this.structuralWarnings()));
  protected readonly data = computed(() => hasDataWarning(this.unassigned(), this.dataWarnings()));
  protected readonly dataText = computed(() => {
    const u = this.unassigned();

    return (u?.count ?? 0) > 0 ? unassignedText(u) : 'Hay movimientos sin cuenta asignada.';
  });

  protected money(value: number | null | undefined): string {
    return copText(value ?? 0);
  }

  protected abs(value: number | null | undefined): number {
    return Math.abs(value ?? 0);
  }
}
