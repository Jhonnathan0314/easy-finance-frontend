import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { fundErrorMessage } from '../../core/funds/funds-errors';
import { FundKind, FundScope, FundState, FundView } from '../../core/funds/funds.models';
import { FundsStore } from '../../core/funds/funds.store';
import { CYCLE_TRANSITION_NOTE, copText, coverageText, cycleNote, kindLabel, scopeLabel, stateBadgeClass, stateLabel, suggestionText, targetDateText, targetText } from '../../core/funds/funds.utils';
import { AccountStore } from '../../core/state/account.store';
import { FundFormComponent } from './fund-form.component';
import { FUNDS_STYLES } from './funds-styles';

/** EF-10: lista de fondos con saldo, objetivo, faltante, cobertura, estado y alcance; resumen del aporte sugerido por ciclo. */
@Component({
  selector: 'ef-funds-page',
  standalone: true,
  imports: [RouterLink, FundFormComponent],
  styles: [FUNDS_STYLES],
  template: `
    <section class="page-shell" aria-labelledby="fu-title" data-testid="funds-page">
      <header>
        <h1 id="fu-title" class="page-title">Fondos</h1>
        <p class="page-subtitle">Reservas para gastos futuros, pagos periódicos e imprevistos. Un fondo aparta dinero que ya tienes: no es dinero nuevo ni un gasto.</p>
      </header>
      <nav class="actions" aria-label="Secciones de fondos">
        <a class="button secondary" routerLink="availability" data-testid="nav-availability">Disponibilidad</a>
        <a class="button secondary" [routerLink]="['/app/accounts', accountId(), 'liquidity']">Cuentas financieras</a>
        @if (store.canCreateAny() && !creating()) { <button type="button" class="button btn-success" data-testid="create-fund" (click)="creating.set(true)">Crear fondo</button> }
      </nav>
      @if (store.archived()) { <p class="info" role="status" data-testid="archived-note">La cuenta está archivada: solo puedes consultar los fondos.</p> }
      @if (!store.isAdmin() && !store.archived()) { <p class="info" role="note" data-testid="member-note">Como miembro ves los fondos familiares y tus fondos individuales. Puedes aportar a los familiares y operar los tuyos.</p> }
      @if (message(); as text) { <p class="success" role="status" data-testid="funds-message">{{ text }}</p> }
      @if (creating()) { <ef-fund-form (saved)="onCreated($event)" (cancelled)="creating.set(false)" /> }

      @if (store.summary(); as s) {
        <section class="panel stack" aria-labelledby="fu-sum-title" data-testid="funds-summary">
          <h2 id="fu-sum-title">Aporte sugerido por ciclo</h2>
          <p data-testid="summary-total">
            @if (s.totalPerCycleMin != null && s.totalPerCycleMax != null && s.totalPerCycleMin !== s.totalPerCycleMax) {
              Entre <strong>{{ money(s.totalPerCycleMin) }}</strong> y <strong>{{ money(s.totalPerCycleMax) }}</strong> por ciclo (hay fechas aproximadas).
            } @else {
              <strong>{{ money(s.totalPerCycle ?? 0) }}</strong> por ciclo sumando todos los fondos activos.
            }
          </p>
          @if (cycle(s); as note) { <p class="hint" data-testid="summary-cycle">{{ note }}</p> }
          @if (s.cycleTransition) { <p class="info" data-testid="summary-transition">{{ transitionNote }}</p> }
          @if (s.fundsWithoutSuggestion > 0) { <p class="hint" data-testid="summary-without">{{ s.fundsWithoutSuggestion }} {{ s.fundsWithoutSuggestion === 1 ? 'fondo no tiene' : 'fondos no tienen' }} sugerencia (sin objetivo, sin fecha o ya cubiertos).</p> }
        </section>
      }

      <form class="panel toolbar" (submit)="$event.preventDefault(); load()" aria-label="Filtros de fondos">
        <label class="field"><span>Tipo</span>
          <select data-testid="filter-kind" (change)="kind.set($any($event.target).value)">
            <option value="">Todos</option><option value="FUTURE_EXPENSE">Gasto futuro</option><option value="RECURRING">Periódico</option><option value="CONTINGENCY">Imprevistos</option>
          </select>
        </label>
        <label class="field"><span>Alcance</span>
          <select data-testid="filter-scope" (change)="scope.set($any($event.target).value)">
            <option value="">Todos</option><option value="FAMILY">Familiar</option><option value="INDIVIDUAL">Individual</option>
          </select>
        </label>
        <label class="field"><span>Estado</span>
          <select data-testid="filter-state" (change)="state.set($any($event.target).value)">
            <option value="">Todos</option><option value="ACTIVE">Activos</option><option value="CLOSED">Cerrados</option><option value="ARCHIVED">Archivados</option>
          </select>
        </label>
        <button class="button btn-info" type="submit" data-testid="filter-apply" [disabled]="store.isLoading()">Filtrar</button>
      </form>

      @if (errorText(); as text) {
        <p class="error" role="alert" data-testid="funds-error">{{ text }} <button type="button" (click)="load()">Reintentar</button></p>
      } @else if (store.isLoading() && store.funds().length === 0) {
        <p class="meta" role="status" aria-live="polite">Cargando fondos…</p>
      } @else if (store.funds().length === 0) {
        <section class="panel stack" data-testid="funds-empty">
          <h2>Aún no hay fondos</h2>
          <p class="meta">Crea un fondo para apartar dinero hacia un gasto futuro, un pago periódico (SOAT, impuestos, primas) o un colchón de imprevistos.</p>
        </section>
      } @else {
        <div class="table-wrap">
          <table data-testid="funds-table">
            <caption class="hint">El saldo es una reserva: no es dinero disponible para gastar.</caption>
            <thead>
              <tr>
                <th scope="col">Fondo</th><th scope="col">Alcance</th><th scope="col">Estado</th>
                <th scope="col" class="num">Saldo</th><th scope="col" class="num">Objetivo</th><th scope="col" class="num">Faltante</th><th scope="col" class="num">Cobertura</th><th scope="col">Fecha objetivo</th><th scope="col">Sugerido</th>
              </tr>
            </thead>
            <tbody>
              @for (f of store.funds(); track f.id) {
                <tr [attr.data-testid]="'fund-row-' + f.id">
                  <th scope="row"><a [routerLink]="[f.id]">{{ f.name }}</a><br><small class="hint">{{ kind2(f.kind) }}</small></th>
                  <td>{{ scope2(f.scope) }}@if (f.scope === 'INDIVIDUAL') { <br><small class="hint">{{ store.participantName(f.ownerParticipantId) }}</small> }</td>
                  <td><span [class]="stateClass(f.state)">{{ state2(f.state) }}</span></td>
                  <td class="num">{{ money(f.balance) }}</td>
                  <td class="num">{{ target(f) }}</td>
                  <td class="num">{{ f.shortfall != null ? money(f.shortfall) : 'Sin información' }}</td>
                  <td class="num">{{ coverage(f.coverage) }}@if (f.overFunded) { <br><span class="badge warn">Sobrefinanciado</span> }</td>
                  <td>{{ targetDate(f) }}</td>
                  <td>{{ suggested(f) }}@if (f.suggestedContribution?.cycleTransition) { <br><small class="hint" data-testid="row-transition">Ciclo corto de transición</small> }@if (f.dataWarnings?.length) { <br><span class="badge warn" data-testid="row-warning">Con advertencias</span> }</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `
})
export class FundsPageComponent {
  protected readonly store = inject(FundsStore);
  private readonly accountStore = inject(AccountStore);
  protected readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  readonly creating = signal(false);
  readonly message = signal<string | null>(null);
  readonly kind = signal('');
  readonly scope = signal('');
  readonly state = signal('');

