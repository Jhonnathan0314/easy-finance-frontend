import { Component, computed, inject, input, model } from '@angular/core';

import { PeriodStore } from '../../core/periods/period.store';
import { DateEsPipe } from '../../shared/format/format.pipes';
import {
  AUTO_PERIOD_KEY,
  BULK_OFFSETS,
  IncomePeriodKey,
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
 * CICLOS-01 F1: selector de «Período financiero» de un ingreso. Opción automática (resuelta con el resolver espejo y
 * la fecha de recepción) y períodos cercanos como asignación explícita. En modo `bulk` no hay una fecha única:
 * el automático se describe de forma genérica y las opciones se centran en el período actual.
 */
@Component({
  selector: 'ef-income-period-select',
  standalone: true,
  imports: [DateEsPipe],
  template: `
    <label class="field">
      <span>{{ label() }}</span>
      <select [attr.data-testid]="'income-period-select'" (change)="onChange($any($event.target).value)">
        @for (option of options(); track option.key) {
          <option [value]="option.key" [selected]="option.key === value()">{{ option.text }}</option>
        }
      </select>
    </label>
    @if (showNote()) {
      <p class="ef-meta" data-testid="income-period-note">
        @if (bulk()) {
          El período solo afecta al análisis presupuestario; la fecha de recepción de cada ingreso no cambia.
        } @else {
          El dinero se registra el {{ date() | dateEs }} en caja; el período solo afecta al análisis presupuestario.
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
  /** «AUTO» o «año-mes». */
  readonly value = model<IncomePeriodKey>(AUTO_PERIOD_KEY);

  private readonly autoLabel = computed(() => suggestedLabel(this.periods, this.bulk() ? null : this.date()));

  readonly options = computed<PeriodOption[]>(() => {
    const auto = this.autoLabel();
    const bulk = this.bulk();
    const anchor = bulk ? this.periods.labelForToday() : auto;
    const autoText = bulk
      ? 'Automático (según la fecha de recepción de cada ingreso)'
      : `Automático · ${periodText(this.periods, auto)}`;
    const list: PeriodOption[] = [{ key: AUTO_PERIOD_KEY, text: autoText }];

    for (const label of offsetLabels(anchor, bulk ? BULK_OFFSETS : SINGLE_OFFSETS)) {
      list.push({ key: periodKey(label), text: periodText(this.periods, label) });
    }

    // Un período explícito fuera de la ventana (p. ej. ya asignado) se conserva visible y elegible.
    const current = labelFromKey(this.value());

    if (current && !list.some((option) => option.key === this.value())) {
      list.push({ key: this.value(), text: periodText(this.periods, current) });
    }

    return list;
  });

  /** Nota cuando la asignación difiere de la automática. */
  readonly showNote = computed(() => this.value() !== AUTO_PERIOD_KEY && (this.bulk() || this.value() !== periodKey(this.autoLabel())));

  onChange(key: string): void {
    this.value.set(key);
  }
}
