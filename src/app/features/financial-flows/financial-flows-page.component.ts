import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { FinancialFlowsStore } from '../../core/financial-flows/financial-flows.store';
import { FlowsQuery } from '../../core/financial-flows/financial-flows.models';
import {
  FlowsScope,
  NET_WORTH_SCOPE_LABEL,
  SCOPE_OPTIONS,
  bridgeLabel,
  copText,
  coverageLabel,
  flowsErrorMessage,
  flowsRange
} from '../../core/financial-flows/financial-flows.utils';
import { todayBogota } from '../../core/liquidity/liquidity.utils';
import { PeriodStore } from '../../core/periods/period.store';
import { AccountStore } from '../../core/state/account.store';
import { PeriodSelection } from '../../shared/models';
import { PeriodSelectorComponent } from '../../shared/ui/period-selector/period-selector.component';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';
import { FinancialEventsComponent } from './financial-events.component';
import { FinancialPositionComponent } from './financial-position.component';
import { FlowNoticesComponent } from './flow-notices.component';
import { PeriodFlowsComponent } from './period-flows.component';
import { DateEsPipe } from '../../shared/format/format.pipes';

/**
 * EF-09: «Flujos financieros». Tres bloques rotulados (consumo económico, flujo de caja, variación patrimonial FINANCIERA), puente con el legado,
 * cobertura, posición financiera y libro de eventos. Solo lectura. No modifica las cifras del dashboard legado.
 */
