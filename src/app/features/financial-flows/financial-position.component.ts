import { Component, input } from '@angular/core';

import { FinancialPositionView } from '../../core/financial-flows/financial-flows.models';
import {
  NET_WORTH_SCOPE_LABEL,
  OTHER_ASSETS_PENDING_TEXT,
  OTHER_LIABILITIES_BASIS_NOTE,
  OTHER_LIABILITIES_PENDING_TEXT,
  TOTAL_NET_WORTH_PENDING_TEXT,
  coverageLabel,
  copText
} from '../../core/financial-flows/financial-flows.utils';
import { cardLiabilityBasisLabel } from '../../core/cards/cards.utils';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';
import { FlowNoticesComponent } from './flow-notices.component';

/** Posición financiera a una fecha: composición + `otherAssets`/`otherLiabilities` «pendiente de registrar activos». */
@Component({
  selector: 'ef-financial-position',
  standalone: true,
  imports: [FlowNoticesComponent],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="fp-title" data-testid="financial-position">
      <h2 id="fp-title">Posición financiera</h2>
      @if (error()) {
        <p class="error" role="alert" data-testid="position-error">{{ error() }}</p>
      } @else if (loading()) {
        <p class="meta" role="status" aria-live="polite">Cargando posición financiera…</p>
      } @else if (data(); as p) {
        <p class="meta">{{ scope }} al cierre de <strong>{{ p.asOf }}</strong>: liquidez + por cobrar − deudas − tarjetas. Los activos no financieros se ven en Patrimonio.</p>
        <ef-flow-notices [completeness]="p.completeness" [limitations]="p.limitations" [structuralWarnings]="p.structuralWarnings" [dataWarnings]="p.dataWarnings" />
        <dl class="summary" data-testid="position-components">
          <div class="figure"><dt>Liquidez</dt><dd data-testid="pos-liquidity">{{ money(p.components.liquidity) }}</dd></div>
          <div class="figure"><dt>Por cobrar (capital)</dt><dd data-testid="pos-receivables">{{ money(p.components.receivablesPrincipal) }}</dd></div>
          <div class="figure liability"><dt>Deudas (capital pendiente)</dt><dd data-testid="pos-debts">{{ money(p.components.debtsPrincipal) }}</dd></div>
          <div class="figure liability"><dt>Deuda de tarjetas</dt><dd data-testid="pos-cards">{{ money(p.components.cardLiabilities) }}</dd>@if (basisLabel(p.cardLiabilityBasis); as basis) { <small data-testid="pos-cards-basis">{{ basis }}.</small> }</div>
          <div class="figure net"><dt>{{ scope }} neto</dt><dd data-testid="pos-net" [class.neg]="(p.financialNetPosition ?? 0) < 0">{{ p.financialNetPosition === null ? 'No calculable' : money(p.financialNetPosition) }}</dd></div>
        </dl>
        @if (p.reconciliationToLiquidity; as b) {
          <section class="stack" aria-labelledby="fp-bridge-title" data-testid="position-bridge">
            <h3 id="fp-bridge-title">Puente con Liquidez</h3>
            <p class="meta">Liquidez neta (liquidez − tarjetas) + por cobrar − deudas = {{ scope }}.</p>
            <dl class="summary">
              <div class="figure"><dt>Liquidez</dt><dd data-testid="bridge-liquidity">{{ val(b.liquidity) }}</dd></div>
              <div class="figure liability"><dt>Tarjetas</dt><dd data-testid="bridge-cards">{{ val(b.cardLiabilities) }}</dd></div>
              <div class="figure"><dt>Liquidez neta (liquidez − tarjetas)</dt><dd data-testid="bridge-liquid-net">{{ val(b.liquidNetPosition) }}</dd></div>
              <div class="figure"><dt>+ Por cobrar</dt><dd data-testid="bridge-receivables">{{ val(b.receivablesPrincipal) }}</dd></div>
              <div class="figure liability"><dt>− Deudas</dt><dd data-testid="bridge-debts">{{ val(b.debtsPrincipal) }}</dd></div>
              <div class="figure net"><dt>= {{ scope }}</dt><dd data-testid="bridge-net">{{ val(b.financialNetPosition) }}</dd></div>
            </dl>
          </section>
        }
        <ul class="hint" data-testid="position-pending">
          <li data-testid="pos-other-assets">{{ p.components.otherAssets === null ? otherAssetsPending : 'Otros activos: ' + money(p.components.otherAssets) }}</li>
          <li data-testid="pos-other-liabilities">{{ p.components.otherLiabilities === null ? otherLiabilitiesPending : 'Otros pasivos: ' + money(p.components.otherLiabilities) + (p.components.otherLiabilitiesBasis ? ' ' + otherBasisNote : '') }}</li>
          <li data-testid="pos-total-networth">{{ p.totalNetWorth === null ? totalPending : 'Patrimonio total: ' + money(p.totalNetWorth) }}</li>
        </ul>
        @if (p.coverage; as c) {
          <p class="hint" data-testid="position-coverage">Cobertura: liquidez {{ cov(c.liquidity) }}@if (c.liquidityFrom) { (desde {{ c.liquidityFrom }}) }; deudas {{ cov(c.debts) }}; por cobrar {{ cov(c.receivables) }}.</p>
        }
      }
    </section>
  `
})
export class FinancialPositionComponent {
  readonly data = input<FinancialPositionView | null>(null);
  readonly loading = input(false);
  readonly error = input<string | null>(null);

  protected readonly scope = NET_WORTH_SCOPE_LABEL;
  protected readonly otherAssetsPending = OTHER_ASSETS_PENDING_TEXT;
  protected readonly otherLiabilitiesPending = OTHER_LIABILITIES_PENDING_TEXT;
  protected readonly otherBasisNote = OTHER_LIABILITIES_BASIS_NOTE;
  protected readonly totalPending = TOTAL_NET_WORTH_PENDING_TEXT;
  protected readonly money = copText;
  protected readonly basisLabel = cardLiabilityBasisLabel;
  protected val(v: number | null): string {
    return v === null ? 'No calculable' : copText(v);
  }
  protected readonly cov = coverageLabel;
}
