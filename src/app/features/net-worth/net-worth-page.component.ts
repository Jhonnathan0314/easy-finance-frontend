import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { assetErrorMessage } from '../../core/assets/assets-errors';
import { AssetsStore } from '../../core/assets/assets.store';
import { ageText, kindLabel, percentText, recognitionLabel } from '../../core/assets/assets.utils';
import { completenessLabel, isComplete } from '../../core/financial-flows/financial-flows.utils';
import { todayBogota } from '../../core/liquidity/liquidity.utils';
import { NetWorthStore } from '../../core/net-worth/net-worth.store';
import { EXCLUDING_LIQUIDITY_LABEL, EXCLUDING_LIQUIDITY_LIMITATION, FUNDS_NOTE, NET_WORTH_LABEL, hasTotal, money, netWorthWarningText } from '../../core/net-worth/net-worth.utils';
import { AccountStore } from '../../core/state/account.store';
import { NetWorthChangesComponent } from './net-worth-changes.component';
import { NET_WORTH_STYLES } from './net-worth-styles';

/**
 * EF-12: «Patrimonio». Composición a una fecha: liquidez + por cobrar + activos no financieros − deudas − tarjetas. Si la liquidez no es calculable
 * `totalNetWorth` es null y se muestra «Patrimonio sin liquidez» con su limitación, nunca como patrimonio total. Solo lectura.
 */
