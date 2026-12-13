import { Component, input } from '@angular/core';

import { cardWarningText } from '../../core/cards/cards-errors';
import { BillingPeriodsView } from '../../core/cards/cards.models';
import { amountText, dateValueText, minimumText, overdueKindLabel, overdueKindText, periodStatusLabel } from '../../core/cards/cards.utils';
import { BasisBadgeComponent } from './card-shared.component';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';
import { LiquidityWarningsComponent } from '../liquidity/liquidity-warnings.component';

/**
 * EF-11: períodos de facturación. Cada período separa cuatro magnitudes distintas: pago total facturado, pago mínimo (SOLO declarado; si no
 * hay, «No declarado», nunca 0), pagos aplicados (estimación FIFO, no confirmada por el banco) y saldo pendiente. Las fechas llevan su origen.
 */
@Component({
  selector: 'ef-card-periods',
  standalone: true,
  imports: [BasisBadgeComponent, LiquidityWarningsComponent],
  styles: [LIQUIDITY_STYLES, `.period { border: 1px solid var(--color-border); border-radius: 8px; padding: 0.75rem; display: grid; gap: 0.5rem; } .period header { display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: space-between; }`],
  template: `
    <section class="panel stack" aria-labelledby="periods-title" data-testid="card-periods">
      <h2 id="periods-title">Períodos de facturación</h2>
      @if (view(); as v) {
        @if (v.openingCarry; as carry) {
          <p class="info" data-testid="opening-carry">
            Facturado antes del primer período modelado: {{ amount(carry.opening) }} <ef-basis [basis]="carry.basis" />; pagos aplicados {{ amount(carry.paymentsApplied) }};
            pendiente <strong>{{ amount(carry.remaining) }}</strong>.
          </p>
        }
        <ef-liquidity-warnings [completeness]="v.completeness" [limitations]="v.limitations ?? []" [dataWarnings]="v.dataWarnings ?? []" [showLink]="false" />
        @if (v.periods.length === 0) {
          <p class="meta" data-testid="periods-empty">Aún no hay períodos: se generan con las condiciones declaradas y los movimientos de la tarjeta.</p>
        }
        @for (p of v.periods; track p.index) {
          <article class="period" [attr.data-testid]="'period-' + p.index">
            <header>
              <h3>Período {{ p.index }} · desde {{ p.periodStart }}</h3>
              <span>
                <span class="badge" [class.bad]="p.status === 'OVERDUE'" [class.ok]="p.status === 'PAID'" data-testid="period-status">{{ status(p.status) }}</span>
                @if (overdueLabel(p.overdueKind); as label) { <span class="badge warn" data-testid="period-overdue-kind">{{ label }}</span> }
              </span>
            </header>
            <p>
              Corte: <strong data-testid="period-cut">{{ dateText(p.cut) }}</strong> <ef-basis [basis]="p.cut.basis" /> ·
              Fecha límite de pago: <strong data-testid="period-due">{{ dateText(p.due) }}</strong> <ef-basis [basis]="p.due.basis" />
            </p>
            @if (overdueText(p.overdueKind); as text) { <p class="notice" data-testid="period-overdue-text">{{ text }}</p> }
            <dl class="summary">
              <div class="figure"><dt>Pago total facturado <ef-basis [basis]="p.totalDueBasis ?? p.basis" /></dt><dd data-testid="period-total-due">{{ amount(p.totalDue) }}</dd></div>
              <div class="figure"><dt>Pago mínimo <ef-basis basis="DECLARED" /></dt><dd data-testid="period-minimum">{{ minimum(p.minimumKnown, p.minimumPayment) }}</dd>
                @if (!p.minimumKnown) { <small>El mínimo solo lo declara el banco: no se calcula.</small> }
              </div>
              <div class="figure"><dt>Pagos aplicados <ef-basis basis="ESTIMATED" /></dt><dd data-testid="period-payments-applied">{{ amount(p.paymentsApplied) }}</dd><small data-testid="period-fifo">{{ fifo }}</small></div>
              <div class="figure"><dt>Saldo pendiente <ef-basis basis="ESTIMATED" /></dt><dd data-testid="period-pending">{{ amount(p.pending) }}</dd></div>
            </dl>
            <p class="hint">
              Saldo anterior sin pagar {{ amount(p.previousUnpaid) }} + cargos {{ amount(p.charges) }} − créditos {{ amount(p.credits) }} · pagos del período {{ amount(p.paymentsInPeriod) }}
              <ef-basis [basis]="p.basis" />
            </p>
            @if (p.declared; as d) {
              <p data-testid="period-declared">
                Extracto declarado #{{ d.statementId }} <ef-basis basis="DECLARED" />: total {{ amount(d.statementTotal) }} · pago total {{ amount(d.paymentTotal) }} ·
                mínimo {{ minimum(d.minimumKnown, d.minimumPayment) }}. No se corrige con lo calculado: la diferencia se concilia.
              </p>
            }
            @if (p.flags?.length) {
              <ul class="hint" data-testid="period-flags">
                @for (flag of p.flags ?? []; track flag) { <li>{{ flagText(flag) }}</li> }
              </ul>
            }
          </article>
        }
      } @else {
        <p class="meta" role="status">Cargando períodos…</p>
      }
    </section>
  `
})
export class CardPeriodsComponent {
  readonly view = input<BillingPeriodsView | null>(null);
  protected readonly fifo = 'Aplicación estimada, no confirmada por el banco';
  protected readonly amount = amountText;
  protected readonly dateText = dateValueText;
  protected readonly minimum = minimumText;
  protected readonly status = periodStatusLabel;
  protected readonly overdueLabel = overdueKindLabel;
  protected readonly overdueText = overdueKindText;
  protected readonly flagText = (flag: string) => cardWarningText(flag);
}
