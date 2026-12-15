import { Component, DestroyRef, OnInit, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';

import { todayBogota } from '../../core/funds/funds.utils';
import { PRECISION_LABELS } from '../../shared/labels/domains/funds.labels';

export type TargetGroup = FormGroup<{
  targetAmount: FormControl<number | null>;
  precision: FormControl<string>;
  date: FormControl<string>;
  expectedAmount: FormControl<number | null>;
  recurrenceMonths: FormControl<number | null>;
}>;

export function newTargetGroup(): TargetGroup {
  return new FormGroup({
    targetAmount: new FormControl<number | null>(null),
    precision: new FormControl('NONE', { nonNullable: true }),
    date: new FormControl('', { nonNullable: true }),
    expectedAmount: new FormControl<number | null>(null),
    recurrenceMonths: new FormControl<number | null>(null)
  });
}

/** Campos del objetivo (monto, precisión de fecha, fecha) y, para fondos periódicos, monto esperado y meses. */
@Component({
  selector: 'ef-fund-target-fields',
  standalone: true,
  imports: [ReactiveFormsModule],
  styles: `
    :host { display: contents; }
    .field { display: grid; gap: 0.2rem; }
  `,
  template: `
    <div [formGroup]="group()" style="display: contents">
      @if (kind() === 'RECURRING') {
        <label class="field"><span>Monto esperado por vencimiento (COP)</span><input type="number" min="0.01" step="0.01" formControlName="expectedAmount" data-testid="target-expected"></label>
        <label class="field"><span>Se repite cada (meses)</span><input type="number" min="1" max="120" step="1" formControlName="recurrenceMonths" data-testid="target-months"></label>
      } @else {
        <label class="field"><span>Objetivo (COP, opcional)</span><input type="number" min="0.01" step="0.01" formControlName="targetAmount" data-testid="target-amount"></label>
      }
      <label class="field">
        <span>Fecha objetivo</span>
        <select formControlName="precision" data-testid="target-precision">
          @for (option of precisions; track option) { <option [value]="option">{{ labels[option] }}</option> }
        </select>
      </label>
      @if (group().controls.precision.value === 'EXACT') {
        <label class="field"><span>Día objetivo</span><input type="date" [min]="today" formControlName="date" data-testid="target-date"></label>
      } @else if (group().controls.precision.value === 'MONTH') {
        <label class="field"><span>Mes objetivo (aproximado)</span><input type="month" [min]="today.slice(0, 7)" formControlName="date" data-testid="target-month"></label>
      }
    </div>
  `
})
export class FundTargetFieldsComponent implements OnInit {
  readonly group = input.required<TargetGroup>();
  readonly kind = input<string>('FUTURE_EXPENSE');

  protected readonly precisions = ['NONE', 'EXACT', 'MONTH'];
  protected readonly labels = PRECISION_LABELS;
  protected readonly today = todayBogota();
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    // Cambiar la precisión descarta la fecha anterior: nunca se convierte un mes en un día exacto.
    this.group().controls.precision.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.group().controls.date.setValue(''));
  }
}
