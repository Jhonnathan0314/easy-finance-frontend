import { Component, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { take } from 'rxjs';
import { AccountStore } from '../../core/state/account.store';
import { SimpleCardsApiService } from '../../core/cards/simple-cards-api.service';
import { SimpleCard } from '../../core/cards/simple-cards.models';
import { DateEsPipe, MoneyPipe } from '../../shared/format/format.pipes';

@Component({ selector: 'ef-simple-card-detail', standalone: true, imports: [RouterLink, DateEsPipe, MoneyPipe], template: `
  <section class="page-shell" data-testid="simple-card-detail">
    <a class="meta" [routerLink]="['/app/accounts', accountId(), 'cards']">← Tarjetas</a>
    @if (loading()) { <p role="status">Cargando tarjeta…</p> }
    @if (error()) { <p class="error" role="alert">No fue posible consultar la tarjeta.</p> }
    @if (!loading() && !error() && card(); as c) { <h1 class="page-title">{{ c.name }}</h1><p class="page-subtitle">{{ c.ownerName || 'Titular no configurado' }} · Resumen y consumos existentes</p>
      <dl class="summary"><div class="figure"><dt>Deuda total</dt><dd>{{ c.debtTotal | money }}</dd></div><div class="figure"><dt>Cupo total</dt><dd>{{ c.creditLimit == null ? 'Sin configurar' : (c.creditLimit | money) }}</dd></div><div class="figure"><dt>Cupo disponible</dt><dd>{{ c.creditLimit == null ? 'Sin configurar' : ((c.creditLimit - c.debtTotal) | money) }}</dd></div><div class="figure"><dt>Dinero reservado</dt><dd>{{ c.reserved | money }}</dd></div><div class="figure"><dt>Pendiente por reservar</dt><dd>{{ c.pendingToReserve | money }}</dd></div><div class="figure"><dt>Próximo pago exigible</dt><dd>{{ c.nextPayment == null ? 'Sin configurar' : (c.nextPayment | money) }} @if (c.nextPaymentDate) { · {{ c.nextPaymentDate | dateEs }} }</dd></div><div class="figure"><dt>Pago del ciclo abierto</dt><dd>{{ c.openCyclePayment == null ? 'Sin configurar' : (c.openCyclePayment | money) }} @if (c.paymentDate) { · {{ c.paymentDate | dateEs }} }</dd></div><div class="figure"><dt>Próximo corte</dt><dd>{{ c.nextCut ? (c.nextCut | dateEs) : 'Sin configurar' }}</dd></div><div class="figure"><dt>Fecha de pago</dt><dd>{{ c.paymentDate ? (c.paymentDate | dateEs) : 'Sin configurar' }}</dd></div></dl>
      <section class="panel"><h2>Consumos</h2>@for (item of c.consumptions; track item.expenseId) { <p><strong>{{ item.description }}</strong> · {{ item.amount | money }} · {{ stateText(item.paymentState) }} @if (item.installment) { · capital pendiente {{ item.capitalPending | money }}, próxima cuota {{ item.nextInstallment | money }} }</p> }</section>
    } @else { <p role="status">Cargando tarjeta…</p> }
  </section>` })
export class SimpleCardDetailComponent {
  private readonly api = inject(SimpleCardsApiService); private readonly route = inject(ActivatedRoute); private readonly account = inject(AccountStore);
  readonly accountId = () => this.account.selectedAccountId() ?? 0; readonly card = signal<SimpleCard | null>(null); readonly loading = signal(false); readonly error = signal(false);
  stateText(state: string): string { return ({ PENDING: 'Pendiente', IN_POCKET: 'En bolsillo', IN_BOLSILLO: 'En bolsillo', PAID: 'Pagado' } as Record<string, string>)[state] ?? state; }
  constructor() { effect(() => { const id = this.accountId(); if (!id) return; this.loading.set(true); this.error.set(false); this.api.overview(id).pipe(take(1)).subscribe({ next: v => { this.card.set(v.cards.find(c => c.paymentMethodId === Number(this.route.snapshot.paramMap.get('paymentMethodId'))) ?? null); this.loading.set(false); }, error: () => { this.card.set(null); this.error.set(true); this.loading.set(false); } }); }); }
}
