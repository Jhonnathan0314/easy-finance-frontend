import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, take } from 'rxjs';

import { CardsApiService } from '../../core/cards/cards-api.service';
import { cardErrorMessage } from '../../core/cards/cards-errors';
import { BillingPeriodsView, CardSummaryView } from '../../core/cards/cards.models';
import { CardsStore } from '../../core/cards/cards.store';
import { amountText, cardArtFor, dateValueText, minimumText, overdueKindLabel, overdueKindText, periodStatusLabel } from '../../core/cards/cards.utils';
import { AccountStore } from '../../core/state/account.store';
import { CardLegendComponent, BasisBadgeComponent } from './card-shared.component';
import { CardMovementsComponent } from './card-movements.component';
import { CardOpeningComponent } from './card-opening.component';
import { CardPeriodsComponent } from './card-periods.component';
import { CardStatementsComponent } from './card-statements.component';
import { CardTermsComponent } from './card-terms.component';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';
import { LiquidityWarningsComponent } from '../liquidity/liquidity-warnings.component';
import { HelpButtonComponent } from '../../shared/dialog/help-button.component';
import { DateEsPipe } from '../../shared/format/format.pipes';

/** EF-11: detalle de una tarjeta: magnitudes separadas, cupo, períodos, condiciones, apertura, extractos con conciliación y movimientos. */
@Component({
  selector: 'ef-card-detail',
  standalone: true,
  imports: [HelpButtonComponent, DateEsPipe, RouterLink, BasisBadgeComponent, CardLegendComponent, LiquidityWarningsComponent, CardPeriodsComponent, CardTermsComponent, CardOpeningComponent, CardStatementsComponent, CardMovementsComponent],
  styles: [LIQUIDITY_STYLES, `.detail-title { display: flex; align-items: center; gap: 1rem; } .detail-art { width: 7.5rem; height: auto; border-radius: 0.5rem; box-shadow: 0 1px 5px rgba(0,0,0,.3); flex: none; }`],
  template: `
    <section class="page-shell" aria-labelledby="card-detail-title" data-testid="card-detail">
      <a [routerLink]="['/app/accounts', accountId(), 'cards']" class="meta">← Tarjetas de crédito</a>
      @if (error(); as text) {
        <p class="error" role="alert" data-testid="detail-error">{{ text }}</p>
      } @else if (summary(); as s) {
        <header>
          <div class="detail-title">
            @if (art(s.name); as img) { <img class="detail-art" [src]="img.src" [alt]="img.alt" width="120" height="75" data-testid="detail-art" /> }
            <h1 id="card-detail-title" class="page-title">{{ s.name }}</h1>
          </div>
          <p class="page-subtitle">
            Tarjeta de crédito · {{ store.ownerName(s.ownerParticipantId) }} ·
            @if (s.inactive) { <span class="badge warn" data-testid="detail-inactive">Inactiva</span> } @else { <span class="badge ok">Activa</span> }
          </p>
        </header>
        @if (store.archived()) {
          <p class="notice" role="note" data-testid="detail-archived">La cuenta está archivada: solo puedes consultar la tarjeta.</p>
        } @else if (!canWrite()) {
          <p class="info" role="note" data-testid="detail-readonly">Puedes consultar esta tarjeta. Solo el administrador o su titular pueden modificarla.</p>
        }
        @if (s.inactive) {
          <p class="notice" data-testid="detail-inactive-note">Tarjeta inactiva con deuda residual: sigue contando en el pasivo, la posición y las obligaciones.</p>
        }
        <ef-card-legend [paymentApplication]="s.paymentApplication" [cardLiabilityBasis]="s.cardLiabilityBasis" />
        <ef-liquidity-warnings [completeness]="s.completeness" [limitations]="s.limitations ?? []" [dataWarnings]="s.dataWarnings ?? []" [showLink]="false" />

        <section class="panel stack" aria-labelledby="mag-title" data-testid="magnitudes">
          <h2><span id="mag-title">Cuatro magnitudes distintas</span> <ef-help-button title="Las cuatro magnitudes de la tarjeta" message="No son lo mismo:\n• Saldo total: toda la deuda con el banco.\n• Pago mínimo: solo lo declara el banco.\n• Pago total facturado: el que evita intereses.\n• Saldo pendiente: lo que falta por pagar de lo facturado." /></h2>
          <dl class="summary">
            <div class="figure" data-testid="mag-total-balance"><dt>Saldo total <ef-basis [basis]="s.totalBalance?.basis ?? 'ESTIMATED'" /></dt><dd>{{ money(s.totalBalance?.amount) }}</dd><small>Deuda total con el banco (revolvente + capital de cuotas).</small></div>
            <div class="figure" data-testid="mag-minimum"><dt>Pago mínimo <ef-basis basis="DECLARED" /></dt><dd data-testid="detail-minimum">{{ minimum(obligation()?.minimumKnown, obligation()?.minimumPayment) }}</dd><small>Solo lo declara el banco en el extracto; nunca se calcula.</small></div>
            <div class="figure" data-testid="mag-total-due"><dt>Pago total facturado <ef-basis [basis]="obligation()?.totalDueBasis ?? 'ESTIMATED'" /></dt><dd>{{ money(obligation()?.totalDue) }}</dd><small>Excluye capital diferido aún no facturado.</small></div>
            <div class="figure" data-testid="mag-pending"><dt>Saldo pendiente <ef-basis basis="ESTIMATED" /></dt><dd>{{ money(obligation()?.pending) }}</dd><small>Pago total facturado − pagos aplicados.</small></div>
          </dl>
          <p>
            Facturado <strong data-testid="detail-billed">{{ money(s.billed?.amount) }}</strong> <ef-basis [basis]="s.billed?.basis ?? 'ESTIMATED'" /> ·
            Por facturar <strong data-testid="detail-unbilled">{{ money(s.unbilled?.amount) }}</strong> <ef-basis [basis]="s.unbilled?.basis ?? 'CALCULATED'" />
          </p>
          <p>
            Próximo corte <strong data-testid="detail-next-cut">{{ dateText(s.nextCut) }}</strong> <ef-basis [basis]="s.nextCut?.basis" /> ·
            Próximo pago <strong data-testid="detail-next-due">{{ dateText(s.nextDue) }}</strong> <ef-basis [basis]="s.nextDue?.basis" />
          </p>
          <p>
            Estado: <span class="badge" [class.bad]="s.periodStatus === 'OVERDUE'" data-testid="detail-status">{{ status(s.periodStatus) }}</span>
            @if (overdueLabel(s.overdueKind); as label) { <span class="badge warn" data-testid="detail-overdue-kind">{{ label }}</span> }
          </p>
          @if (overdueText(s.overdueKind); as text) { <p class="notice" data-testid="detail-overdue-text">{{ text }}</p> }
        </section>

        <section class="panel stack" aria-labelledby="limit-title" data-testid="limit-panel">
          <h2 id="limit-title">Cupo</h2>
          <dl class="summary">
            <div class="figure"><dt>Cupo declarado <ef-basis [basis]="s.limit?.basis ?? 'DECLARED'" /></dt><dd data-testid="detail-limit">{{ s.limit?.amount != null ? money(s.limit?.amount) : 'No declarado' }}</dd>@if (s.limit?.effectiveFrom) { <small>Vigente desde {{ s.limit?.effectiveFrom }}</small> }</div>
            <div class="figure"><dt>Utilizado estimado <ef-basis [basis]="s.used?.basis ?? 'ESTIMATED'" /></dt><dd data-testid="detail-used">{{ money(s.used?.amount) }}</dd></div>
            <div class="figure"><dt>Disponible <ef-basis [basis]="s.available?.basis ?? 'ESTIMATED'" /></dt><dd data-testid="detail-available" [class.neg]="s.available?.overLimit">{{ s.available?.amount != null ? money(s.available?.amount) : 'No calculable' }}</dd>
              @if (s.available?.overLimit) { <small data-testid="detail-over-limit">El utilizado estimado supera el cupo declarado.</small> }</div>
          </dl>
          @if (s.used?.components; as c) {
            <p data-testid="used-components">
              Componentes del utilizado: deuda de tarjeta (sin cuotas) <strong>{{ money(c.revolvingLiability) }}</strong> <ef-basis basis="CALCULATED" /> +
              capital pendiente de compras a cuotas <strong>{{ money(c.installmentCapital) }}</strong> <ef-basis basis="CALCULATED" />
              @if (c.installmentDebtIds?.length) { <span class="hint"> (deudas {{ c.installmentDebtIds?.join(', ') }})</span> }.
            </p>
          }
          @if (s.declared; as d) {
            <p class="info" data-testid="declared-usage">
              Declarado por el banco en el extracto #{{ d.statementId }} (corte {{ d.cutDate | dateEs }}) <ef-basis basis="DECLARED" />: cupo {{ money(d.limit) }}, utilizado {{ money(d.used) }}, disponible {{ money(d.available) }}.
              Se muestra aparte: no se mezcla con lo estimado.
            </p>
          }
        </section>

        <section class="panel stack" aria-labelledby="pay-title" data-testid="payment-link">
          <h2 id="pay-title">Pagar el extracto</h2>
          <p>El pago de la tarjeta se registra en Cuentas financieras como una transferencia de tipo «Pago de tarjeta» hacia esta tarjeta; es la única fuente de caja y de reducción de la deuda. Desde Tarjetas de crédito no se crean pagos.</p>
          <a class="button btn-info" [routerLink]="['/app/accounts', accountId(), 'liquidity', 'transfers']" data-testid="payment-transfers-link">Ir a transferencias (pago de tarjeta)</a>
        </section>

        <ef-card-periods [view]="periods()" />
        <ef-card-terms [accountId]="accountId()" [financialAccountId]="faId()" [canWrite]="canWrite()" (changed)="reload()" />
        <ef-card-opening [accountId]="accountId()" [financialAccountId]="faId()" [canWrite]="canWrite()" (changed)="reload()" />
        <ef-card-statements [accountId]="accountId()" [financialAccountId]="faId()" [canWrite]="canWrite()" [refreshKey]="refreshKey()" (changed)="reload()" />
        <ef-card-movements [accountId]="accountId()" [financialAccountId]="faId()" [canWrite]="canWrite()" (changed)="onMovementsChanged()" />
      } @else {
        <p class="meta" role="status" data-testid="detail-loading">Cargando tarjeta…</p>
      }
    </section>
  `
})
export class CardDetailComponent {
  private readonly api = inject(CardsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly accountStore = inject(AccountStore);
  protected readonly store = inject(CardsStore);

  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly faId = signal(Number(this.route.snapshot.paramMap.get('financialAccountId')));
  readonly summary = signal<CardSummaryView | null>(null);
  readonly periods = signal<BillingPeriodsView | null>(null);
  readonly error = signal<string | null>(null);
  readonly refreshKey = signal(0);
  readonly obligation = computed(() => this.summary()?.nextObligation ?? null);
  readonly canWrite = computed(() => this.store.canWrite(this.summary()));
  protected readonly money = amountText;
  protected readonly art = cardArtFor;
  protected readonly dateText = dateValueText;
  protected readonly minimum = minimumText;
  protected readonly status = (value: string | undefined) => periodStatusLabel(value);
  protected readonly overdueLabel = overdueKindLabel;
  protected readonly overdueText = overdueKindText;

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => {
          this.store.loadSupport(id).pipe(take(1)).subscribe();
          this.reload();
        });
      }
    });
  }

  reload(): void {
    const account = this.accountId();
    if (!account) {
      return;
    }
    this.error.set(null);
    forkJoin([this.api.summary(account, this.faId()), this.api.billingPeriods(account, this.faId())]).pipe(take(1)).subscribe({
      next: ([summary, periods]) => {
        this.summary.set(summary);
        this.periods.set(periods);
      },
      error: (error: unknown) => {
        this.summary.set(null);
        this.error.set(cardErrorMessage(error));
      }
    });
  }

  onMovementsChanged(): void {
    this.refreshKey.update((v) => v + 1);
    this.reload();
  }
}
