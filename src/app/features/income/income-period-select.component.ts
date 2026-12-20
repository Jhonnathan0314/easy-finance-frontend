import { Component, computed, inject, input, model, signal } from '@angular/core';

import { PeriodStore } from '../../core/periods/period.store';
import { DateEsPipe } from '../../shared/format/format.pipes';
import { IncomeSuggestedPeriod, PeriodSelection } from '../../shared/models';
import { PeriodSelectorComponent } from '../../shared/ui/period-selector/period-selector.component';
import {
  AUTO_PERIOD_KEY,
  BULK_OFFSETS,
  IncomePeriodKey,
  OTHER_PERIOD_KEY,
  SINGLE_OFFSETS,
  labelFromKey,
  offsetLabels,
  periodKey,
  periodText,
  suggestedLabel
} from './income-period';

interface PeriodOption {
  key: IncomePeriodKey;
  text: string;
}

/**
 * CICLOS-01 F1: selector de «Período financiero» de un ingreso. Opción automática (mes siguiente al mes de recepción) y períodos cercanos como asignación explícita. En modo `bulk` no hay una fecha única:
 * el automático se describe de forma genérica y las opciones se centran en el período actual.
 */
@Component({
  selector: 'ef-income-period-select',
  standalone: true,
  imports: [DateEsPipe, PeriodSelectorComponent],
  template: `
    <label class="field">
      <span>{{ label() }}</span>
      <select [attr.data-testid]="'income-period-select'" (change)="onChange($any($event.target).value)">
        @for (option of options(); track option.key) {
          <option [value]="option.key" [selected]="option.key === selectedKey()">{{ option.text }}</option>
        }
      </select>
    </label>
    @if (customMode()) {
      <ef-period-selector
        [allowedModes]="['CALENDAR_MONTH']"
        ariaLabel="Otro período financiero"
        [selection]="customSelection()"
        (selectionChange)="onCustom($event)"
      />
    }
    @if (showNote()) {
      <p class="ef-meta" data-testid="income-period-note">
        @if (bulk()) {
          El período solo afecta al análisis presupuestario; la fecha de recepción de cada ingreso no cambia.
        } @else {
          El dinero se registra el {{ date() | dateEs }} en caja; el período solo afecta al análisis presupuestario. El automático es el mes siguiente al de recepción.
        }
      </p>
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: 0.35rem;
        min-width: 0;
      }

      .field {
        display: grid;
        gap: 0.35rem;
        min-width: 0;
      }

      select {
        width: 100%;
        min-width: 0;
        max-width: 100%;
        box-sizing: border-box;
        overflow: hidden;
        text-overflow: ellipsis;
        border: 1px solid var(--color-border-strong);
        border-radius: 6px;
        background: var(--color-bg-panel);
        padding: 0.65rem 0.75rem;
      }

      .ef-meta {
        margin: 0;
      }
    `
  ]
})
export class IncomePeriodSelectComponent {
  private readonly periods = inject(PeriodStore);

  /** Fecha de recepción (YYYY-MM-DD); ignorada en modo `bulk`. */
  readonly date = input<string | null>(null);
  readonly bulk = input(false);
  readonly label = input('Período financiero');
  /** Período automático entregado por el backend para esta misma fecha; tiene prioridad sobre la vista previa local. */
  readonly suggested = input<IncomeSuggestedPeriod | null>(null);
  /** «AUTO» o «año-mes». */
  readonly value = model<IncomePeriodKey>(AUTO_PERIOD_KEY);

  private readonly autoLabel = computed(() => {
    const backend = this.suggested();

    return !this.bulk() && backend ? { year: backend.year, month: backend.month } : suggestedLabel(this.bulk() ? null : this.date());
  });

  readonly options = computed<PeriodOption[]>(() => {
    const auto = this.autoLabel();
    const bulk = this.bulk();
    const anchor = auto;
    const autoText = bulk
      ? 'Automático (mes siguiente al mes de recepción de cada ingreso)'
      : `Automático · ${periodText(this.periods, auto)}`;
    const list: PeriodOption[] = [{ key: AUTO_PERIOD_KEY, text: autoText }];

    for (const label of offsetLabels(anchor, bulk ? BULK_OFFSETS : SINGLE_OFFSETS)) {
      const fixesSuggested = !bulk && periodKey(label) === periodKey(auto);
      list.push({ key: periodKey(label), text: `${fixesSuggested ? 'Fijar · ' : ''}${periodText(this.periods, label)}` });
    }

    // Un período explícito fuera de la ventana (p. ej. ya asignado) se conserva visible y elegible.
    const current = labelFromKey(this.value());

    if (current && !list.some((option) => option.key === this.value())) {
      list.push({ key: this.value(), text: periodText(this.periods, current) });
    }

    // Cualquier otro período válido, con el selector de período compartido (sin listas largas de opciones).
    list.push({ key: OTHER_PERIOD_KEY, text: 'Otro período…' });

    return list;
  });

  /** Nota cuando la asignación difiere de la automática. */
  readonly showNote = computed(() => this.value() !== AUTO_PERIOD_KEY && (this.bulk() || this.value() !== periodKey(this.autoLabel())));

  /** «Otro período…» abierto: el selector compartido elige año y mes. */
  readonly customMode = signal(false);

  readonly selectedKey = computed(() => (this.customMode() ? OTHER_PERIOD_KEY : this.value()));

  readonly customSelection = computed<PeriodSelection>(() => {
    const label = labelFromKey(this.value()) ?? this.autoLabel();

    return { periodType: 'CALENDAR_MONTH', cycleStartDay: 1, year: label.year, month: label.month };
  });

  onChange(key: string): void {
    if (key === OTHER_PERIOD_KEY) {
      this.customMode.set(true);
      // Parte del período vigente o del sugerido: queda ya elegido y se puede cambiar con el selector.
      if (!labelFromKey(this.value())) {
        this.value.set(periodKey(this.autoLabel()));
      }
      return;
    }

    this.customMode.set(false);
    this.value.set(key);
  }

  onCustom(selection: PeriodSelection): void {
    if (selection.year && selection.month) {
      this.value.set(periodKey({ year: selection.year, month: selection.month }));
    }
  }
}
