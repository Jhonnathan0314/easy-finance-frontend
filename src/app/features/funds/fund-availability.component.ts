import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { FundsApiService } from '../../core/funds/funds-api.service';
import { fundErrorMessage } from '../../core/funds/funds-errors';
import { FundAvailabilityView } from '../../core/funds/funds.models';
import { FundsStore } from '../../core/funds/funds.store';
import { RESERVED_NOTICE, copText, todayBogota } from '../../core/funds/funds.utils';
import { kindLabel } from '../../core/liquidity/liquidity.utils';
import { AccountStore } from '../../core/state/account.store';
import { BasisBadgeComponent } from '../cards/card-shared.component';
import { overdueKindLabel } from '../../core/cards/cards.utils';
import { LiquidityWarningsComponent } from '../liquidity/liquidity-warnings.component';
import { FundWarningsComponent } from './fund-warnings.component';
import { FUNDS_STYLES } from './funds-styles';

/**
 * EF-10: disponibilidad = liquidez total, reservada en fondos y libre. Solo `availableToSpend` se presenta como dinero gastable: lo reservado
 * no está disponible y el libre conserva su signo (negativo = sobre-reserva). Sin liquidez calculable no se muestran cifras de libre.
 * Cada fondo se cuenta una sola vez: familiar, individual y agregado ajeno son partes de la misma reserva, no se suman otra vez.
 */
