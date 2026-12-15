import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { take } from 'rxjs';

import { flowsRange } from '../../core/financial-flows/financial-flows.utils';
import { assetErrorMessage } from '../../core/assets/assets-errors';
import { changeExplanationLabel, changeLines, money, netWorthWarningText } from '../../core/net-worth/net-worth.utils';
import { CHANGE_FLOW_LABELS, CHANGE_VALUATION_LABELS } from '../../shared/labels/domains/net-worth.labels';
import { NetWorthStore } from '../../core/net-worth/net-worth.store';
import { PeriodStore } from '../../core/periods/period.store';
import { todayBogota } from '../../core/liquidity/liquidity.utils';
import { PeriodSelection } from '../../shared/models';
import { PeriodSelectorComponent } from '../../shared/ui/period-selector/period-selector.component';
import { NET_WORTH_STYLES } from './net-worth-styles';

/**
 * EF-12: variación del patrimonio por causa en un período. Flujos financieros + inversión capitalizada, y por separado la variación de valoración
 * (reconocimiento, revalorización, ajuste de participación, venta). La diferencia entre saldos y flujos se explica por causas; nunca hay una línea de «ajuste».
 */
@Component({
  selector: 'ef-net-worth-changes',
  standalone: true,
  imports: [PeriodSelectorComponent],
  styles: [NET_WORTH_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="nwc-title" data-testid="net-worth-changes">
      <h2 id="nwc-title">Cómo cambió tu patrimonio</h2>
      <form class="toolbar" (submit)="$event.preventDefault(); load()" aria-label="Período de variación patrimonial">
        <ef-period-selector [selection]="selection()" (selectionChange)="selection.set($event)" ariaLabel="Período de la variación patrimonial" />
        <button class="button btn-info" type="submit" data-testid="changes-load" [disabled]="store.changesLoading()" [attr.aria-busy]="store.changesLoading() ? 'true' : null">{{ store.changesLoading() ? 'Consultando…' : 'Consultar' }}</button>
      </form>
      @if (problem(); as text) {
        <p class="error" role="alert" data-testid="changes-range-error">{{ text }}</p>
      } @else if (errorText(); as text) {
        <p class="error" role="alert" data-testid="changes-error">{{ text }} <button type="button" (click)="load()">Reintentar</button></p>
      } @else if (store.changesLoading() && !store.changes()) {
        <p class="meta" role="status" aria-live="polite">Cargando variación patrimonial…</p>
      } @else if (store.changes(); as c) {
        <p class="meta" data-testid="changes-range">Rango: <strong>{{ c.from }}</strong> a <strong>{{ c.to }}</strong>.</p>
        @if (c.completeness !== 'COMPLETE') {
          <section class="notice" role="note" data-testid="changes-partial">
            <strong>Cobertura parcial.</strong>
            @if (c.limitations.length) { <ul class="notes">@for (l of c.limitations; track l.code) { <li>{{ warningText(l) }}</li> }</ul> }
          </section>
        }

        <h3>Por flujos financieros</h3>
        <dl class="summary" data-testid="changes-financial">
          @for (line of financial(); track line.key) { <div class="figure" [attr.data-testid]="'flow-' + line.key"><dt>{{ line.label }}</dt><dd [class.neg]="line.amount < 0">{{ money(line.amount) }}</dd></div> }
          @if (c.totalByFlows != null) { <div class="figure net"><dt>Total por flujos</dt><dd data-testid="total-by-flows" [class.neg]="c.totalByFlows < 0">{{ money(c.totalByFlows) }}</dd></div> }
        </dl>

        <h3>Por valoración de activos</h3>
        <p class="hint">Cambios que no pasan por tu caja: nacen de declarar o corregir valoraciones, ajustar tu participación o vender.</p>
        <dl class="summary" data-testid="changes-valuation">
          @for (line of valuation(); track line.key) { <div class="figure" [attr.data-testid]="'val-' + line.key"><dt>{{ line.label }}</dt><dd [class.neg]="line.amount < 0">{{ money(line.amount) }}</dd></div> }
        </dl>

        <h3>Por saldos</h3>
        @if (c.bySnapshots; as s) {
          <dl class="summary" data-testid="changes-snapshots">
            <div class="figure"><dt>Patrimonio inicial</dt><dd>{{ money(s.start) }}</dd></div>
            <div class="figure"><dt>Patrimonio final</dt><dd>{{ money(s.end) }}</dd></div>
            <div class="figure net"><dt>Variación por saldos</dt><dd data-testid="snapshot-delta" [class.neg]="s.delta < 0">{{ money(s.delta) }}</dd></div>
          </dl>
          <div class="figure" data-testid="changes-difference">
            <strong>Diferencia explicada: {{ c.difference != null ? money(c.difference) : 'No calculable' }}</strong>
            @if (c.explanations.length) {
              <ul class="notes">@for (e of c.explanations; track e.code) { <li [attr.data-testid]="'explanation-' + e.code">{{ explanation(e) }}@if (e.amount != null) { : {{ money(e.amount) }} }</li> }</ul>
            } @else {
              <p class="hint" data-testid="no-difference">Los saldos y los flujos coinciden: no hay diferencia por explicar.</p>
            }
          </div>
        } @else {
          <p class="notice" role="note" data-testid="changes-no-snapshots">La variación por saldos no está disponible: falta el saldo de apertura al inicio del rango.</p>
        }
      }
    </section>
  `
})
export class NetWorthChangesComponent {
  readonly accountId = input.required<number>();

  protected readonly store = inject(NetWorthStore);
  private readonly periodStore = inject(PeriodStore);
  readonly today = todayBogota();
  readonly selection = signal<PeriodSelection>(this.defaultSelection());
  readonly problem = signal<string | null>(null);

  protected readonly money = money;
  protected readonly warningText = netWorthWarningText;
  protected readonly explanation = changeExplanationLabel;
  protected readonly errorText = computed(() => (this.store.changesError() ? assetErrorMessage(this.store.changesError()) : null));
  protected readonly financial = computed(() => changeLines(this.store.changes()?.financialByFlows, CHANGE_FLOW_LABELS));
  protected readonly valuation = computed(() => changeLines(this.store.changes()?.assetsByValuation, CHANGE_VALUATION_LABELS));

  constructor() {
    effect(() => {
      const id = this.accountId();
      untracked(() => {
        this.periodStore.ensureLoaded(id).pipe(take(1)).subscribe({ error: () => undefined });
        this.load();
      });
    });
  }

  load(): void {
    const selected = this.selection();
    const day = Number(selected.cycleStartDay);
    if (selected.periodType === 'RETROSPECTIVE_CYCLE' && !(Number.isInteger(day) && day >= 1 && day <= 28)) {
      this.problem.set('Indica el día de inicio del ciclo retrospectivo (1 a 28) antes de consultar.');
      return;
    }
    const range = flowsRange(selected, this.periodStore.entries(), 'ONE', this.today);

    if (!range) {
      this.problem.set('El período elegido empieza en el futuro. Elige un período que ya haya comenzado.');
      return;
    }
    this.problem.set(null);
    this.store.loadChanges(this.accountId(), range.from, range.to).pipe(take(1)).subscribe({ error: () => undefined });
  }

  private defaultSelection(): PeriodSelection {
    const label = this.periodStore.labelForToday();

    return { periodType: this.periodStore.usesCycles() ? 'FINANCIAL_CYCLE' : 'CALENDAR_MONTH', year: label.year, month: label.month, cycleStartDay: 15 };
  }
}
