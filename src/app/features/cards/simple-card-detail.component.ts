import { Component, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { take } from 'rxjs';
import { AccountStore } from '../../core/state/account.store';
import { SimpleCardsApiService } from '../../core/cards/simple-cards-api.service';
import { SimpleCard } from '../../core/cards/simple-cards.models';
import { cardArtFor } from '../../core/cards/cards.utils';
import { DateEsPipe, MoneyPipe } from '../../shared/format/format.pipes';

@Component({ selector: 'ef-simple-card-detail', standalone: true, imports: [RouterLink, DateEsPipe, MoneyPipe], styles: [`
  :host { display: block; }
  .detail-header, .detail-header > div, .actions { display: flex; gap: .75rem; }
  .detail-header { align-items: start; justify-content: space-between; }
  .card-art { width: 7.5rem; height: auto; border-radius: .5rem; box-shadow: 0 1px 5px rgba(0,0,0,.3); outline: 1px solid rgba(255,255,255,.18); outline-offset: -1px; flex: none; }
  .detail-header > .card-title { align-items: center; gap: 1rem; } .card-title > div { display: flex; flex-direction: column; gap: .25rem; min-width: 0; }
  .detail-header h1, .detail-header p, .panel h2 { margin: 0; }
  .detail-header p, .meta, .empty-consumptions, .consumption-meta { color: var(--color-text-secondary); }
  .summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .75rem; margin: 0; }
  .figure { min-width: 0; border: 1px solid var(--color-border); border-radius: 8px; background: var(--color-bg-panel); padding: .8rem; }
  .figure dt { color: var(--color-text-secondary); font-size: .85rem; }
  .figure dd { margin: .2rem 0 0; font-size: 1.15rem; font-weight: 700; overflow-wrap: anywhere; }
  .figure.primary { grid-column: span 2; border-color: var(--color-accent); background: var(--color-info-bg); }
  .figure.primary dd { color: var(--color-accent-hover); font-size: 1.5rem; }
  .figure.available dd { color: var(--color-success-text); font-size: 1.3rem; }
  .figure.available.negative dd { color: var(--color-error-text); }
  .figure small { display: block; margin-top: .2rem; color: var(--color-text-secondary); font-size: .78rem; }
  .consumptions { display: grid; gap: .75rem; }
  .consumption { display: grid; gap: .25rem; border-bottom: 1px solid var(--color-border); padding: .25rem 0 .75rem; }
  .consumption:last-child { border-bottom: 0; padding-bottom: 0; }
  .consumption-meta { font-size: .9rem; }
  .empty-consumptions { margin: 0; }
  @media (max-width: 720px) { .detail-header { flex-direction: column; } .summary { grid-template-columns: repeat(2, minmax(0, 1fr)); } .figure.primary { grid-column: span 2; } }
  @media (max-width: 430px) { .summary { grid-template-columns: 1fr; } .figure.primary { grid-column: auto; } }
`], template: `
  <section class="page-shell" data-testid="simple-card-detail">
    <a class="meta" [routerLink]="['/app/accounts', accountId(), 'cards']">← Tarjetas</a>
    @if (loading()) { <p role="status">Cargando tarjeta…</p> }
    @if (error()) { <p class="error" role="alert">No fue posible consultar la tarjeta.</p> }
    @if (!loading() && !error() && card(); as c) { <header class="detail-header"><div class="card-title">@if (art(c.name); as img) { <img class="card-art" [src]="img.src" [alt]="img.alt" width="120" height="75" data-testid="detail-art" /> }<div><h1 class="page-title">{{ c.name }}</h1><p class="page-subtitle">{{ c.ownerName || 'Titular no configurado' }}</p></div></div></header>
      <dl class="summary"><div class="figure primary"><dt>Deuda total</dt><dd>{{ c.debtTotal | money }}</dd></div><div class="figure"><dt>Cupo total</dt><dd>{{ c.creditLimit == null ? 'Sin configurar' : (c.creditLimit | money) }}</dd></div><div class="figure available"><dt>Cupo disponible</dt><dd>{{ c.creditLimit == null ? 'Sin configurar' : ((c.creditLimit - c.debtTotal) | money) }}</dd></div><div class="figure"><dt>Dinero reservado</dt><dd>{{ c.reserved | money }}</dd></div><div class="figure"><dt>Pendiente por reservar</dt><dd>{{ c.pendingToReserve | money }}</dd></div><div class="figure"><dt>Próximo pago exigible</dt><dd>{{ c.nextPayment == null ? 'Sin configurar' : (c.nextPayment | money) }}</dd>@if (c.nextPaymentDate) { <small>{{ c.nextPaymentDate | dateEs }}</small> }</div><div class="figure"><dt>Pago del ciclo abierto</dt><dd>{{ c.openCyclePayment == null ? 'Sin configurar' : (c.openCyclePayment | money) }}</dd>@if (c.paymentDate) { <small>Pago {{ c.paymentDate | dateEs }}</small> }</div><div class="figure"><dt>Próximo corte</dt><dd>{{ c.nextCut ? (c.nextCut | dateEs) : 'Sin configurar' }}</dd></div></dl>
      <section class="panel consumptions"><h2>Consumos</h2>@if (c.consumptions.length === 0) { <p class="empty-consumptions">No hay consumos registrados para esta tarjeta.</p> } @else { @for (item of c.consumptions; track item.expenseId) { <article class="consumption"><strong>{{ item.description }}</strong><span>{{ item.amount | money }} · {{ stateText(item.paymentState) }}</span>@if (item.installment) { <span class="consumption-meta">Capital pendiente {{ item.capitalPending | money }} · próxima cuota {{ item.nextInstallment | money }}</span> }</article> } }</section>
    } @else { <p role="status">Cargando tarjeta…</p> }
  </section>` })
export class SimpleCardDetailComponent {
  private readonly api = inject(SimpleCardsApiService); private readonly route = inject(ActivatedRoute); private readonly account = inject(AccountStore);
  readonly accountId = () => this.account.selectedAccountId() ?? 0; readonly card = signal<SimpleCard | null>(null); protected readonly art = cardArtFor; readonly loading = signal(false); readonly error = signal(false);
  stateText(state: string): string { return ({ PENDING: 'Pendiente', IN_POCKET: 'En bolsillo', IN_BOLSILLO: 'En bolsillo', PAID: 'Pagado' } as Record<string, string>)[state] ?? state; }
  constructor() { effect(() => { const id = this.accountId(); if (!id) return; this.loading.set(true); this.error.set(false); this.api.overview(id).pipe(take(1)).subscribe({ next: v => { this.card.set(v.cards.find(c => c.paymentMethodId === Number(this.route.snapshot.paramMap.get('paymentMethodId'))) ?? null); this.loading.set(false); }, error: () => { this.card.set(null); this.error.set(true); this.loading.set(false); } }); }); }
}
