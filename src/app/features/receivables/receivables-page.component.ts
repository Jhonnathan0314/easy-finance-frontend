import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { AccountStore } from '../../core/state/account.store';
import { ReceivableState, ReceivableView } from '../../shared/models';
import { apiErrorCode } from '../debts/reconciliation/reconciliation-messages';
import { receivableErrorMessage } from './receivable-errors';
import { CASH_GENERAL_FLOW_NOTICE, NOT_LIQUIDITY_NOTICE, copText, stateLabel } from './receivable.utils';

type SortOption = 'outstanding-desc' | 'name-asc';

/** `true` si el backend no expone el módulo (404 sin código de dominio): se degrada sin romper el resto de la app. */
export function isModuleUnavailable(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  const code = apiErrorCode(error);

  return status === 404 && (!code || !/^(RECEIVABLE|COUNTERPARTY|ACCOUNT)_/.test(code));
}

@Component({
  selector: 'ef-receivables-page',
  standalone: true,
  imports: [RouterLink],
  styles: `
    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0.75rem; margin: 0; }
    .figure { border: 1px solid var(--color-border); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--color-bg-panel); }
    .figure dt { color: var(--color-text-secondary); font-size: 0.85rem; }
    .figure dd { margin: 0.15rem 0 0; font-weight: 700; overflow-wrap: anywhere; }
    .figure.main { grid-column: 1 / -1; border-color: var(--color-accent); }
    .figure.main dd { font-size: 1.8rem; }
    .meta, .hint { color: var(--color-text-secondary); font-size: 0.85rem; margin: 0; }
    .notice { border: 1px solid var(--color-warning-border); background: var(--color-warning-bg); color: var(--color-warning-text); border-radius: 8px; padding: 0.6rem 0.75rem; margin: 0; }
    .toolbar { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; }
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); gap: 0.85rem; margin: 0; padding: 0; list-style: none; }
    .card { display: grid; gap: 0.35rem; border: 1px solid var(--color-border); border-radius: 8px; padding: 0.85rem; background: var(--color-bg-panel); }
    .card.inactive { opacity: 0.8; }
    .card h3 { margin: 0; overflow-wrap: anywhere; }
    .card .outstanding { font-size: 1.35rem; font-weight: 700; }
    .badge { display: inline-block; border-radius: 999px; background: var(--color-info-bg); color: var(--color-info-text); padding: 0.1rem 0.55rem; font-size: 0.8rem; font-weight: 700; }
    .badge.inactive { background: var(--color-border); color: var(--color-text-secondary); }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    th, td { text-align: left; padding: 0.35rem 0.5rem; border-bottom: 1px solid var(--color-border); }
    .table-wrap { overflow-x: auto; }
    h2 { margin: 0; font-size: 1.2rem; }
  `,
  template: `
    <section class="page-shell" aria-labelledby="rp-title">
      <header>
        <h1 id="rp-title" class="page-title">Cuentas por cobrar</h1>
        <p class="page-subtitle">Dinero que terceros te deben, con capital pendiente, recuperado e intereses cobrados por separado.</p>
      </header>
      <p class="notice rp-not-liquidity" role="note">{{ notLiquidity }}</p>

      @if (unavailable()) {
        <div class="panel ef-alert warning rp-unavailable" role="status">Módulo no disponible: por ahora el servidor no ofrece cuentas por cobrar. El resto de la aplicación sigue funcionando.</div>
      } @else {
        @if (!canWrite()) {
          <div class="panel ef-alert warning" role="status">La cuenta no está activa: solo puedes consultar la información.</div>
        }

        <div class="actions">
          @if (canWrite()) {
            <a class="button btn-success rp-new" routerLink="new">Nueva cuenta por cobrar</a>
          }
          <a class="button secondary rp-counterparties" routerLink="counterparties">Terceros</a>
        </div>

        <section aria-labelledby="rp-summary-title" class="page-shell">
          <h2 id="rp-summary-title">Resumen de saldos registrados</h2>
          @if (store.isLoadingSummary()) {
            <p class="meta" role="status" aria-live="polite">Cargando resumen…</p>
          } @else if (summaryError(); as text) {
            <p class="panel ef-alert error" role="alert">{{ text }}</p>
          } @else if (store.summary(); as summary) {
            <dl class="summary">
              <div class="figure main"><dt>Capital pendiente</dt><dd class="sum-outstanding">{{ copText(summary.current.totals.outstandingPrincipal) }}</dd></div>
              <div class="figure"><dt>Capital recuperado desde el registro</dt><dd class="sum-recovered">{{ copText(summary.current.totals.recoveredPrincipalRegistered) }}</dd></div>
              <div class="figure"><dt>Intereses cobrados (registrados)</dt><dd class="sum-interest">{{ copText(summary.current.totals.interestCollectedRegistered) }}</dd></div>
              <div class="figure"><dt>Saldos de apertura registrados</dt><dd>{{ copText(summary.current.totals.openingPrincipal) }}</dd></div>
              <div class="figure"><dt>Desembolsos registrados</dt><dd>{{ copText(summary.current.totals.disbursedPrincipalRegistered) }}</dd></div>
              <div class="figure"><dt>Cuentas</dt><dd>{{ summary.current.totals.receivablesCount.active }} activas · {{ summary.current.totals.receivablesCount.paid }} saldadas · {{ summary.current.totals.receivablesCount.cancelled }} anuladas</dd></div>
            </dl>
            <p class="hint">Son saldos registrados: no son liquidez ni saldo bancario. Las anuladas se cuentan pero no suman a los saldos.</p>
            <details class="rp-period">
              <summary>Movimientos del período ({{ summary.periodMovements.from }} a {{ summary.periodMovements.to }})</summary>
              <p class="hint">{{ cashNotice }}</p>
              @if (summary.periodMovements.months.length) {
                <div class="table-wrap">
                  <table>
                    <caption class="hint">Capital desembolsado, capital recuperado e intereses cobrados por mes. «Aprox.» indica meses con fechas solo de mes.</caption>
                    <thead><tr><th scope="col">Mes</th><th scope="col">Desembolsos</th><th scope="col">Capital recuperado</th><th scope="col">Intereses cobrados</th></tr></thead>
                    <tbody>
                      @for (row of summary.periodMovements.months; track row.period) {
                        <tr>
                          <th scope="row">{{ row.period }}{{ row.approximate ? ' (aprox.)' : '' }}</th>
                          <td>{{ copText(row.amounts.disbursementsRegistered) }}</td>
                          <td>{{ copText(row.amounts.principalRecoveredRegistered) }}</td>
                          <td>{{ copText(row.amounts.interestCollectedRegistered) }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else {
                <p class="meta">Sin movimientos con fecha en el período.</p>
              }
              <p class="hint">Aparte, sin mes asignado: solo año {{ summary.periodMovements.yearOnlyWithinRange.movementsCount }} · fechas parciales {{ summary.periodMovements.partialOverlapWithRange.movementsCount }} · sin fecha {{ summary.periodMovements.undated.movementsCount }} movimientos.</p>
            </details>
          }
        </section>

        <section aria-labelledby="rp-list-title" class="page-shell">
          <h2 id="rp-list-title">Cuentas por cobrar</h2>
          <div class="toolbar">
            <label class="field">
              <span>Estado</span>
              <select id="rp-state" [value]="stateValue()" (change)="setState($any($event.target).value)">
                <option value="ACTIVE">Activas</option>
                <option value="PAID">Saldadas</option>
                <option value="CANCELLED">Anuladas</option>
                <option value="">Todas</option>
              </select>
            </label>
            <label class="field">
              <span>Ordenar por</span>
              <select id="rp-sort" [value]="sort()" (change)="setSort($any($event.target).value)">
                <option value="outstanding-desc">Mayor capital pendiente</option>
                <option value="name-asc">Nombre</option>
              </select>
            </label>
          </div>

          @if (store.isLoading()) {
            <p class="meta rp-loading" role="status" aria-live="polite">Cargando cuentas por cobrar…</p>
          } @else if (listError(); as text) {
            <div class="panel ef-alert error" role="alert">{{ text }} <button class="button secondary rp-retry" type="button" (click)="reload()">Reintentar</button></div>
          } @else if (!store.receivables().length) {
            <p class="meta rp-empty">No hay cuentas por cobrar{{ stateValue() ? ' con este estado' : '' }}. @if (canWrite()) { Crea la primera con «Nueva cuenta por cobrar». }</p>
          } @else {
            <ul class="cards">
              @for (item of store.receivables(); track item.id) {
                <li class="card" [class.inactive]="item.state !== 'ACTIVE'">
                  <h3><a [routerLink]="[item.id]">{{ item.name }}</a></h3>
                  <span class="meta">{{ item.counterpartyName }} · <span class="badge" [class.inactive]="item.state !== 'ACTIVE'">{{ stateLabel(item.state) }}</span></span>
                  <span class="meta">Capital pendiente actual</span>
                  <span class="outstanding">{{ copText(item.amounts.outstandingPrincipal) }}</span>
                  <span class="meta">Recuperado desde el registro: {{ copText(item.amounts.recoveredPrincipalRegistered) }}</span>
                  <span class="meta">Intereses cobrados (registrados): {{ copText(item.amounts.interestCollectedRegistered) }}</span>
                </li>
              }
            </ul>
            @if (store.pagination().totalPages > 1) {
              <nav class="actions" aria-label="Paginación">
                <button class="button secondary rp-prev" type="button" [disabled]="store.pagination().page <= 0" (click)="goTo(store.pagination().page - 1)">Anterior</button>
                <span class="meta">Página {{ store.pagination().page + 1 }} de {{ store.pagination().totalPages }}</span>
                <button class="button secondary rp-next" type="button" [disabled]="store.pagination().page + 1 >= store.pagination().totalPages" (click)="goTo(store.pagination().page + 1)">Siguiente</button>
              </nav>
            }
          }
        </section>
      }
    </section>
  `
})
export class ReceivablesPageComponent {
  protected readonly store = inject(ReceivablesStore);
  private readonly accountStore = inject(AccountStore);