@Component({
  selector: 'ef-fund-availability',
  standalone: true,
  imports: [RouterLink, LiquidityWarningsComponent, FundWarningsComponent, BasisBadgeComponent],
  styles: [FUNDS_STYLES],
  template: `
    <section class="page-shell" aria-labelledby="fa-title" data-testid="availability-page">
      <header>
        <h1 id="fa-title" class="page-title">Disponibilidad</h1>
        <p class="page-subtitle">Cuánto dinero líquido tienes, cuánto está reservado en fondos y cuánto queda libre.</p>
      </header>
      <nav class="actions" aria-label="Secciones de fondos">
        <a class="button secondary" routerLink="..">Volver a Fondos</a>
        <a class="button secondary" [routerLink]="['/app/accounts', accountId(), 'liquidity']">Cuentas financieras</a>
      </nav>

      <form class="panel toolbar" (submit)="$event.preventDefault(); load()" aria-label="Filtros de disponibilidad">
        <div class="stack">
          <span class="meta" id="fa-view-label">Vista</span>
          <div class="segmented" role="group" aria-labelledby="fa-view-label">
            <button type="button" data-testid="view-family" [attr.aria-pressed]="view() === 'FAMILY'" (click)="setView('FAMILY')">Familiar</button>
            <button type="button" data-testid="view-individual" [attr.aria-pressed]="view() === 'INDIVIDUAL'" (click)="setView('INDIVIDUAL')">Individual</button>
          </div>
        </div>
        @if (view() === 'INDIVIDUAL' && store.isAdmin()) {
          <label class="field">
            <span>Participante</span>
            <select data-testid="participant-select" (change)="participantId.set(+$any($event.target).value)">
              @for (m of store.activeMembers(); track m.participantId) { <option [value]="m.participantId" [selected]="m.participantId === effectiveParticipant()">{{ m.displayName || m.email }}</option> }
            </select>
          </label>
        }
        <label class="field"><span>Saldo a (cierre del día)</span><input type="date" data-testid="asof-input" [max]="today" [value]="asOf()" (change)="asOf.set($any($event.target).value)"></label>
        <button class="button btn-info" type="submit" data-testid="load-availability" [disabled]="loading()" [attr.aria-busy]="loading() ? 'true' : null">{{ loading() ? 'Consultando…' : 'Consultar' }}</button>
      </form>

      @if (error(); as text) {
        <p class="error" role="alert" data-testid="availability-error">{{ text }} <button type="button" (click)="load()">Reintentar</button></p>
      } @else if (loading() && !data()) {
        <p class="meta" role="status" aria-live="polite">Cargando disponibilidad…</p>
      } @else if (data(); as d) {
        <ef-liquidity-warnings [completeness]="d.completeness ?? null" [limitations]="d.limitations" [showLink]="false" />
        <ef-fund-warnings [warnings]="d.dataWarnings" />
        <p class="meta" data-testid="availability-asof">Al cierre de <strong>{{ d.asOf }}</strong> · vista {{ d.scope === 'FAMILY' ? 'familiar' : 'individual' }}.</p>

        @if (d.availability === 'NOT_AVAILABLE') {
          <section class="panel stack" data-testid="not-available">
            <h2>Disponibilidad no calculable</h2>
            <p>Para calcular cuánto está libre se necesita la liquidez de tus cuentas financieras, y todavía no está configurada (cuentas de efectivo, banco o billetera con su saldo de apertura).</p>
            <p class="meta">Los fondos funcionan igual sin esa información: aquí solo se muestra lo reservado.</p>
            <a class="button btn-info" [routerLink]="['/app/accounts', accountId(), 'liquidity', 'accounts']" data-testid="configure-link">Configurar cuentas financieras</a>
          </section>
          <dl class="summary">
            <div class="figure reserve" data-testid="figure-reserved"><dt>Reservado en fondos</dt><dd>{{ money(d.reserved) }}</dd><small data-testid="reserved-label">{{ reservedLabel(d) }}</small></div>
          </dl>
        } @else {
          <dl class="summary" data-testid="availability-figures">
            <div class="figure"><dt>Liquidez total</dt><dd data-testid="figure-total">{{ money(d.total ?? 0) }}</dd><small>Efectivo, bancos y billeteras.</small></div>
            <div class="figure reserve" data-testid="figure-reserved"><dt>Reservado en fondos</dt><dd>{{ money(d.reserved) }}</dd><small data-testid="reserved-label">{{ reservedLabel(d) }}</small></div>
            <div class="figure" [class.over]="isOver(d)" data-testid="figure-free">
              <dt>{{ isOver(d) ? 'Sobre-reserva (libre negativo)' : 'Libre (total − reservado)' }}</dt>
              <dd>{{ money(d.free ?? 0) }}</dd>
              @if (isOver(d)) { <small data-testid="over-reserved-note">Lo reservado supera tu liquidez. No es dinero disponible; revisa tus fondos.</small> }
            </div>
            <div class="figure net" data-testid="figure-spendable"><dt>Disponible para gastar</dt><dd>{{ money(d.availableToSpend ?? 0) }}</dd><small>Es el único valor que se puede gastar: nunca es negativo y excluye lo reservado.</small></div>
          </dl>
        }

        <section class="panel stack" aria-labelledby="fa-break-title" data-testid="reserve-breakdown">
          <h2 id="fa-break-title">De qué está hecha la reserva</h2>
          <p class="hint">Cada fondo se cuenta una sola vez. Estas partes ya están incluidas en el total reservado: no se suman otra vez.</p>
          <ul class="plain">
            <li data-testid="family-reserved">Fondos familiares: {{ money(d.familyReserved) }}</li>
            <li data-testid="individual-reserved">Fondos individuales {{ d.scope === 'FAMILY' && !store.isAdmin() ? 'tuyos' : 'visibles' }}: {{ money(d.individualReserved) }}</li>
            @if (d.individualReservedAggregate != null) {
              <li data-testid="individual-aggregate">Fondos individuales de otros miembros (solo total, sin detalle): {{ money(d.individualReservedAggregate) }}</li>
            }
          </ul>
        </section>

        @if (d.cardObligations; as co) {
          <section class="panel stack" aria-labelledby="fa-cards-title" data-testid="card-obligations">
            <h2 id="fa-cards-title">Pagos de tarjeta próximos <ef-basis [basis]="co.basis" /></h2>
            <p class="info" role="note" data-testid="card-obligations-note">Informativo: las obligaciones de tarjeta <strong>no se restan</strong> de lo reservado ni de lo libre (no hay doble descuento). Es una estimación con aplicación FIFO de pagos no confirmada por el banco.</p>
            <dl class="summary">
              <div class="figure"><dt>Pago total facturado y vencido o próximo (30 días) <ef-basis [basis]="co.basis" /></dt><dd data-testid="card-due-total">{{ co.dueTotal != null ? money(co.dueTotal) : 'No calculable' }}</dd></div>
              <div class="figure"><dt>Pago mínimo <ef-basis basis="DECLARED" /></dt><dd data-testid="card-minimum">{{ co.minimum != null ? money(co.minimum) : 'No declarado' }}</dd>@if (co.minimum == null) { <small>No todas las tarjetas declaran un mínimo.</small> }</div>
              <div class="figure"><dt>Fecha de pago más próxima <ef-basis [basis]="co.dueDate?.basis" /></dt><dd data-testid="card-due-date">{{ co.dueDate?.date ?? 'No estimable' }}</dd></div>
              <div class="figure net"><dt>Libre tras pagos de tarjeta (informativo)</dt><dd data-testid="free-after-card-due" [class.neg]="(d.freeAfterCardDue ?? 0) < 0">{{ d.freeAfterCardDue != null ? money(d.freeAfterCardDue) : 'No calculable' }}</dd><small>Disponible para gastar − pago total de tarjetas.</small></div>
            </dl>
            @if (co.cards?.length) {
              <ul class="plain" data-testid="card-obligation-lines">
                @for (c of co.cards ?? []; track c.cardFinancialAccountId) {
                  <li [attr.data-testid]="'card-line-' + c.cardFinancialAccountId">
                    {{ store.financialAccountName(c.cardFinancialAccountId) }}: {{ c.dueTotal != null ? money(c.dueTotal) : 'No calculable' }}
                    · mínimo {{ c.minimumKnown ? 'declarado' : 'no declarado' }}@if (overdueLabel(c.overdueKind); as o) { · <span class="badge warn">{{ o }}</span> }
                  </li>
                }
              </ul>
            }
            <a [routerLink]="['/app/accounts', accountId(), 'cards']" data-testid="card-obligations-link">Ver tarjetas</a>
          </section>
        }

        @if (d.availability !== 'NOT_AVAILABLE' && d.byAccount.length) {
          <section class="panel stack" aria-labelledby="fa-acc-title" data-testid="by-account">
            <h2 id="fa-acc-title">Por cuenta financiera</h2>
            <div class="table-wrap">
              <table>
                <caption class="hint">«Reservado aquí» es lo que fondos con esta cuenta como destino tienen guardado en ella; la reserva virtual no se asigna a una cuenta.</caption>
                <thead><tr><th scope="col">Cuenta</th><th scope="col">Tipo</th><th scope="col" class="num">Saldo</th><th scope="col" class="num">Reservado aquí</th><th scope="col" class="num">Libre</th><th scope="col" class="num">Disponible para gastar</th></tr></thead>
                <tbody>
                  @for (a of d.byAccount; track a.financialAccountId) {
                    <tr [attr.data-testid]="'account-row-' + a.financialAccountId">
                      <th scope="row">{{ a.name }}</th><td>{{ kind(a.kind) }}</td>
                      <td class="num">{{ money(a.balance) }}</td><td class="num">{{ money(a.reservedHeld) }}</td>
                      <td class="num" [class.neg]="a.free < 0">{{ money(a.free) }}@if (a.free < 0) { <br><span class="badge warn">Sobre-reserva</span> }</td>
                      <td class="num">{{ money(a.availableToSpend) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }
      }
    </section>
  `
})
export class FundAvailabilityComponent {
  private readonly api = inject(FundsApiService);
  protected readonly store = inject(FundsStore);
  private readonly accountStore = inject(AccountStore);
  protected readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  protected readonly today = todayBogota();
  readonly view = signal<'FAMILY' | 'INDIVIDUAL'>('FAMILY');
  readonly participantId = signal<number | null>(null);
  readonly asOf = signal(this.today);
  readonly data = signal<FundAvailabilityView | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  protected readonly money = copText;
  protected readonly kind = kindLabel;
  protected readonly overdueLabel = overdueKindLabel;
  /** ADMIN elige participante; MEMBER solo puede verse a sí mismo. */
  protected readonly effectiveParticipant = computed(() => (this.store.isAdmin() ? this.participantId() ?? this.store.activeMembers()[0]?.participantId ?? this.store.participantId() : this.store.participantId()));

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => {
          this.store.loadSupport(id).pipe(take(1)).subscribe();
          this.load();
        });
      }
    });
  }

  setView(view: 'FAMILY' | 'INDIVIDUAL'): void {
    this.view.set(view);
    this.load();
  }

  reservedLabel(d: FundAvailabilityView): string {
    return d.reservedLabel ?? RESERVED_NOTICE;
  }

  isOver(d: FundAvailabilityView): boolean {
    return (d.free ?? 0) < 0;
  }

  load(): void {
    const id = this.accountId();
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api
      .availability(id, this.asOf() || null, this.view() === 'INDIVIDUAL' ? this.effectiveParticipant() : null)
      .pipe(take(1))
      .subscribe({
        next: (view) => {
          this.data.set(view);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.data.set(null);
          this.error.set(fundErrorMessage(error));
          this.loading.set(false);
        }
      });
  }
}
