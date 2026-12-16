import { Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';
import { AccountStore } from '../../core/state/account.store';
import { SimpleCardsApiService } from '../../core/cards/simple-cards-api.service';
import { SimpleCard, SimpleCardConfiguration } from '../../core/cards/simple-cards.models';

@Component({
  selector: 'ef-simple-cards-page',
  standalone: true,
  imports: [RouterLink],
  styles: [`.cards-grid { display:grid; gap:1rem; } .actions { display:flex; gap:.5rem; flex-wrap:wrap; } label { display:grid; gap:.25rem; }`],
  template: `
    <section class="page-shell" data-testid="simple-cards-page">
      <header><h1 class="page-title">Tarjetas de crédito</h1><p class="page-subtitle">Consulta automática de deuda, cupo y próximos pagos.</p></header>
      @if (loading()) { <p role="status" data-testid="simple-cards-loading">Cargando tarjetas…</p> }
      @if (error()) { <p class="error" role="alert" data-testid="simple-cards-error">No fue posible consultar las tarjetas.</p> }
      @if (!loading() && !error() && cards().length === 0) { <section class="panel"><h2>No hay tarjetas activas</h2><p>Los medios de pago activos de tipo tarjeta aparecerán aquí automáticamente.</p></section> }
      <div class="cards-grid">
        @for (card of cards(); track card.paymentMethodId) {
          <article class="panel stack" [attr.data-testid]="'simple-card-' + card.paymentMethodId">
            <h2>{{ card.name }}</h2><p class="meta">{{ card.ownerParticipantId ? ('Participante ' + card.ownerParticipantId) : 'Compartida' }}</p>
            <dl class="summary">
              <div class="figure"><dt>Deuda total</dt><dd>{{ money(card.debtTotal) }}</dd></div>
              <div class="figure"><dt>Cupo total</dt><dd>{{ card.creditLimit == null ? 'Sin configurar' : money(card.creditLimit) }}</dd></div>
              <div class="figure"><dt>Cupo disponible</dt><dd>{{ card.creditLimit == null ? 'Sin configurar' : money(card.creditLimit - card.debtTotal) }}</dd></div>
              <div class="figure"><dt>Dinero reservado</dt><dd>{{ money(card.reserved) }}</dd></div>
              <div class="figure"><dt>Pendiente por reservar</dt><dd>{{ money(card.pendingToReserve) }}</dd></div>
              <div class="figure"><dt>Próximo pago</dt><dd>{{ money(card.nextPayment) }}</dd></div>
              <div class="figure"><dt>Próximo corte</dt><dd>{{ card.nextCut ?? 'Sin configurar' }}</dd></div>
              <div class="figure"><dt>Fecha de pago</dt><dd>{{ card.paymentDate ?? 'Sin configurar' }}</dd></div>
            </dl>
            <div class="actions"><a class="button btn-info" [routerLink]="['/app/accounts', accountId(), 'cards', card.paymentMethodId]">Ver detalle</a><button class="button" type="button" (click)="editing.set(card)">Configurar</button></div>
          </article>
        }
      </div>
      @if (editing(); as card) {
        <section class="panel stack" data-testid="simple-card-config">
          <h2>Configurar {{ card.name }}</h2>
          <label>Cupo total <input #limit type="number" min="1" [value]="config.creditLimit"></label>
          <label>Día de corte <input #cut type="number" min="1" max="31" [value]="config.cutDay"></label>
          <label>Día de pago <input #payment type="number" min="1" max="31" [value]="config.paymentDay"></label>
          <p class="hint">El ciclo empieza el día de corte y termina el día anterior al siguiente corte.</p>
          <div class="actions"><button class="button btn-success" type="button" (click)="save(card, +limit.value, +cut.value, +payment.value)">Guardar</button><button class="button" type="button" (click)="editing.set(null)">Cancelar</button></div>
        </section>
      }
    </section>
  `
})
export class SimpleCardsPageComponent {
  private readonly api = inject(SimpleCardsApiService);
  private readonly account = inject(AccountStore);
  readonly accountId = () => this.account.selectedAccountId() ?? 0;
  readonly cards = signal<SimpleCard[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly editing = signal<SimpleCard | null>(null);
  config: SimpleCardConfiguration = { creditLimit: 0, cutDay: 15, paymentDay: 2 };
  readonly money = (value: number | null | undefined) => value == null ? 'Sin dato' : new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(value);

  constructor() { effect(() => { const id = this.accountId(); if (id) this.load(id); }); }
  load(id: number): void { this.loading.set(true); this.error.set(false); this.api.overview(id).pipe(take(1)).subscribe({ next: v => { this.cards.set(v.cards); this.loading.set(false); }, error: () => { this.error.set(true); this.loading.set(false); } }); }
  save(card: SimpleCard, creditLimit: number, cutDay: number, paymentDay: number): void { this.api.configure(this.accountId(), card.paymentMethodId, { creditLimit, cutDay, paymentDay }).pipe(take(1)).subscribe({ next: () => { this.editing.set(null); this.load(this.accountId()); } }); }
}
