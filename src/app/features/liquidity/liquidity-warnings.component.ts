import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AccountStore } from '../../core/state/account.store';
import { LiquidityWarning, UnassignedView } from '../../core/liquidity/liquidity.models';
import { copText, hasDataWarning, hasStructuralWarning, unassignedText } from '../../core/liquidity/liquidity.utils';
import {
  completenessLabel,
  dataWarningText,
  isComplete,
  limitationDetail,
  limitationText,
  structuralWarningText
} from '../../core/financial-flows/financial-flows.utils';

/**
 * Avisos de saldo (EF-08, EF-09). Bloques distintos que nunca se sustituyen: (a) estructural (solo si el backend lo trae), (b) cobertura
 * (`completeness` COMPLETE|PARTIAL y `limitations[]`: un saldo parcial no se presenta como completo) y (c) de datos (movimientos sin cuenta
 * asignada y avisos informativos).
 */
@Component({
  selector: 'ef-liquidity-warnings',
  standalone: true,
  imports: [RouterLink],
  styles: `
    :host { display: grid; gap: 0.5rem; }
    .warn { margin: 0; border-radius: 8px; padding: 0.6rem 0.75rem; display: grid; gap: 0.2rem; }
    .warn p, .warn ul { margin: 0; }
    .warn ul { padding-left: 1.1rem; display: grid; gap: 0.2rem; }
    .structural { border: 1px solid var(--color-info-text); background: var(--color-info-bg); color: var(--color-info-text); }
    .coverage { border: 1px solid var(--color-warning-border); background: var(--color-warning-bg); color: var(--color-warning-text); }
    .coverage-ok { border: 1px solid var(--color-success-border); background: var(--color-success-bg); color: var(--color-success-text); }
    .data { border: 1px solid var(--color-warning-border); background: var(--color-warning-bg); color: var(--color-warning-text); }
    .informative { border: 1px solid var(--color-border); background: var(--color-bg-panel); color: var(--color-text-secondary); }
    .tag { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; }
    .detail { font-size: 0.85rem; }
  `,
  template: `
    @if (completeness(); as value) {
      @if (complete()) {
        <section class="warn coverage-ok" role="status" data-testid="warning-coverage-complete" aria-label="Cobertura del saldo">
          <span class="tag">{{ coverageText() }}</span>
        </section>
      } @else {
        <section class="warn coverage" role="note" data-testid="warning-coverage-partial" aria-label="Cobertura del saldo">
          <span class="tag">{{ coverageText() }}</span>
          <p><strong>Este saldo no se puede declarar completo.</strong></p>
          @if (limitations().length) {
            <ul data-testid="warning-limitations">
              @for (item of limitations(); track item.code) {
                <li [attr.data-testid]="'limitation-' + item.code">{{ limitation(item) }} @if (detail(item); as d) { <span class="detail">({{ d }})</span> }</li>
              }
            </ul>
          } @else if (value === 'PARTIAL_EF09_PENDING') {
            <p class="detail">Registro anterior a la actualización de flujos financieros: se calculó sin préstamos recibidos ni cobros. Vuelve a consultarlo para ver la cobertura actual.</p>
          } @else {
            <p class="detail">El servidor no indicó el motivo concreto de la cobertura parcial.</p>
          }
        </section>
      }
    }
    @if (structural()) {
      <section class="warn structural" role="note" data-testid="warning-structural" aria-label="Aviso estructural">
        <span class="tag">Aviso estructural</span>
        <ul>
          @for (item of structuralWarnings() ?? []; track item.code) {
            <li>{{ structuralText(item) }}</li>
          }
        </ul>
      </section>
    }
    @if (data()) {
      <section class="warn data" role="alert" data-testid="warning-data" aria-label="Aviso de datos">
        <span class="tag">Aviso de datos</span>
        @if (hasUnassigned()) {
          <p><strong>{{ dataText() }}</strong></p>
          @if (unassigned(); as u) {
            @if (u.inflows != null || u.outflows != null) {
              <p class="detail">Entradas {{ money(abs(u.inflows)) }} · salidas {{ money(abs(u.outflows)) }}. No se imputan a ninguna cuenta ni suman en los saldos.</p>
            }
          }
          @if (showLink()) {
            <a [routerLink]="dataQualityLink()" data-testid="warning-data-link">Ver calidad de datos</a>
          }
        }
      </section>
    }
    @if (informative().length) {
      <section class="warn informative" role="note" data-testid="warning-informative" aria-label="Avisos informativos">
        <span class="tag">Informativo</span>
        <ul>
          @for (item of informative(); track item.code) {
            <li [attr.data-testid]="'informative-' + item.code">{{ dataWarning(item) }}</li>
          }
        </ul>
      </section>
    }
  `
})
export class LiquidityWarningsComponent {
  readonly completeness = input<string | null>(null);
  readonly limitations = input<LiquidityWarning[], LiquidityWarning[] | null | undefined>([], { transform: (v) => v ?? [] });
  readonly structuralWarnings = input<LiquidityWarning[] | null>(null);
  readonly dataWarnings = input<LiquidityWarning[] | null>(null);
  readonly unassigned = input<UnassignedView | null>(null);
  readonly showLink = input(true);

  private readonly accountStore = inject(AccountStore);
  protected readonly dataQualityLink = computed(() => ['/app/accounts', this.accountStore.selectedAccountId() ?? '', 'liquidity', 'data-quality']);
  protected readonly complete = computed(() => isComplete(this.completeness()));
  protected readonly coverageText = computed(() => completenessLabel(this.completeness()));
  protected readonly structural = computed(() => hasStructuralWarning(this.structuralWarnings()));
  /** Avisos de datos «accionables»: movimientos sin cuenta (conteo > 0 o código UNASSIGNED_MOVEMENTS). */
  protected readonly hasUnassigned = computed(() => (this.unassigned()?.count ?? 0) > 0 || (this.dataWarnings() ?? []).some((w) => w.code === 'UNASSIGNED_MOVEMENTS'));
  protected readonly data = computed(() => hasDataWarning(this.unassigned(), (this.dataWarnings() ?? []).filter((w) => w.code === 'UNASSIGNED_MOVEMENTS')));
  /** Avisos de datos informativos (p. ej. movimientos históricos sin efecto de caja): no degradan la cobertura. */
  protected readonly informative = computed(() => (this.dataWarnings() ?? []).filter((w) => w.code !== 'UNASSIGNED_MOVEMENTS'));
  protected readonly dataText = computed(() => {
    const u = this.unassigned();

    return (u?.count ?? 0) > 0 ? unassignedText(u) : 'Hay movimientos sin cuenta asignada.';
  });
  protected readonly limitation = limitationText;
  protected readonly structuralText = structuralWarningText;
  protected readonly dataWarning = dataWarningText;
  protected readonly detail = limitationDetail;

  protected money(value: number | null | undefined): string {
    return copText(value ?? 0);
  }

  protected abs(value: number | null | undefined): number {
    return Math.abs(value ?? 0);
  }
}
