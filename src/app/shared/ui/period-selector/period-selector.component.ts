import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';

import { PeriodSelection, PeriodType } from '../../models';
import { MONTH_OPTIONS } from '../../../core/periods/period-dates';
import { PeriodStore } from '../../../core/periods/period.store';
import {
  addMonthsToLabel,
  formatPeriodLabel,
  isValidCycleStartDay,
  resolveSelectionPeriod
} from '../../../core/periods/period-resolver';

const MODE_LABELS: Record<PeriodType, string> = {
  CALENDAR_MONTH: 'Calendario',
  FINANCIAL_CYCLE: 'Ciclo financiero',
  RETROSPECTIVE_CYCLE: 'Retrospectivo'
};

let nextId = 0;

/**
 * Selector de período compartido (EF-07). Modos: Calendario / Ciclo financiero (operativo) /
 * Retrospectivo (S uniforme, solo lectura). Con `nullable` admite «Todos» en año y mes.
 */
@Component({
  selector: 'ef-period-selector',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './period-selector.component.scss',
  template: `
    <div class="period-selector" role="group" [attr.aria-label]="ariaLabel()">
      @if (modes().length > 1) {
        <label class="ps-field">
          <span>Tipo de período</span>
          <select [id]="id + '-mode'" [value]="selection().periodType" (change)="onMode($any($event.target).value)">
            @for (mode of modes(); track mode) {
              <option [value]="mode" [selected]="mode === selection().periodType">{{ modeLabel(mode) }}</option>
            }
          </select>
        </label>
      }

      @if (selection().periodType === 'RETROSPECTIVE_CYCLE') {
        <label class="ps-field ps-day">
          <span>Día de inicio</span>
          <input
            type="number"
            min="1"
            max="28"
            [id]="id + '-day'"
            [value]="selection().cycleStartDay"
            (change)="onDay($any($event.target).value)"
            aria-describedby="{{ id }}-hint">
        </label>
      }

      <div class="ps-nav">
        <button
          type="button"
          class="ps-step"
          aria-label="Período anterior"
          [disabled]="disabled() || !hasMonth()"
          (click)="step(-1)">
          &#x2039;
        </button>
        <label class="ps-field ps-year">
          <span>Año</span>
          <select [id]="id + '-year'" (change)="onYear($any($event.target).value)" [disabled]="disabled()">
            @if (nullable()) {
              <option value="" [selected]="selection().year === null">Todos</option>
            }
            @for (year of yearOptions(); track year) {
              <option [value]="year" [selected]="year === selection().year">{{ year }}</option>
            }
          </select>
        </label>
        <label class="ps-field ps-month">
          <span>Mes</span>
          <select
            [id]="id + '-month'"
            (change)="onMonth($any($event.target).value)"
            [disabled]="disabled() || (nullable() && selection().year === null)">
            @if (nullable()) {
              <option value="" [selected]="selection().month === null">{{ nullableMonthLabel() }}</option>
            }
            @for (month of monthOptions; track month.value) {
              <option [value]="month.value" [selected]="month.value === selection().month">{{ month.label }}</option>
            }
          </select>
        </label>
        <button
          type="button"
          class="ps-step"
          aria-label="Período siguiente"
          [disabled]="disabled() || !hasMonth()"
          (click)="step(1)">
          &#x203a;
        </button>
      </div>

      <p class="ps-label" [id]="id + '-hint'" aria-live="polite">
        @if (periodText(); as text) {
          <strong>{{ text }}</strong>
        } @else {
          <span class="ps-muted">{{ emptyText() }}</span>
        }
      </p>

      @if (period()?.transition) {
        <p class="ps-notice" role="status">
          Ciclo de transición: dura {{ period()?.days }} días porque cambió el día de inicio.
        </p>
      }
      @if (selection().periodType === 'RETROSPECTIVE_CYCLE') {
        <p class="ps-help">Consulta de solo lectura con día de inicio uniforme; no usa vigencias ni modifica presupuestos.</p>
      }
    </div>
  `
})
export class PeriodSelectorComponent {
  private readonly periodStore = inject(PeriodStore);

  readonly id = `ef-ps-${nextId++}`;
  readonly monthOptions = MONTH_OPTIONS;

  readonly selection = model.required<PeriodSelection>();
  readonly allowedModes = input<PeriodType[]>(['CALENDAR_MONTH', 'FINANCIAL_CYCLE', 'RETROSPECTIVE_CYCLE']);
  /** Permite «Todos» en año y mes (filtros opcionales). */
  readonly nullable = input(false);
  readonly nullableMonthLabel = input('Todo el año');
  readonly disabled = input(false);
  readonly ariaLabel = input('Selector de período');

  /** Modos ofrecidos: el ciclo operativo solo si la cuenta usa ciclos (o ya está seleccionado). */
  readonly modes = computed<PeriodType[]>(() => {
    const current = this.selection().periodType;
    const usesCycles = this.periodStore.usesCycles();

    return this.allowedModes().filter((mode) => mode !== 'FINANCIAL_CYCLE' || usesCycles || current === mode);
  });

  readonly yearOptions = computed(() => {
    const base = this.periodStore.labelForToday().year;
    const years = new Set<number>();

    for (let year = base + 5; year >= base - 10; year -= 1) {
      years.add(year);
    }

    const selected = this.selection().year;
    if (selected) {
      years.add(selected);
    }

    return Array.from(years).sort((a, b) => b - a);
  });

  readonly hasMonth = computed(() => Boolean(this.selection().year && this.selection().month));

  readonly period = computed(() => resolveSelectionPeriod(this.selection(), this.periodStore.entries()));

  readonly periodText = computed(() => {
    const period = this.period();
    return period ? formatPeriodLabel(period, { alwaysRange: this.selection().periodType !== 'CALENDAR_MONTH' }) : '';
  });

  readonly emptyText = computed(() => (this.selection().year ? 'Todos los meses del año' : 'Sin período seleccionado'));

  modeLabel(mode: PeriodType): string {
    return MODE_LABELS[mode];
  }

  onMode(value: string): void {
    const periodType = value as PeriodType;
    this.selection.update((current) => this.fill({ ...current, periodType }));
  }

  onDay(value: string): void {
    const day = Number(value);

    if (isValidCycleStartDay(day)) {
      this.selection.update((current) => ({ ...current, cycleStartDay: day }));
    }
  }

  onYear(value: string): void {
    const year = value ? Number(value) : null;
    this.selection.update((current) => this.fill({ ...current, year, month: year ? current.month : null }));
  }

  onMonth(value: string): void {
    const month = value ? Number(value) : null;
    this.selection.update((current) => this.fill({ ...current, month }));
  }

  step(delta: number): void {
    const { year, month } = this.selection();

    if (!year || !month) {
      return;
    }

    const next = addMonthsToLabel({ year, month }, delta);
    this.selection.update((current) => ({ ...current, year: next.year, month: next.month }));
  }

  /** Sin «Todos»: si falta año o mes, se rellena con el período actual de la cuenta. */
  private fill(selection: PeriodSelection): PeriodSelection {
    if (this.nullable()) {
      return selection;
    }

    const today = this.periodStore.labelForToday();
    return { ...selection, year: selection.year ?? today.year, month: selection.month ?? today.month };
  }
}