@Component({
  selector: 'ef-financial-flows-page',
  standalone: true,
  imports: [RouterLink, PeriodSelectorComponent, FlowNoticesComponent, PeriodFlowsComponent, FinancialPositionComponent, FinancialEventsComponent, DateEsPipe],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="page-shell" aria-labelledby="ff-title" data-testid="financial-flows-page">
      <header>
        <h1 id="ff-title" class="page-title">Flujos financieros</h1>
        <p class="page-subtitle">Consumo económico, flujo de caja y variación del {{ scope }}. Es una lectura derivada: no modifica tus datos ni el dashboard.</p>
      </header>

      <p class="info" role="note" data-testid="legacy-note">
        Esta pantalla usa una clasificación nueva: el <strong>consumo económico</strong> no es igual al «consumo conceptual» (legado) del dashboard ni a la caja legada.
        Abajo verás el puente que explica la diferencia.
      </p>

      <form class="panel toolbar" (submit)="$event.preventDefault(); load()" aria-label="Filtros de flujos financieros">
        <ef-period-selector [selection]="selection()" (selectionChange)="selection.set($event)" ariaLabel="Período de flujos financieros" />
        <label class="field">
          <span>Alcance</span>
          <select data-testid="scope-select" (change)="scopeValue.set($any($event.target).value)">
            @for (option of scopeOptions; track option.value) {
              <option [value]="option.value" [selected]="option.value === scopeValue()">{{ option.label }}</option>
            }
          </select>
        </label>
        <button class="button btn-info" type="submit" data-testid="load-flows" [disabled]="store.flowsLoading()" [attr.aria-busy]="store.flowsLoading() ? 'true' : null">{{ store.flowsLoading() ? 'Consultando…' : 'Consultar' }}</button>
      </form>

      @if (rangeProblem(); as problem) {
        <p class="error" role="alert" data-testid="range-error">{{ problem }}</p>
      } @else if (range(); as r) {
        <p class="meta" aria-live="polite" data-testid="flows-range">Rango consultado: <strong>{{ r.from | dateEs }}</strong> a <strong>{{ r.to | dateEs }}</strong>.</p>
        <p class="meta" data-testid="flows-basis-note">Ingresos y entradas de esta pantalla: por fecha del movimiento (no por período asignado). Para el resultado por período financiero, consulta el <a [routerLink]="dashboardLink()" data-testid="link-dashboard">Resumen general</a>.</p>
        @if (r.clamped) {
          <p class="info" role="note" data-testid="range-clamped">El período termina en el futuro: se muestra hasta hoy.</p>
        }
      }

      @if (errorText(); as text) {
        <p class="error" role="alert" data-testid="flows-error">{{ text }} <button type="button" (click)="load()">Reintentar</button></p>
      } @else if (store.flowsLoading() && !store.flows()) {
        <p class="meta" role="status" aria-live="polite" data-testid="flows-loading">Cargando flujos financieros…</p>
      } @else if (store.flows(); as flows) {
        <ef-flow-notices [completeness]="flows.completeness" [limitations]="flows.limitations" [structuralWarnings]="flows.structuralWarnings" [dataWarnings]="flows.dataWarnings" />

        <ef-period-flows [data]="flows.total" [totalNetWorth]="flows.totalNetWorth" />

        @if (flows.periods.length) {
          <section class="panel stack" aria-labelledby="ff-periods-title" data-testid="periods-breakdown">
            <h2 id="ff-periods-title">Desglose por período</h2>
            <div class="table-wrap">
              <table>
                <caption class="sr-only">Indicadores por período</caption>
                <thead>
                  <tr><th scope="col">Período</th><th scope="col" class="num">Consumo económico</th><th scope="col" class="num">Resultado económico</th><th scope="col" class="num">Variación de liquidez</th><th scope="col" class="num">Variación patrimonial (flujos)</th></tr>
                </thead>
                <tbody>
                  @for (p of flows.periods; track p.period?.start) {
                    <tr [attr.data-testid]="'period-row-' + p.period?.start">
                      <th scope="row">{{ p.period?.label || p.period?.start }}<br><span class="hint">{{ p.period?.start }} a {{ p.period?.end }}</span></th>
                      <td class="num">{{ money(p.consumption.total) }}</td>
                      <td class="num" [class.neg]="p.economicResult < 0">{{ money(p.economicResult) }}</td>
                      <td class="num">{{ p.cash ? money(p.cash.netLiquidityChange) : 'Sin caja' }}</td>
                      <td class="num">{{ money(p.financialNetWorthChange.byFlows.total) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }

        <section class="panel stack" aria-labelledby="ff-bridge-title" data-testid="legacy-bridge">
          <h2 id="ff-bridge-title">Puente con la caja legada</h2>
          <p class="hint">Cómo pasar de la salida de caja legada al consumo económico de esta pantalla, para que no existan «tres verdades» sin explicación.</p>
          @if (flows.legacyBridge.length) {
            <div class="table-wrap">
              <table>
                <caption class="sr-only">Puente caja legada a consumo económico</caption>
                <tbody>
                  @for (line of flows.legacyBridge; track line.code) {
                    <tr [attr.data-testid]="'bridge-' + line.code"><th scope="row">{{ bridgeText(line) }}</th><td class="num">{{ money(line.amount) }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="meta">Sin líneas de puente para este rango.</p>
          }
        </section>

        <section class="panel stack" aria-labelledby="ff-coverage-title" data-testid="coverage">
          <h2 id="ff-coverage-title">Cobertura</h2>
          @if (flows.coverage; as c) {
            <ul>
              <li data-testid="coverage-consumption">Consumo: {{ cov(c.consumption) }}.</li>
              <li data-testid="coverage-cash">Flujo de caja: {{ cov(c.cash) }}@if (c.cashFrom) { ({{ c.cashFrom }}) }.</li>
              <li data-testid="coverage-snapshots">Variación por saldos: {{ cov(c.netWorthBySnapshots) }}.</li>
              <li data-testid="coverage-balances">Saldo de deudas y por cobrar: {{ cov(c.debtsAndReceivablesBalance) }}.</li>
            </ul>
          }
          <p class="hint">Los flujos de caja y los saldos de liquidez parten del corte de aperturas de Liquidez; nunca se reconstruyen datos anteriores.</p>
          <a [routerLink]="liquidityLink()" data-testid="link-liquidity">Ir a Liquidez</a>
        </section>
      }

      @if (range(); as r) {
        <ef-financial-position [data]="store.position()" [loading]="store.positionLoading()" [error]="positionErrorText()" />
        @if (accountId(); as id) {
          <ef-financial-events [accountId]="id" [from]="r.from" [to]="r.to" />
        }
      }
    </section>
  `
})
export class FinancialFlowsPageComponent {
  protected readonly store = inject(FinancialFlowsStore);
  private readonly accountStore = inject(AccountStore);
  private readonly periodStore = inject(PeriodStore);

  readonly today = todayBogota();
  readonly selection = signal<PeriodSelection>(this.defaultSelection());
  readonly scopeValue = signal<FlowsScope>('ONE');
  /** Rango efectivamente consultado (se fija al consultar, para que el libro de eventos no cambie mientras se edita el selector). */
  readonly appliedRange = signal<ReturnType<typeof flowsRange>>(null);
  readonly requested = signal(false);

  readonly accountId = computed(() => this.accountStore.selectedAccountId());
  protected readonly dashboardLink = computed(() => ['/app/accounts', this.accountStore.selectedAccountId() ?? '', 'dashboard']);
  protected readonly liquidityLink = computed(() => ['/app/accounts', this.accountStore.selectedAccountId() ?? '', 'liquidity']);
  readonly range = computed(() => this.appliedRange());
  readonly rangeProblem = signal<string | null>(null);

  protected readonly scope = NET_WORTH_SCOPE_LABEL;
  protected readonly scopeOptions = SCOPE_OPTIONS;
  protected readonly money = copText;
  protected readonly bridgeText = bridgeLabel;
  protected readonly cov = coverageLabel;
  protected readonly errorText = computed(() => {
    const error = this.store.flowsError();

    return error ? flowsErrorMessage(error) : null;
  });
  protected readonly positionErrorText = computed(() => {
    const error = this.store.positionError();

    return error ? flowsErrorMessage(error) : null;
  });

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => {
          this.periodStore.ensureLoaded(id).pipe(take(1)).subscribe({ error: () => undefined });
          this.load();
        });
      }
    });
  }

  load(): void {
    const accountId = this.accountStore.selectedAccountId();
    if (!accountId) {
      return;
    }
    const selected = this.selection();
    const day = Number(selected.cycleStartDay);
    if (selected.periodType === 'RETROSPECTIVE_CYCLE' && !(Number.isInteger(day) && day >= 1 && day <= 28)) {
      // Cualquier agrupación (también TOTAL) exige el día de inicio con ciclo retrospectivo: no se consulta sin él.
      this.appliedRange.set(null);
      this.rangeProblem.set('Indica el día de inicio del ciclo retrospectivo (1 a 28) antes de consultar.');
      return;
    }
    const range = flowsRange(selected, this.periodStore.entries(), this.scopeValue(), this.today);

    if (!range) {
      this.appliedRange.set(null);
      this.rangeProblem.set('El período elegido empieza en el futuro. Elige un período que ya haya comenzado.');
      return;
    }
    this.rangeProblem.set(null);
    this.appliedRange.set(range);
    this.store.loadFlows(accountId, this.query(range)).pipe(take(1)).subscribe({ error: () => undefined });
    this.store.loadPosition(accountId, range.to).pipe(take(1)).subscribe({ error: () => undefined });
  }

  private query(range: NonNullable<ReturnType<typeof flowsRange>>): FlowsQuery {
    const selection = this.selection();

    return {
      from: range.from,
      to: range.to,
      groupBy: range.groupBy,
      periodType: range.groupBy === 'PERIOD' ? selection.periodType : null,
      cycleStartDay: selection.periodType === 'RETROSPECTIVE_CYCLE' ? selection.cycleStartDay : null
    };
  }

  private defaultSelection(): PeriodSelection {
    const label = this.periodStore.labelForToday();

    return { periodType: this.periodStore.usesCycles() ? 'FINANCIAL_CYCLE' : 'CALENDAR_MONTH', year: label.year, month: label.month, cycleStartDay: 15 };
  }
}
