import { Component, computed, input } from '@angular/core';

import { LiquidityWarning } from '../../core/liquidity/liquidity.models';
import { completenessLabel, dataWarningText, isComplete, limitationDetail, limitationText, structuralWarningText } from '../../core/financial-flows/financial-flows.utils';

/**
 * Avisos de EF-09. Tres bloques distintos que nunca se sustituyen entre sí: (a) estructural (lo que el modelo no cubre por diseño,
 * siempre en patrimonio FINANCIERO), (b) cobertura (`completeness` + `limitations[]`: saldos parciales NO se presentan como completos) y
 * (c) avisos de datos informativos.
 */
@Component({
  selector: 'ef-flow-notices',
  standalone: true,
  styles: `
    :host { display: grid; gap: 0.5rem; }
    .notice-box { margin: 0; border-radius: 8px; padding: 0.6rem 0.75rem; display: grid; gap: 0.25rem; }
    .notice-box p, .notice-box ul { margin: 0; }
    .notice-box ul { padding-left: 1.1rem; display: grid; gap: 0.2rem; }
    .structural { border: 1px solid var(--color-info-text); background: var(--color-info-bg); color: var(--color-info-text); }
    .coverage-partial { border: 1px solid var(--color-warning-border); background: var(--color-warning-bg); color: var(--color-warning-text); }
    .coverage-complete { border: 1px solid var(--color-success-border); background: var(--color-success-bg); color: var(--color-success-text); }
    .data { border: 1px solid var(--color-border); background: var(--color-bg-panel); color: var(--color-text-secondary); }
    .tag { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; }
    .detail { font-size: 0.85rem; }
  `,
  template: `
    @if (completeness(); as value) {
      @if (complete()) {
        <section class="notice-box coverage-complete" role="status" data-testid="notice-coverage-complete" aria-label="Cobertura de los datos">
          <span class="tag">{{ label() }}</span>
          <p>Todas las cuentas financieras tienen apertura y no hay movimientos de financiación o cobro sin fecha, medio o cuenta.</p>
        </section>
      } @else {
        <section class="notice-box coverage-partial" role="note" data-testid="notice-coverage-partial" aria-label="Cobertura de los datos">
          <span class="tag">{{ label() }}</span>
          <p><strong>Los saldos y flujos de caja no se pueden declarar completos.</strong></p>
          @if (limitations().length) {
            <ul data-testid="notice-limitations">
              @for (item of limitations(); track item.code) {
                <li [attr.data-testid]="'limitation-' + item.code">{{ text(item) }} @if (detail(item); as d) { <span class="detail">({{ d }})</span> }</li>
              }
            </ul>
          } @else {
            <p class="detail">El servidor no indicó el motivo concreto de la cobertura parcial.</p>
          }
        </section>
      }
    }
    @if (structuralWarnings().length) {
      <section class="notice-box structural" role="note" data-testid="notice-structural" aria-label="Aviso estructural">
        <span class="tag">Aviso estructural · patrimonio financiero</span>
        <ul>
          @for (item of structuralWarnings(); track item.code) {
            <li [attr.data-testid]="'structural-' + item.code">{{ structuralText(item) }}</li>
          }
        </ul>
      </section>
    }
    @if (dataWarnings().length) {
      <section class="notice-box data" role="note" data-testid="notice-data" aria-label="Avisos de datos">
        <span class="tag">Aviso de datos</span>
        <ul>
          @for (item of dataWarnings(); track item.code) {
            <li [attr.data-testid]="'data-' + item.code">{{ dataText(item) }} @if (detail(item); as d) { <span class="detail">({{ d }})</span> }</li>
          }
        </ul>
      </section>
    }
  `
})
export class FlowNoticesComponent {
  readonly completeness = input<string | null>(null);
  readonly limitations = input<LiquidityWarning[], LiquidityWarning[] | null | undefined>([], { transform: (v) => v ?? [] });
  readonly structuralWarnings = input<LiquidityWarning[], LiquidityWarning[] | null | undefined>([], { transform: (v) => v ?? [] });
  readonly dataWarnings = input<LiquidityWarning[], LiquidityWarning[] | null | undefined>([], { transform: (v) => v ?? [] });

  protected readonly complete = computed(() => isComplete(this.completeness()));
  protected readonly label = computed(() => completenessLabel(this.completeness()));
  protected readonly text = limitationText;
  protected readonly structuralText = structuralWarningText;
  protected readonly dataText = dataWarningText;
  protected readonly detail = limitationDetail;
}