  protected readonly notLiquidity = NOT_LIQUIDITY_NOTICE;
  protected readonly cashNotice = CASH_GENERAL_FLOW_NOTICE;
  protected readonly copText = copText;
  protected readonly stateLabel = stateLabel;
  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly canWrite = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  readonly stateValue = signal<ReceivableState | ''>('ACTIVE');
  readonly sort = signal<SortOption>('outstanding-desc');
  readonly listError = signal<string | null>(null);
  readonly summaryError = signal<string | null>(null);
  readonly unavailable = signal(false);

  constructor() {
    effect(() => {
      if (this.accountId()) {
        untracked(() => this.reloadAll());
      }
    });
  }

  reloadAll(): void {
    this.reload();
    this.loadSummary();
  }

  private loadSummary(): void {
    this.summaryError.set(null);
    this.store
      .loadSummary(this.accountId())
      .pipe(take(1))
      .subscribe({ error: (error: unknown) => this.summaryError.set(receivableErrorMessage(error, 'No se pudo cargar el resumen.')) });
  }

  reload(page = 0): void {
    this.listError.set(null);
    this.unavailable.set(false);
    this.store.stateFilter.set(this.stateValue() || null);
    this.store
      .loadReceivables(this.accountId(), {
        page,
        state: this.stateValue() || null,
        sort: this.sort() === 'name-asc' ? 'name' : 'outstanding',
        descending: this.sort() === 'outstanding-desc'
      })
      .pipe(take(1))
      .subscribe({
        error: (error: unknown) => {
          if (isModuleUnavailable(error)) {
            this.unavailable.set(true);
            return;
          }
          this.listError.set(receivableErrorMessage(error, 'No se pudieron cargar las cuentas por cobrar.'));
        }
      });
  }

  setState(value: string): void {
    this.stateValue.set(value as ReceivableState | '');
    this.reload();
  }

  setSort(value: string): void {
    this.sort.set(value as SortOption);
    this.reload();
  }

  goTo(page: number): void {
    this.reload(page);
  }

  protected trackItem(item: ReceivableView): number {
    return item.id;
  }
}
