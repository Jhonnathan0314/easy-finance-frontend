import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { LiquidityQuery, LiquidityViewMode, AccountLine } from '../../core/liquidity/liquidity.models';
import { liquidityErrorMessage } from '../../core/liquidity/liquidity-errors';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { cardLiabilityBasisLabel } from '../../core/cards/cards.utils';
import { copText, kindLabel, ownerLabel, todayBogota, unassignedText } from '../../core/liquidity/liquidity.utils';
import { PeriodStore } from '../../core/periods/period.store';
import { AccountStore } from '../../core/state/account.store';
import { PeriodSelection } from '../../shared/models';
import { PeriodSelectorComponent } from '../../shared/ui/period-selector/period-selector.component';
import { LIQUIDITY_STYLES } from './liquidity-styles';
import { LiquidityWarningsComponent } from './liquidity-warnings.component';
import { formatDate } from '../../shared/format/format';
import { FundsApiService } from '../../core/funds/funds-api.service';
import { FundAvailabilityView } from '../../core/funds/funds.models';

type DateMode = 'DATE' | 'PERIOD';

/** EF-08: panel de liquidez (familiar/individual), pasivo de tarjetas aparte y patrimonio financiero. */
@Component({
  selector: 'ef-liquidity-page',
  standalone: true,
  imports: [RouterLink, PeriodSelectorComponent, LiquidityWarningsComponent],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="page-shell" aria-labelledby="lq-title" data-testid="liquidity-page">
      <header>
        <h1 id="lq-title" class="page-title">Cuentas financieras</h1>
        <p class="page-subtitle">Dinero disponible en efectivo, bancos y billeteras, con las tarjetas de crédito como deuda aparte.</p>
      </header>

      <nav class="actions" aria-label="Secciones de cuentas financieras">
        <a class="button secondary" routerLink="accounts" data-testid="nav-accounts">Cuentas financieras</a>
        <a class="button secondary" routerLink="transfers" data-testid="nav-transfers">Transferencias</a>
      </nav>

      <form class="panel toolbar" (submit)="$event.preventDefault(); load()" aria-label="Filtros de liquidez">
        <div class="stack">
          <span class="meta" id="lq-view-label">Vista</span>
          <div class="segmented" role="group" aria-labelledby="lq-view-label">
            <button type="button" data-testid="view-family" [attr.aria-pressed]="view() === 'FAMILY'" (click)="setView('FAMILY')">Familiar</button>
            <button type="button" data-testid="view-individual" [attr.aria-pressed]="view() === 'INDIVIDUAL'" (click)="setView('INDIVIDUAL')">Individual</button>
          </div>
        </div>
        @if (view() === 'INDIVIDUAL') {
          <label class="field">
            <span>Participante</span>
            <select data-testid="participant-select" (change)="participantId.set(toNumber($any($event.target).value))">
              @for (member of store.activeMembers(); track member.participantId) {
                <option [value]="member.participantId" [selected]="member.participantId === effectiveParticipantId()">{{ member.displayName || member.email }}</option>
              }
            </select>
          </label>
        }
        <div class="stack">
          <span class="meta" id="lq-date-label">Saldo a</span>
          <div class="segmented" role="group" aria-labelledby="lq-date-label">
            <button type="button" data-testid="mode-date" [attr.aria-pressed]="dateMode() === 'DATE'" (click)="dateMode.set('DATE')">Una fecha</button>
            <button type="button" data-testid="mode-period" [attr.aria-pressed]="dateMode() === 'PERIOD'" (click)="dateMode.set('PERIOD')">Fin de período</button>
          </div>
        </div>
        @if (dateMode() === 'DATE') {
          <label class="field">
            <span>Fecha (cierre del día)</span>
            <input type="date" data-testid="asof-input" [value]="asOf()" [max]="today" (change)="asOf.set($any($event.target).value)">
          </label>
        } @else {
          <ef-period-selector [selection]="selection()" (selectionChange)="selection.set($event)" ariaLabel="Fin de período para el saldo" />
        }
        <button class="button btn-info" type="submit" data-testid="load-liquidity" [disabled]="store.isLoading()" [attr.aria-busy]="store.isLoading() ? 'true' : null">{{ store.isLoading() ? 'Consultando…' : 'Consultar' }}</button>
      </form>

      @if (errorText(); as text) {
        <p class="error" role="alert" data-testid="liquidity-error">{{ text }} <button type="button" (click)="load()">Reintentar</button></p>
      } @else if (store.isLoading() && !store.liquidity()) {
        <p class="meta" role="status" aria-live="polite">Cargando liquidez…</p>
      } @else if (store.liquidity(); as data) {
        <ef-liquidity-warnings
          [completeness]="data.completeness"
          [structuralWarnings]="data.structuralWarnings"
          [dataWarnings]="data.dataWarnings"
          [limitations]="data.limitations"
          [unassigned]="data.unassigned" />

        <p class="meta" data-testid="liquidity-asof" aria-live="polite">
          Saldos al cierre de <strong>{{ data.asOf }}</strong>
          @if (data.period; as period) { · período {{ period.start }} a {{ period.end }} }
          · vista {{ data.view === 'FAMILY' ? 'familiar' : 'individual' }}.
        </p>
        @if (data.period?.clamped) {
          <p class="info" role="note" data-testid="period-clamped">El período termina en el futuro: se muestra el saldo a hoy.</p>
        }

        @if (!hasAnyAccount(data)) {
          <section class="panel stack" data-testid="liquidity-empty">
            <h2>Aún no hay cuentas financieras</h2>
            <p class="meta">Crea las cuentas de efectivo, banco o billetera y registra su saldo de apertura para ver tu liquidez.</p>
            @if (store.canWrite()) {
              <a class="button btn-success" routerLink="accounts">Crear cuentas financieras</a>
            } @else {
              <p class="meta">Pide al administrador de la cuenta que las configure.</p>
            }
          </section>
        } @else {
          <dl class="summary" data-testid="liquidity-summary">
            <div class="figure"><dt>Liquidez total ({{ data.view === 'FAMILY' ? 'familiar' : 'individual' }})</dt><dd data-testid="liquid-total">{{ money(data.liquidTotal) }}</dd></div>
            <div class="figure liability"><dt>Deuda de tarjetas de crédito</dt><dd data-testid="liability-total">{{ money(data.liabilityTotal) }}</dd><small>Aparte: no se suma a la liquidez.</small>@if (basisLabel(data.cardLiabilityBasis); as basis) { <small data-testid="liability-basis">{{ basis }}.</small> }</div>
            <div class="figure net"><dt>Liquidez neta (liquidez − tarjetas)</dt><dd data-testid="net-position" [class.neg]="data.liquidNetPosition < 0">{{ money(data.liquidNetPosition) }}</dd><small>No incluye por cobrar ni deudas: el patrimonio financiero está en Flujos financieros.</small></div>
            @if (fundAvailability(); as funds) {
              @if (funds.availability === 'AVAILABLE') {
                <div class="figure"><dt>Dinero reservado en fondos</dt><dd data-testid="funds-reserved">{{ money(funds.reserved) }}</dd></div>
                <div class="figure"><dt>Disponible después de reservas</dt><dd data-testid="funds-available" [class.neg]="(funds.availableToSpend ?? 0) < 0">{{ money(funds.availableToSpend) }}</dd></div>
              }
            }
          </dl>

          <section class="panel stack" aria-labelledby="lq-accounts-title" data-testid="liquid-accounts">
            <h2 id="lq-accounts-title">Cuentas con titular</h2>
            @if (personalLines(data.liquid).length) {
              <div class="table-wrap">
                <table>
                  <caption class="hint">Efectivo, bancos y billeteras con titular. Las cuentas compartidas están en «Hogar».</caption>
                  <thead><tr><th scope="col">Cuenta</th><th scope="col">Titular</th><th scope="col">Tipo</th><th scope="col" class="num">Saldo</th></tr></thead>
                  <tbody>
                    @for (line of personalLines(data.liquid); track line.financialAccountId) {
                      <tr [attr.data-testid]="'account-row-' + line.financialAccountId">
                        <th scope="row">@if (line.financialAccountId !== null) { <a [routerLink]="['accounts', line.financialAccountId]">{{ line.name }}</a> } @else { {{ line.name }} }</th>
                        <td>{{ owner(line.ownerParticipantId) }}</td>
                        <td>{{ kind(line.kind) }}</td>
                        <td class="num" [class.neg]="(line.balance ?? 0) < 0">{{ lineBalance(line) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              @if (data.byOwner.length) {
                <p class="hint" data-testid="by-owner">
                  Por titular:
                  @for (o of data.byOwner; track o.ownerParticipantId; let last = $last) {
                    {{ owner(o.ownerParticipantId) }} {{ money(o.total) }}{{ last ? '.' : ' ·' }}
                  }
                </p>
              }
            } @else {
              <p class="meta">No hay cuentas con titular en esta vista.</p>
            }
          </section>

          <section class="panel stack" aria-labelledby="lq-household-title" data-testid="household-block">
            <h2 id="lq-household-title">Hogar (cuentas compartidas)</h2>
            @if (data.household.length) {
              <div class="table-wrap">
                <table>
                  <thead><tr><th scope="col">Cuenta</th><th scope="col">Tipo</th><th scope="col" class="num">Saldo</th></tr></thead>
                  <tbody>
                    @for (line of data.household; track line.financialAccountId) {
                      <tr [attr.data-testid]="'household-row-' + line.financialAccountId">
                        <th scope="row">@if (line.financialAccountId !== null) { <a [routerLink]="['accounts', line.financialAccountId]">{{ line.name }}</a> } @else { {{ line.name }} }</th>
                        <td>{{ kind(line.kind) }}</td>
                        <td class="num">{{ lineBalance(line) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="hint" data-testid="household-total">Total Hogar: {{ money(data.householdTotal) }}.
                @if (data.view === 'INDIVIDUAL') { En la vista individual no se suma a tu total y no se prorratea. } @else { Se incluye en la liquidez familiar sin prorratear. }
              </p>
            } @else {
              <p class="meta">No hay cuentas compartidas del hogar.</p>
            }
          </section>

          <section class="panel stack" aria-labelledby="lq-cards-title" data-testid="card-liabilities">
            <h2 id="lq-cards-title">Tarjetas de crédito (deuda)</h2>
            @if (data.cardLiabilities.length) {
              <div class="table-wrap">
                <table>
                  <caption class="hint">Una compra con tarjeta aumenta la deuda y no mueve tu liquidez; su pago baja ambas.</caption>
                  <thead><tr><th scope="col">Tarjeta</th><th scope="col">Titular</th><th scope="col" class="num">Deuda</th></tr></thead>
                  <tbody>
                    @for (line of data.cardLiabilities; track line.financialAccountId) {
                      <tr [attr.data-testid]="'card-row-' + line.financialAccountId">
                        <th scope="row"><a [routerLink]="['accounts', line.financialAccountId]">{{ line.name }}</a></th>
                        <td>{{ owner(line.ownerParticipantId) }}</td>
                        <td class="num">{{ lineBalance(line) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <p class="meta">No hay tarjetas de crédito registradas como cuenta financiera.</p>
            }
          </section>

          <section class="panel stack" aria-labelledby="lq-unassigned-title" data-testid="unassigned-bucket">
            <h2 id="lq-unassigned-title">Sin cuenta asignada</h2>
            @if (data.unassigned.count > 0 || (data.unassignedCardCharges?.count ?? 0) > 0) {
              <p data-testid="unassigned-liquidity">Liquidez: {{ unassignedLabel(data.unassigned) }}.</p>
              @if ((data.unassignedCardCharges?.count ?? 0) > 0) {
                <p data-testid="unassigned-cards">Tarjetas: {{ unassignedLabel(data.unassignedCardCharges) }}.</p>
              }
              <p class="hint">No se imputan a ninguna cuenta ni se incluyen en los saldos. Vincula el medio de pago o asigna destino a los ingresos nuevos para que cuenten.</p>
              <a routerLink="data-quality" data-testid="unassigned-link">Ver el detalle en calidad de datos</a>
            } @else {
              <p class="meta">No hay movimientos sin cuenta asignada a esta fecha.</p>
            }
          </section>
        }
      }
    </section>
  `
})
export class LiquidityPageComponent {
  protected readonly store = inject(LiquidityStore);
  protected readonly accountStore = inject(AccountStore);
  private readonly periodStore = inject(PeriodStore);
  private readonly fundsApi = inject(FundsApiService);

  readonly today = todayBogota();
  readonly view = signal<LiquidityViewMode>('FAMILY');
  readonly participantId = signal<number | null>(null);
  readonly dateMode = signal<DateMode>('DATE');
  readonly asOf = signal(this.today);
  readonly selection = signal<PeriodSelection>(this.defaultSelection());
  readonly fundAvailability = signal<FundAvailabilityView | null>(null);

  readonly effectiveParticipantId = computed(() => this.participantId() ?? this.store.currentParticipantId());
  readonly errorText = computed(() => {
    const error = this.store.loadError();

    return error ? liquidityErrorMessage(error) : null;
  });

  protected readonly kind = kindLabel;
  protected readonly money = copText;
  protected readonly basisLabel = cardLiabilityBasisLabel;

  constructor() {
    // Si la cuenta seleccionada cambia, se vuelve a consultar.
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => this.loadAll(id));
      }
    });
  }

  setView(view: LiquidityViewMode): void {
    this.view.set(view);
    if (view === 'FAMILY') {
      this.participantId.set(null);
    }
  }

  toNumber(value: string): number | null {
    return value ? Number(value) : null;
  }

  load(): void {
    const accountId = this.accountStore.selectedAccountId();
    if (!accountId) {
      return;
    }
    this.store.loadLiquidity(accountId, this.query()).pipe(take(1)).subscribe({ error: () => undefined });
    const selection = this.selection();
    const period = this.dateMode() === 'PERIOD' && selection.year != null && selection.month != null
      ? { periodType: selection.periodType, year: selection.year, month: selection.month, cycleStartDay: selection.periodType === 'RETROSPECTIVE_CYCLE' ? selection.cycleStartDay : null }
      : null;
    this.fundsApi.availability(accountId, this.dateMode() === 'DATE' ? this.asOf() : null, this.view() === 'INDIVIDUAL' ? this.effectiveParticipantId() : null, period)
      .pipe(take(1)).subscribe({ next: (value) => this.fundAvailability.set(value), error: () => this.fundAvailability.set(null) });
  }

  /** Consulta enviada al backend: `asOf` o período (nunca ambos, el backend responde 422 ASOF_AND_PERIOD_EXCLUSIVE). */
  query(): LiquidityQuery {
    const base: LiquidityQuery = this.view() === 'INDIVIDUAL' ? { view: 'INDIVIDUAL', participantId: this.effectiveParticipantId() } : { view: 'FAMILY' };

    if (this.dateMode() === 'DATE') {
      return { ...base, asOf: this.asOf() || this.today };
    }

    const selection = this.selection();

    return {
      ...base,
      periodType: selection.periodType,
      year: selection.year,
      month: selection.month,
      cycleStartDay: selection.periodType === 'RETROSPECTIVE_CYCLE' ? selection.cycleStartDay : null
    };
  }

  hasAnyAccount(data: { liquid: AccountLine[]; household: AccountLine[]; cardLiabilities: AccountLine[] }): boolean {
    return data.liquid.length + data.household.length + data.cardLiabilities.length > 0;
  }

  /** En la vista familiar `liquid` incluye las cuentas del hogar: aquí solo las que tienen titular, para no duplicarlas con «Hogar». */
  personalLines(lines: AccountLine[]): AccountLine[] {
    return lines.filter((line) => line.ownerParticipantId != null);
  }

  owner(id: number | null): string {
    return ownerLabel(id, this.store.participantNames());
  }

  lineBalance(line: AccountLine): string {
    if (line.status === 'NOT_INITIALIZED') {
      return 'Sin saldo de apertura';
    }
    if (line.status === 'NOT_YET_OPEN') {
      return `Anterior a la apertura (${formatDate(line.balanceDate)})`;
    }

    return line.balance == null ? 'Sin dato' : copText(line.balance);
  }

  unassignedLabel(value: Parameters<typeof unassignedText>[0]): string {
    return unassignedText(value);
  }

  private loadAll(accountId: number): void {
    this.store.loadMembers(accountId).pipe(take(1)).subscribe();
    this.load();
  }

  private defaultSelection(): PeriodSelection {
    const label = this.periodStore.labelForToday();

    return { periodType: this.periodStore.usesCycles() ? 'FINANCIAL_CYCLE' : 'CALENDAR_MONTH', year: label.year, month: label.month, cycleStartDay: 15 };
  }
}
