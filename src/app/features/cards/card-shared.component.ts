import { Component, computed, input } from '@angular/core';

import { BASIS_LEGEND, PAYMENT_APPLICATION_NOTE, basisLabel, cardLiabilityBasisLabel, paymentApplicationLabel } from '../../core/cards/cards.utils';

/** Insignia del origen de una cifra: Calculado / Declarado / Estimado (o «No estimable» para fechas). Nunca se omite junto a una cifra. */
@Component({
  selector: 'ef-basis',
  standalone: true,
  styles: `
    .basis { display: inline-block; border-radius: 4px; padding: 0 0.4rem; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; border: 1px solid var(--color-border); vertical-align: middle; margin-left: 0.3rem; }
    .DECLARED { background: var(--color-success-bg); color: var(--color-success-text); border-color: var(--color-success-border); }
    .CALCULATED { background: var(--color-info-bg); color: var(--color-info-text); }
    .ESTIMATED, .NOT_ESTIMABLE { background: var(--color-warning-bg); color: var(--color-warning-text); border-color: var(--color-warning-border); }
  `,
  template: `<span class="basis" [class]="'basis ' + (value() ?? 'UNKNOWN')" data-testid="basis-badge" [attr.data-basis]="value() ?? 'UNKNOWN'" [attr.title]="title()">{{ label() }}</span>`
})
export class BasisBadgeComponent {
  readonly value = input<string | null | undefined>(null, { alias: 'basis' });
  protected readonly label = computed(() => basisLabel(this.value()));
  protected readonly title = computed(() => `Origen de la cifra: ${this.label()}`);
}

/** Leyenda de las insignias, rótulo de la aplicación estimada de pagos y de la base del pasivo de tarjeta. */
@Component({
  selector: 'ef-card-legend',
  standalone: true,
  styles: `
    :host { display: block; }
    .legend { margin: 0; border: 1px solid var(--color-border); border-radius: 8px; padding: 0.5rem 0.75rem; background: var(--color-bg-panel); font-size: 0.85rem; color: var(--color-text-secondary); display: grid; gap: 0.25rem; }
    .legend p { margin: 0; }
  `,
  template: `
    <section class="legend" aria-label="Cómo leer las cifras" data-testid="card-legend">
      <p data-testid="legend-basis"><strong>Origen de las cifras.</strong> {{ legend }}</p>
      @if (paymentApplication()) {
        <p data-testid="legend-fifo"><strong>{{ fifoLabel() }}.</strong> {{ note }}</p>
      }
      @if (liabilityText(); as text) {
        <p data-testid="legend-liability-basis">{{ text }}.</p>
      }
    </section>
  `
})
export class CardLegendComponent {
  readonly paymentApplication = input<string | null | undefined>(null);
  readonly cardLiabilityBasis = input<string | null | undefined>(null);
  protected readonly legend = BASIS_LEGEND;
  protected readonly note = PAYMENT_APPLICATION_NOTE;
  protected readonly fifoLabel = computed(() => paymentApplicationLabel(this.paymentApplication()));
  protected readonly liabilityText = computed(() => cardLiabilityBasisLabel(this.cardLiabilityBasis()));
}
