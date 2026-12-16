import { Component, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { take } from 'rxjs';
import { AccountStore } from '../../core/state/account.store';
import { SimpleCardsApiService } from '../../core/cards/simple-cards-api.service';
import { SimpleCard } from '../../core/cards/simple-cards.models';

@Component({ selector: 'ef-simple-card-detail', standalone: true, imports: [RouterLink], template: `
  <section class="page-shell" data-testid="simple-card-detail">
    <a class="meta" [routerLink]="['/app/accounts', accountId(), 'cards']">← Tarjetas</a>
    @if (card(); as c) { <h1 class="page-title">{{ c.name }}</h1><p class="page-subtitle">Resumen y consumos existentes</p>
      <dl class="summary"><div class="figure"><dt>Deuda total</dt><dd>{{ money(c.debtTotal) }}</dd></div><div class="figure"><dt>Dinero reservado</dt><dd>{{ money(c.reserved) }}</dd></div><div class="figure"><dt>Próximo pago</dt><dd>{{ money(c.nextPayment) }}</dd></div><div class="figure"><dt>Próximo corte</dt><dd>{{ c.nextCut ?? 'Sin configurar' }}</dd></div><div class="figure"><dt>Fecha de pago</dt><dd>{{ c.paymentDate ?? 'Sin configurar' }}</dd></div></dl>
      <section class="panel"><h2>Consumos</h2>@for (item of c.consumptions; track item.expenseId) { <p><strong>{{ item.description }}</strong> · {{ money(item.amount) }} · {{ item.paymentState }} @if (item.installment) { · capital pendiente {{ money(item.capitalPending) }}, próxima cuota {{ money(item.nextInstallment) }} }</p> }</section>
    } @else { <p role="status">Cargando tarjeta…</p> }
  </section>` })
export class SimpleCardDetailComponent {
  private readonly api = inject(SimpleCardsApiService); private readonly route = inject(ActivatedRoute); private readonly account = inject(AccountStore);
  readonly accountId = () => this.account.selectedAccountId() ?? 0; readonly card = signal<SimpleCard | null>(null); readonly money = (v: number) => new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(v);
  constructor() { effect(() => { const id = this.accountId(); if (id) this.api.overview(id).pipe(take(1)).subscribe(v => this.card.set(v.cards.find(c => c.paymentMethodId === Number(this.route.snapshot.paramMap.get('paymentMethodId'))) ?? null)); }); }
}