@Component({
  selector: 'ef-net-worth-page',
  standalone: true,
  imports: [RouterLink, NetWorthChangesComponent],
  styles: [NET_WORTH_STYLES],
  template: `
    <section class="page-shell" aria-labelledby="nw-title" data-testid="net-worth-page">
      <header>
        <h1 id="nw-title" class="page-title">Patrimonio neto</h1>
        <p class="page-subtitle">Lo que tienes menos lo que debes: dinero, por cobrar y activos no financieros, menos deudas y tarjetas. Es una lectura derivada; no modifica tus datos.</p>
      </header>
      <nav class="actions" aria-label="Secciones de patrimonio">
        <a class="button secondary" [routerLink]="['/app/accounts', accountId(), 'assets']" data-testid="nav-assets">Activos</a>
        <a class="button secondary" [routerLink]="['/app/accounts', accountId(), 'financial-flows']">Flujos financieros</a>
      </nav>
      <form class="panel toolbar" (submit)="$event.preventDefault(); load()" aria-label="Fecha de consulta del patrimonio">
        <label class="field"><span>Al cierre de</span><input type="date" [max]="today" [value]="asOf()" data-testid="asof" (change)="asOf.set($any($event.target).value)"></label>
        <button class="button btn-info" type="submit" data-testid="load-net-worth" [disabled]="store.viewLoading()" [attr.aria-busy]="store.viewLoading() ? 'true' : null">{{ store.viewLoading() ? 'Consultando…' : 'Consultar' }}</button>
      </form>

      @if (errorText(); as text) {
        <p class="error" role="alert" data-testid="net-worth-error">{{ text }} <button type="button" (click)="load()">Reintentar</button></p>
      } @else if (store.viewLoading() && !store.view()) {
        <p class="meta" role="status" aria-live="polite">Cargando patrimonio…</p>
      } @else if (store.view(); as v) {
        <section class="stack" aria-label="Avisos del cálculo" data-testid="net-worth-notices">
          @if (complete(v.completeness)) {
            <p class="success" role="status" data-testid="coverage-complete">{{ completeness(v.completeness) }}.</p>
          } @else {
            <section class="notice" role="note" data-testid="coverage-partial">
              <strong>{{ completeness(v.completeness) }}: la cifra no se puede declarar completa.</strong>
              @if (v.limitations.length) { <ul class="notes" data-testid="limitations">@for (l of v.limitations; track l.code) { <li [attr.data-testid]="'limitation-' + l.code">{{ warningText(l) }}</li> }</ul> }
            </section>
          }
          @if (v.structuralWarnings.length) {
            <section class="info" role="note" data-testid="structural-warnings"><ul class="notes">@for (w of v.structuralWarnings; track w.code) { <li [attr.data-testid]="'structural-' + w.code">{{ warningText(w) }}</li> }</ul></section>
          }
          @if (v.dataWarnings.length) {
            <section class="notice" role="note" data-testid="data-warnings"><ul class="notes">@for (w of v.dataWarnings; track w.code) { <li [attr.data-testid]="'data-' + w.code">{{ warningText(w) }}</li> }</ul></section>
          }
        </section>

        <section class="panel stack" aria-labelledby="nw-comp-title" data-testid="composition">
          <h2 id="nw-comp-title">Composición al {{ v.asOf }}</h2>
          <dl class="summary">
            <div class="figure"><dt>Liquidez</dt><dd data-testid="nw-liquidity">{{ money(v.components.liquidity) }}</dd>@if (v.fundsReservedWithinLiquidity != null) { <small data-testid="funds-note">{{ fundsNote }} Reservado: {{ money(v.fundsReservedWithinLiquidity) }} (dentro de la liquidez).</small> }</div>
            <div class="figure"><dt>+ Por cobrar (capital)</dt><dd data-testid="nw-receivables">{{ money(v.components.receivablesPrincipal) }}</dd></div>
            <div class="figure"><dt>+ Activos no financieros</dt><dd data-testid="nw-assets">{{ money(v.components.nonFinancialAssets) }}</dd><small>Última valoración × tu participación; sin sumar mejoras posteriores.</small></div>
            <div class="figure liability"><dt>− Deudas vinculadas a un activo</dt><dd data-testid="nw-debts-linked">{{ money(v.components.debtsPrincipal.linked) }}</dd></div>
            <div class="figure liability"><dt>− Deudas sin vincular</dt><dd data-testid="nw-debts-unlinked">{{ money(v.components.debtsPrincipal.unlinked) }}</dd></div>
            <div class="figure liability"><dt>− Deuda de tarjetas</dt><dd data-testid="nw-cards">{{ money(v.components.cardLiabilities) }}</dd></div>
            @if (total(); as t) {
              <div class="figure net"><dt>= {{ totalLabel }}</dt><dd data-testid="nw-total" [class.neg]="t.value < 0">{{ money(t.value) }}</dd></div>
            } @else {
              <div class="figure alt" data-testid="nw-excluding-liquidity-block">
                <dt>{{ excludingLabel }}</dt><dd data-testid="nw-excluding-liquidity" [class.neg]="v.netWorthExcludingLiquidity < 0">{{ money(v.netWorthExcludingLiquidity) }}</dd>
                <small>Activos no financieros + por cobrar − deudas − tarjetas.</small>
              </div>
              <div class="figure net"><dt>{{ totalLabel }}</dt><dd data-testid="nw-total-missing">No calculable</dd></div>
            }
          </dl>
          @if (!total()) { <p class="notice" role="note" data-testid="excluding-liquidity-limitation">{{ excludingLimitation }}</p> }
          <p class="hint" data-testid="other-liabilities-note">Otros pasivos (impuestos, garantías…) no se modelan por diseño y no están en la cifra.</p>
        </section>

        @if (v.reconciliationToFinancialPosition; as r) {
          <section class="panel stack" aria-labelledby="nw-rec-title" data-testid="reconciliation">
            <h2 id="nw-rec-title">Conciliación con la posición financiera</h2>
            <p class="meta">Posición financiera (liquidez + por cobrar − deudas − tarjetas, de Flujos financieros) + activos no financieros = patrimonio total.</p>
            <dl class="summary">
              <div class="figure"><dt>Posición financiera</dt><dd data-testid="rec-financial">{{ money(r.financialNetPosition) }}</dd></div>
              <div class="figure"><dt>+ Activos no financieros</dt><dd data-testid="rec-assets">{{ money(r.nonFinancialAssets) }}</dd></div>
              <div class="figure net"><dt>= {{ totalLabel }}</dt><dd data-testid="rec-total">{{ money(r.totalNetWorth) }}</dd></div>
            </dl>
          </section>
        }

        <section class="panel stack" aria-labelledby="nw-assets-title" data-testid="assets-breakdown">
          <h2 id="nw-assets-title">Activos que componen el patrimonio</h2>
          @if (v.assets.length === 0) {
            <p class="meta" data-testid="assets-empty">No hay activos registrados. <a [routerLink]="['/app/accounts', accountId(), 'assets']">Registrar un activo</a></p>
          } @else {
            <div class="table-wrap">
              <table>
                <caption class="sr-only">Activos y su valor</caption>
                <thead><tr><th scope="col">Activo</th><th scope="col">Estado</th><th scope="col" class="num">Valor atribuible</th><th scope="col" class="num">Participación</th><th scope="col">Valoración</th><th scope="col" class="num">Deuda vinculada</th><th scope="col" class="num">Neto del activo</th><th scope="col" class="num">Aún sin valorar (info)</th></tr></thead>
                <tbody>
                  @for (a of v.assets; track a.assetId) {
                    <tr [attr.data-testid]="'nw-asset-' + a.assetId">
                      <th scope="row">{{ a.name }}<br><small class="hint">{{ kind(a.kind) }}</small></th>
                      <td>{{ recognition(a.recognition) }}</td>
                      <td class="num">{{ a.recognition !== 'RECOGNIZED' ? 'No aplica' : a.attributableValue != null ? money(a.attributableValue) : 'Sin información' }}</td>
                      <td class="num">{{ percent(a.ownershipPercent) }}</td>
                      <td>{{ age(a) }}@if (a.stale) { <br><span class="badge warn">Desactualizada</span> }</td>
                      <td class="num">{{ a.linkedDebtRemaining != null ? money(a.linkedDebtRemaining) : 'No aplica' }}</td>
                      <td class="num">{{ a.equity != null ? money(a.equity) : 'Sin información' }}</td>
                      <td class="num">{{ (a.investmentNotYetValued ?? 0) > 0 || (a.improvementsSinceValuation ?? 0) > 0 ? money((a.investmentNotYetValued ?? 0) + (a.improvementsSinceValuation ?? 0)) : 'Sin información' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="hint">«Aún sin valorar» es informativo: mejoras y adquisiciones posteriores a la última valoración. No forman parte del valor atribuible.</p>
          }
        </section>

        @if (v.byOwner.length) {
          <section class="panel stack" aria-labelledby="nw-owner-title" data-testid="by-owner">
            <h2 id="nw-owner-title">Por titular</h2>
            <ul class="plain">
              @for (o of v.byOwner; track $index) { <li [attr.data-testid]="'owner-' + (o.participantId ?? 'household')">{{ ownerName(o.participantId) }}: {{ money(o.value) }}</li> }
            </ul>
          </section>
        }
      }

      @if (accountId(); as id) { <ef-net-worth-changes [accountId]="id" /> }
    </section>
  `
})
export class NetWorthPageComponent {
  protected readonly store = inject(NetWorthStore);
  private readonly accountStore = inject(AccountStore);
  private readonly assetsStore = inject(AssetsStore);
  protected readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly today = todayBogota();
  readonly asOf = signal(todayBogota());