  protected readonly errorText = computed(() => (this.store.loadError() ? fundErrorMessage(this.store.loadError()) : null));
  protected readonly money = copText;
  protected readonly cycle = cycleNote;
  protected readonly transitionNote = CYCLE_TRANSITION_NOTE;
  protected readonly kind2 = kindLabel;
  protected readonly scope2 = scopeLabel;
  protected readonly state2 = stateLabel;
  protected readonly stateClass = stateBadgeClass;
  protected readonly coverage = coverageText;

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => {
          this.store.loadSupport(id).pipe(take(1)).subscribe();
          this.store.loadSummary(id).pipe(take(1)).subscribe();
          this.load();
        });
      }
    });
  }

  load(): void {
    const id = this.accountId();
    if (id) {
      this.store
        .load(id, { kind: (this.kind() || null) as FundKind | null, scope: (this.scope() || null) as FundScope | null, state: (this.state() || null) as FundState | null })
        .pipe(take(1))
        .subscribe({ error: () => undefined });
    }
  }

  target(f: FundView): string {
    return f.kind === 'RECURRING' && f.target?.expectedAmount != null ? `${copText(f.target.expectedAmount)} / ${f.target.recurrenceMonths ?? '?'} m` : targetText(f.target);
  }

  targetDate(f: FundView): string {
    return targetDateText(f.target);
  }

  suggested(f: FundView): string {
    const s = f.suggestedContribution;
    if (s?.status === 'OK') {
      return s.approximate && s.rangeMin != null && s.rangeMax != null ? `${copText(s.rangeMin)} – ${copText(s.rangeMax)} / ciclo` : `${copText(s.perCycle)} / ciclo`;
    }

    return s ? suggestionText(s).split(':')[0].replace(/\.$/, '') : 'Sin sugerencia';
  }

  onCreated(fund: FundView): void {
    this.creating.set(false);
    this.message.set(`Fondo «${fund.name}» creado.`);
    this.store.loadSummary(this.accountId()).pipe(take(1)).subscribe();
  }
}
