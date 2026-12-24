import { Component, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { take } from 'rxjs';
import { AccountStore } from '../../core/state/account.store';
import { SimpleCardsApiService } from '../../core/cards/simple-cards-api.service';
import { SimpleCard, SimpleCardConfiguration } from '../../core/cards/simple-cards.models';
import { cardArtFor } from '../../core/cards/cards.utils';
import { DateEsPipe, MoneyPipe } from '../../shared/format/format.pipes';
import { formatMoney } from '../../shared/format/format';

@Component({
  selector: 'ef-simple-cards-page',
  standalone: true,
  imports: [RouterLink, DateEsPipe, MoneyPipe],
  styles: [`
    :host { display: block; }
    .page-header, .card-heading, .actions { display: flex; align-items: center; gap: .75rem; }
    .page-header, .card-heading { justify-content: space-between; }
    .page-header { gap: 1rem; align-items: end; }
    .page-header h1, .card-heading h2, .config-panel h2 { margin: 0; }
    .page-header p, .owner, .hint, .empty-consumptions { color: var(--color-text-secondary); }
    .cards-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
    .card-panel, .config-panel { display: grid; gap: 1rem; }
    .card-heading { align-items: start; }
    .card-heading h2 { font-size: 1.15rem; }
    .card-art { width: 5.5rem; height: auto; border-radius: .4rem; box-shadow: 0 1px 4px rgba(0,0,0,.25); outline: 1px solid rgba(255,255,255,.18); outline-offset: -1px; flex: none; }
    .card-title { display: flex; align-items: center; gap: .75rem; min-width: 0; }
    .owner { margin: .25rem 0 0; font-size: .9rem; }
    .summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .75rem; margin: 0; min-width: 0; }
    .figure { min-width: 0; border: 1px solid var(--color-border); border-radius: 8px; background: var(--color-bg-panel); padding: .75rem; }
    .figure dt { color: var(--color-text-secondary); font-size: .82rem; overflow-wrap: anywhere; }
    .figure dd { margin: .2rem 0 0; font-size: 1.1rem; font-weight: 700; overflow-wrap: anywhere; }
    .figure.primary { grid-column: span 2; border-color: var(--color-accent); background: var(--color-info-bg); }
    .figure.primary dd { color: var(--color-accent-hover); font-size: 1.45rem; }
    .figure.available dd { color: var(--color-success-text); font-size: 1.3rem; }
    .figure.available.negative dd { color: var(--color-error-text); }
    .figure small { display: block; margin-top: .2rem; color: var(--color-text-secondary); font-size: .78rem; font-weight: 400; overflow-wrap: anywhere; }
    .actions { justify-content: flex-end; flex-wrap: wrap; }
    .config-panel { scroll-margin-top: 1.25rem; }
    .config-grid { display: grid; grid-template-columns: 1.4fr 1fr 1fr; gap: .75rem; align-items: end; }
    label { display: grid; gap: .35rem; min-width: 0; font-weight: 600; }
    label span { font-size: .9rem; }
    input { width: 100%; min-width: 0; border: 1px solid var(--color-border-strong); border-radius: 6px; padding: .7rem .75rem; background: var(--color-bg-panel); color: var(--color-text); }
    .hint { margin: 0; font-size: .85rem; }
    .error { margin: 0; border: 1px solid var(--color-error-border); border-radius: 8px; padding: .65rem .75rem; background: var(--color-error-bg); color: var(--color-error-text); }
    @media (max-width: 720px) { .page-header { align-items: start; flex-direction: column; } .cards-grid, .summary { grid-template-columns: 1fr; } .figure.primary { grid-column: auto; } .config-grid { grid-template-columns: 1fr; } }
    @media (min-width: 721px) and (max-width: 980px) { .summary { grid-template-columns: repeat(2, minmax(0, 1fr)); } .figure.primary { grid-column: span 2; } }
    @media (max-width: 430px) { .actions > * { flex: 1 1 auto; } }
  `],
  template: `
    <section class="page-shell" data-testid="simple-cards-page">
      <header class="page-header"><div><h1 class="page-title">Tarjetas de crédito</h1><p class="page-subtitle">Consulta automática de deuda, cupo y próximos pagos.</p></div></header>
      @if (loading()) { <p role="status" data-testid="simple-cards-loading">Cargando tarjetas…</p> }
      @if (error()) { <p class="error" role="alert" data-testid="simple-cards-error">No fue posible consultar las tarjetas.</p> }
      @if (!loading() && !error() && cards().length === 0) { <section class="panel"><h2>No hay tarjetas activas</h2><p>Los medios de pago activos de tipo tarjeta aparecerán aquí automáticamente.</p></section> }
      @if (editing(); as card) {
        <section class="panel config-panel" id="simple-card-config" data-testid="simple-card-config">
          <div><h2>Configurar {{ card.name }}</h2><p class="hint">Define el cupo y el calendario propio de esta tarjeta.</p></div>
          <div class="config-grid">
            <label><span>Cupo total</span><input #limit type="text" inputmode="decimal" autocomplete="off" [value]="money(config.creditLimit)" (input)="updateCreditLimit(limit.value)"></label>
            <label><span>Día de corte</span><input #cut type="number" min="1" max="31" [value]="config.cutDay"></label>
            <label><span>Día de pago</span><input #payment type="number" min="1" max="31" [value]="config.paymentDay"></label>
          </div>
          <p class="hint">El ciclo empieza el día de corte y termina el día anterior al siguiente corte.</p>
          @if (saveError()) { <p class="error" role="alert">{{ saveError() }}</p> }
          <div class="actions"><button class="button btn-success" type="button" (click)="save(card, config.creditLimit, +cut.value, +payment.value)">Guardar</button><button class="button secondary" type="button" (click)="editing.set(null)">Cancelar</button></div>
        </section>
      }
      <div class="cards-grid">
        @for (card of cards(); track card.paymentMethodId) {
          <article class="panel card-panel" [attr.data-testid]="'simple-card-' + card.paymentMethodId">
            <div class="card-heading"><div class="card-title">@if (art(card.name); as img) { <img class="card-art" [src]="img.src" [alt]="img.alt" width="88" height="55" [attr.data-testid]="'card-art-' + card.paymentMethodId" /> }<div><h2>{{ card.name }}</h2><p class="owner">{{ card.ownerName || 'Compartida' }}</p></div></div></div>
            @if (!card.configured) { <p class="hint">Sin configurar: algunos datos de cupo o calendario no están disponibles.</p> }
            <dl class="summary">
              <div class="figure primary"><dt>Deuda total</dt><dd>{{ card.debtTotal | money }}</dd></div>
              <div class="figure"><dt>Cupo total</dt><dd>{{ card.creditLimit == null ? '—' : (card.creditLimit | money) }}</dd></div>
              <div class="figure available" [class.negative]="card.creditLimit != null && card.creditLimit - card.debtTotal < 0"><dt>Cupo disponible</dt><dd>{{ card.creditLimit == null ? '—' : ((card.creditLimit - card.debtTotal) | money) }}</dd></div>
              <div class="figure"><dt>Dinero reservado</dt><dd>{{ card.reserved | money }}</dd></div>
              <div class="figure"><dt>Pendiente por reservar</dt><dd>{{ card.pendingToReserve | money }}</dd></div>
              <div class="figure"><dt>Próximo pago exigible</dt><dd>{{ card.nextPayment == null ? 'Sin configurar' : (card.nextPayment | money) }}</dd>@if (card.nextPaymentDate) { <small>{{ card.nextPaymentDate | dateEs }}</small> }</div>
              <div class="figure"><dt>Pago del ciclo abierto</dt><dd>{{ card.openCyclePayment == null ? 'Sin configurar' : (card.openCyclePayment | money) }}</dd>@if (card.paymentDate) { <small>Pago {{ card.paymentDate | dateEs }}</small> }</div>
              <div class="figure"><dt>Próximo corte</dt><dd>{{ card.nextCut ? (card.nextCut | dateEs) : 'Sin configurar' }}</dd></div>
            </dl>
            <div class="actions"><a class="button btn-info" [routerLink]="['/app/accounts', accountId(), 'cards', card.paymentMethodId]">Ver detalle</a><button class="button" type="button" (click)="edit(card)">Configurar</button><button class="button btn-success" type="button" (click)="goToClosing(card.paymentMethodId)">Realizar cierre</button></div>
          </article>
        }
      </div>
    </section>
  `
})
export class SimpleCardsPageComponent {
  private readonly api = inject(SimpleCardsApiService);
  private readonly account = inject(AccountStore);
  private readonly router = inject(Router);
  readonly accountId = () => this.account.selectedAccountId() ?? 0;
  readonly cards = signal<SimpleCard[]>([]);
  protected readonly art = cardArtFor;
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly editing = signal<SimpleCard | null>(null);
  readonly saveError = signal<string | null>(null);
  config: SimpleCardConfiguration = { creditLimit: 0, cutDay: 15, paymentDay: 2 };
  readonly money = (value: number | null | undefined) => formatMoney(value);

  constructor() { effect(() => { const id = this.accountId(); if (id) this.load(id); }); }
  load(id: number): void { this.loading.set(true); this.error.set(false); this.api.overview(id).pipe(take(1)).subscribe({ next: v => { this.cards.set(v.cards); this.loading.set(false); }, error: () => { this.error.set(true); this.loading.set(false); } }); }
  edit(card: SimpleCard): void {
    this.saveError.set(null);
    this.config = { creditLimit: card.creditLimit ?? 0, cutDay: card.cutDay ?? 15, paymentDay: card.paymentDay ?? 2 };
    this.editing.set(card);
    setTimeout(() => document.getElementById('simple-card-config')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  }
  updateCreditLimit(value: string): void {
    const normalized = value.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
    const parsed = Number(normalized);
    this.config = { ...this.config, creditLimit: Number.isFinite(parsed) ? parsed : 0 };
  }
  save(card: SimpleCard, creditLimit: number, cutDay: number, paymentDay: number): void { this.saveError.set(null); this.api.configure(this.accountId(), card.paymentMethodId, { creditLimit, cutDay, paymentDay }).pipe(take(1)).subscribe({ next: () => { this.editing.set(null); this.load(this.accountId()); }, error: () => this.saveError.set('No se pudo guardar la configuración.') }); }
  goToClosing(paymentMethodId: number): void { void this.router.navigate(['/app/accounts', this.accountId(), 'expenses', 'credit-card-closing'], { queryParams: { paymentMethodId } }); }
}