  protected readonly totalLabel = NET_WORTH_LABEL;
  protected readonly excludingLabel = EXCLUDING_LIQUIDITY_LABEL;
  protected readonly excludingLimitation = EXCLUDING_LIQUIDITY_LIMITATION;
  protected readonly fundsNote = FUNDS_NOTE;
  protected readonly money = money;
  protected readonly percent = percentText;
  protected readonly kind = kindLabel;
  protected readonly recognition = recognitionLabel;
  protected readonly warningText = netWorthWarningText;
  protected readonly completeness = completenessLabel;
  protected readonly complete = isComplete;
  protected readonly age = (a: { valuationDate: string | null; stale: boolean }) => (a.valuationDate ? ageText({ valuationDate: a.valuationDate, ageMonths: null, stale: false }) : 'Sin valoración');
  protected readonly errorText = computed(() => (this.store.viewError() ? assetErrorMessage(this.store.viewError()) : null));
  /** Solo hay patrimonio total cuando el backend lo calcula (la liquidez es calculable); si no, jamás se sustituye por otra cifra. */
  protected readonly total = computed(() => {
    const v = this.store.view();

    return hasTotal(v) ? { value: v!.totalNetWorth as number } : null;
  });

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => {
          this.assetsStore.loadSupport(id).pipe(take(1)).subscribe();
          this.load();
        });
      }
    });
  }

  load(): void {
    const id = this.accountId();
    if (id) {
      this.store.load(id, this.asOf() === this.today ? null : this.asOf()).pipe(take(1)).subscribe({ error: () => undefined });
    }
  }

  protected ownerName(id: number | null): string {
    return this.assetsStore.participantName(id);
  }
}
