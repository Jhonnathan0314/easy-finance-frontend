import { Component, computed, effect, inject, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { cardErrorMessage } from '../../core/cards/cards-errors';
import { CardsStore } from '../../core/cards/cards.store';
import { amountText, dateValueText, cardArtFor, minimumText, openingStatusLabel, overdueKindLabel, overdueKindText, periodStatusLabel } from '../../core/cards/cards.utils';
import { AccountStore } from '../../core/state/account.store';
import { BasisBadgeComponent, CardLegendComponent } from './card-shared.component';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';
import { LiquidityWarningsComponent } from '../liquidity/liquidity-warnings.component';

/** EF-11: vista general de tarjetas: cupo declarado, utilizado estimado, disponible, próximo corte y pago con su origen, estado y vencimiento. */
@Component({
  selector: 'ef-cards-page',
  standalone: true,
  imports: [RouterLink, BasisBadgeComponent, CardLegendComponent, LiquidityWarningsComponent],
  styles: [LIQUIDITY_STYLES, `.cards { display: grid; gap: 1rem; } .card-art { width: 5.5rem; height: auto; border-radius: 0.4rem; box-shadow: 0 1px 4px rgba(0,0,0,.25); flex: none; } .card-title { display: flex; align-items: center; gap: 0.75rem; min-width: 0; } .card-head { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; justify-content: space-between; }`],
  template: `
    <section class="page-shell" aria-labelledby="cards-title" data-testid="cards-page">
      <header>
        <h1 id="cards-title" class="page-title">Tarjetas de crédito</h1>
        <p class="page-subtitle">Cupo, cortes, pagos y extractos. Lo calculado, lo declarado y lo estimado se muestran siempre por separado.</p>
      </header>

      @if (store.archived()) {
        <p class="notice" role="note" data-testid="cards-archived">La cuenta está archivada: solo puedes consultar las tarjetas.</p>
      }
      @if (error(); as text) {
        <p class="error" role="alert" data-testid="cards-error">{{ text }}</p>
      } @else if (store.isLoading() && !store.overview()) {
        <p class="meta" role="status" data-testid="cards-loading">Cargando tarjetas…</p>
      } @else if (store.overview(); as view) {
        <ef-card-legend [paymentApplication]="view.paymentApplication" [cardLiabilityBasis]="view.cardLiabilityBasis" />
        @if (view.cards.length === 0) {
          <section class="panel stack" data-testid="cards-empty">
            <h2>Aún no hay tarjetas configuradas</h2>
            <p>
              Para ver cupo, cortes y pagos primero necesitas una cuenta financiera de tipo <strong>Tarjeta de crédito</strong> con su saldo de apertura (en Cuentas financieras) y,
              después, sus condiciones declaradas (cupo, día de corte y de pago). Sin esa configuración no se muestra ninguna cifra: no se inventan.
            </p>
            <a class="button btn-info" [routerLink]="['/app/accounts', accountId(), 'liquidity', 'accounts']" data-testid="cards-go-liquidity">Ir a cuentas financieras</a>
          </section>
        } @else {
          <dl class="summary" data-testid="cards-totals">
            <div class="figure liability">
              <dt>Deuda total de tarjetas <ef-basis basis="CALCULATED" /></dt>
              <dd data-testid="total-liability">{{ money(view.totalLiability) }}</dd>
              <small>Sin el capital de compras a cuotas (vive en Deudas).</small>
            </div>
            <div class="figure">
              <dt>Utilizado estimado de cupos <ef-basis basis="ESTIMATED" /></dt>
              <dd data-testid="total-used">{{ money(view.totalUsed) }}</dd>
              <small>Deuda de tarjeta más capital pendiente de cuotas.</small>
            </div>
          </dl>
          <ef-liquidity-warnings [dataWarnings]="view.dataWarnings ?? []" [showLink]="false" />
          <div class="cards">
            @for (card of view.cards; track card.financialAccountId) {
              <article class="panel stack" [attr.aria-labelledby]="'card-' + card.financialAccountId" [attr.data-testid]="'card-' + card.financialAccountId">
                <div class="card-head">
                  <div class="card-title">
                    @if (art(card.name); as img) { <img class="card-art" [src]="img.src" [alt]="img.alt" width="88" height="55" loading="lazy" [attr.data-testid]="'card-art-' + card.financialAccountId" /> }
                    <h2 [id]="'card-' + card.financialAccountId">{{ card.name }}</h2>
                  </div>
                  <span>
                    @if (card.inactive) { <span class="badge warn" data-testid="card-inactive">Inactiva</span> } @else { <span class="badge ok">Activa</span> }
                    <span class="badge muted">{{ store.ownerName(card.ownerParticipantId) }}</span>
                  </span>
                </div>
                @if (card.inactive) {
                  <p class="notice" data-testid="inactive-note">Tarjeta inactiva con deuda residual: sigue contando en el pasivo, la posición y las obligaciones.</p>
                }
                <dl class="summary">
                  <div class="figure"><dt>Cupo declarado <ef-basis [basis]="card.limit?.basis ?? 'DECLARED'" /></dt><dd data-testid="card-limit">{{ card.limit?.amount != null ? money(card.limit?.amount) : 'No declarado' }}</dd></div>
                  <div class="figure"><dt>Utilizado estimado <ef-basis [basis]="card.used?.basis ?? 'ESTIMATED'" /></dt><dd data-testid="card-used">{{ amount(card.used?.amount) }}</dd></div>
                  <div class="figure"><dt>Disponible <ef-basis [basis]="card.available?.basis ?? 'ESTIMATED'" /></dt>
                    <dd data-testid="card-available" [class.neg]="card.available?.overLimit">{{ card.available?.amount != null ? money(card.available?.amount) : 'No calculable' }}</dd>
                    @if (card.available?.overLimit) { <small data-testid="over-limit">El utilizado estimado supera el cupo declarado.</small> }
                  </div>
                  <div class="figure"><dt>Próximo corte <ef-basis [basis]="card.nextCut?.basis" /></dt><dd data-testid="card-next-cut">{{ dateText(card.nextCut) }}</dd></div>
                  <div class="figure"><dt>Próximo pago <ef-basis [basis]="card.nextDue?.basis" /></dt><dd data-testid="card-next-due">{{ dateText(card.nextDue) }}</dd></div>
                </dl>
                @if (card.nextObligation; as o) {
                  <p data-testid="card-next-obligation">
                    Próxima obligación: pago total facturado <strong>{{ amount(o.totalDue) }}</strong> <ef-basis [basis]="o.totalDueBasis" /> ·
                    pago mínimo <strong data-testid="card-minimum">{{ minimum(o.minimumKnown, o.minimumPayment) }}</strong> <ef-basis basis="DECLARED" /> ·
                    pendiente estimado <strong>{{ amount(o.pending) }}</strong> <ef-basis basis="ESTIMATED" />.
                  </p>
                }
                <p>
                  Estado del período: <span class="badge" [class.bad]="card.periodStatus === 'OVERDUE'" data-testid="card-status">{{ status(card.periodStatus) }}</span>
                  @if (overdueLabel(card.overdueKind); as label) { <span class="badge warn" data-testid="card-overdue-kind">{{ label }}</span> }
                </p>
                @if (overdueText(card.overdueKind); as text) { <p class="hint" data-testid="card-overdue-text">{{ text }}</p> }
                @if (card.openingStatus && card.openingStatus !== 'OK') { <p class="hint" data-testid="card-opening-status">{{ opening(card.openingStatus) }}</p> }
                <ef-liquidity-warnings [completeness]="card.completeness" [limitations]="card.limitations ?? []" [dataWarnings]="card.dataWarnings ?? []" [showLink]="false" />
                <div class="actions">
                  <a class="button btn-info" [routerLink]="['/app/accounts', accountId(), 'cards', card.financialAccountId]" [attr.data-testid]="'card-open-' + card.financialAccountId">Ver detalle de {{ card.name }}</a>
                </div>
              </article>
            }
          </div>
        }
      }
    </section>
  `
})
export class CardsPageComponent {
  protected readonly store = inject(CardsStore);
  private readonly accountStore = inject(AccountStore);

  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly error = computed(() => (this.store.loadError() ? cardErrorMessage(this.store.loadError()) : null));
  protected readonly money = amountText;
  protected readonly amount = amountText;
  protected readonly dateText = dateValueText;
  protected readonly minimum = minimumText;
  protected readonly status = (value: string | undefined) => periodStatusLabel(value);
  protected readonly overdueLabel = overdueKindLabel;
  protected readonly overdueText = overdueKindText;
  protected readonly opening = openingStatusLabel;
  protected readonly art = cardArtFor;

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => {
          this.store.loadOverview(id).pipe(take(1)).subscribe({ error: () => undefined });
          this.store.loadSupport(id).pipe(take(1)).subscribe();
        });
      }
    });
  }
}
