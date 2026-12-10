import { Component, computed, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { map, startWith, switchMap } from 'rxjs';

import { InterestPolicy, Periodicity, RecDatePrecision, ScheduleKind, TermsBody, TermsScope, TermsView } from '../../shared/models';
import { percentToFraction } from '../debts/interest-only/interest-only.utils';
import { dateForPrecision, isFutureDate, isValidCopAmount, todayBogota, toAmount } from './receivable.utils';

export function buildTermsGroup() {
  return new FormGroup({
    scheduleKind: new FormControl<ScheduleKind>('UNSPECIFIED', { nonNullable: true }),
    agreedInstallmentCount: new FormControl<string>('', { nonNullable: true }),
    installmentAmount: new FormControl<string>('', { nonNullable: true }),
    periodicity: new FormControl<Periodicity | ''>('', { nonNullable: true }),
    interestPolicy: new FormControl<InterestPolicy>('UNKNOWN', { nonNullable: true }),
    ratePercent: new FormControl<string>('', { nonNullable: true }),
    effectivePrecision: new FormControl<RecDatePrecision>('UNKNOWN', { nonNullable: true }),
    effectiveDate: new FormControl<string>('', { nonNullable: true }),
    reason: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
    notes: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(1000)] })
  });
}

export type TermsGroup = ReturnType<typeof buildTermsGroup>;

export function termsErrors(group: TermsGroup, today: string = todayBogota()): string[] {
  const v = group.getRawValue();
  const errors: string[] = [];

  if (v.scheduleKind === 'FIXED_INSTALLMENTS') {
    const count = Number(v.agreedInstallmentCount);
    if (!/^\d+$/.test(v.agreedInstallmentCount.trim()) || count < 1) {
      errors.push('Indica el número de cuotas pactadas (entero mayor que 0).');
    }
  }

  if (v.scheduleKind !== 'UNSPECIFIED') {
    if (!isValidCopAmount(v.installmentAmount)) {
      errors.push('Indica el valor de la cuota, mayor que 0 y con máximo 2 decimales.');
    }
    if (!v.periodicity) {
      errors.push('Indica la periodicidad.');
    }
  }

  if (v.interestPolicy === 'STATED_RATE') {
    const rate = percentToFraction(v.ratePercent);
    if (!/^\d+([.,]\d{1,4})?$/.test(v.ratePercent.trim()) || rate <= 0 || rate > 1) {
      errors.push('La tasa mensual pactada debe ser mayor que 0 % y no superar 100 % (hasta 4 decimales).');
    }
  }

  if (v.effectivePrecision !== 'UNKNOWN') {
    if (!v.effectiveDate) {
      errors.push('Indica la vigencia o elige «Sin fecha».');
    } else if (isFutureDate(v.effectiveDate, today)) {
      errors.push('La vigencia no puede ser futura.');
    }
  }

  if (!v.reason.trim()) {
    errors.push('Indica la razón de estas condiciones.');
  }

  return errors;
}

export function buildTermsBody(group: TermsGroup, scope: TermsScope, replacesVersionId: number | null = null): TermsBody {
  const v = group.getRawValue();
  const body: TermsBody = {
    scope,
    scheduleKind: v.scheduleKind,
    interestPolicy: v.interestPolicy,
    effectiveDate: dateForPrecision(v.effectiveDate, v.effectivePrecision),
    effectivePrecision: v.effectivePrecision,
    reason: v.reason.trim(),
    notes: v.notes.trim() || null
  };

  if (v.scheduleKind !== 'UNSPECIFIED') {
    body.installmentAmount = toAmount(v.installmentAmount);
    body.periodicity = v.periodicity || null;
  }
  if (v.scheduleKind === 'FIXED_INSTALLMENTS') {
    body.agreedInstallmentCount = Number(v.agreedInstallmentCount);
  }
  if (v.interestPolicy === 'STATED_RATE') {
    body.statedPeriodicRate = percentToFraction(v.ratePercent.replace(',', '.'));
  }
  if (replacesVersionId !== null) {
    body.replacesVersionId = replacesVersionId;
  }

  return body;
}

/** Precarga el formulario con una versión existente (para corregirla). */
export function patchTermsGroup(group: TermsGroup, terms: TermsView): void {
  const precision = terms.effective?.precision ?? 'UNKNOWN';
  const date = terms.effective?.date ?? '';
  group.reset({
    scheduleKind: terms.scheduleKind,
    agreedInstallmentCount: terms.agreedInstallmentCount?.toString() ?? '',
    installmentAmount: terms.installmentAmount?.toString() ?? '',
    periodicity: terms.periodicity ?? '',
    interestPolicy: terms.interestPolicy,
    ratePercent: terms.statedPeriodicRate === null ? '' : String(Number((terms.statedPeriodicRate * 100).toFixed(4))),
    effectivePrecision: precision,
    effectiveDate: precision === 'MONTH' ? date.slice(0, 7) : precision === 'YEAR' ? date.slice(0, 4) : precision === 'EXACT' ? date : '',
    reason: '',
    notes: terms.notes ?? ''
  });
}

/** Campos de condiciones (informativas: no generan calendario ni acumulación de intereses). */
@Component({
  selector: 'ef-terms-fields',
  standalone: true,
  imports: [ReactiveFormsModule],
  styles: `
    :host { display: contents; }
    .wide { grid-column: 1 / -1; }
    .hint { color: var(--color-text-secondary); font-size: 0.85rem; }
  `,
  template: `
    <ng-container [formGroup]="group()">
      <p class="hint wide">Las condiciones son informativas: no generan calendario de cuotas ni calculan intereses.</p>
      <label class="field">
        <span>Plan de pagos pactado</span>
        <select formControlName="scheduleKind" [attr.id]="prefix() + '-schedule'">
          <option value="UNSPECIFIED">Sin especificar</option>
          <option value="FIXED_INSTALLMENTS">Cuotas fijas</option>
          <option value="FIXED_AMOUNT">Valor fijo periódico</option>
        </select>
      </label>
      @if (schedule() === 'FIXED_INSTALLMENTS') {
        <label class="field">
          <span>Número de cuotas pactadas</span>
          <input type="text" inputmode="numeric" formControlName="agreedInstallmentCount" [attr.id]="prefix() + '-count'">
        </label>
      }
      @if (schedule() !== 'UNSPECIFIED') {
        <label class="field">
          <span>Valor de la cuota (COP)</span>
          <input type="text" inputmode="decimal" formControlName="installmentAmount" [attr.id]="prefix() + '-amount'">
        </label>
        <label class="field">
          <span>Periodicidad</span>
          <select formControlName="periodicity" [attr.id]="prefix() + '-periodicity'">
            <option value="">Selecciona…</option>
            <option value="MONTHLY">Mensual</option>
            <option value="UNKNOWN">Desconocida</option>
          </select>
        </label>
      }
      <label class="field">
        <span>Política de intereses</span>
        <select formControlName="interestPolicy" [attr.id]="prefix() + '-interest'">
          <option value="UNKNOWN">Desconocida</option>
          <option value="NONE">Sin intereses</option>
          <option value="FORGIVEN_FUTURE">Intereses futuros condonados</option>
          <option value="STATED_RATE">Tasa pactada</option>
        </select>
      </label>
      @if (policy() === 'STATED_RATE') {
        <label class="field">
          <span>Tasa mensual pactada (%)</span>
          <input type="text" inputmode="decimal" formControlName="ratePercent" [attr.id]="prefix() + '-rate'">
          <small class="hint">Escríbela como porcentaje (1 = 1 %). Es solo informativa.</small>
        </label>
      }
      <label class="field">
        <span>Precisión de la vigencia</span>
        <select formControlName="effectivePrecision" [attr.id]="prefix() + '-eff-precision'">
          <option value="EXACT">Fecha exacta</option>
          <option value="MONTH">Solo mes</option>
          <option value="YEAR">Solo año</option>
          <option value="UNKNOWN">Sin fecha</option>
        </select>
      </label>
      @switch (precision()) {
        @case ('EXACT') {
          <label class="field"><span>Vigente desde</span><input type="date" formControlName="effectiveDate" [attr.max]="maxDate" [attr.id]="prefix() + '-eff-date'"></label>
        }
        @case ('MONTH') {
          <label class="field"><span>Vigente desde (mes)</span><input type="month" formControlName="effectiveDate" [attr.max]="maxDate.slice(0, 7)" [attr.id]="prefix() + '-eff-date'"></label>
        }
        @case ('YEAR') {
          <label class="field"><span>Vigente desde (año)</span><input type="number" min="1900" [attr.max]="maxDate.slice(0, 4)" formControlName="effectiveDate" [attr.id]="prefix() + '-eff-date'"></label>
        }
      }
      <label class="field wide">
        <span>Razón</span>
        <input type="text" maxlength="500" formControlName="reason" [attr.id]="prefix() + '-reason'">
      </label>
      <label class="field wide">
        <span>Notas (opcional)</span>
        <textarea rows="2" maxlength="1000" formControlName="notes" [attr.id]="prefix() + '-notes'"></textarea>
      </label>
    </ng-container>
  `
})
export class TermsFieldsComponent {
  readonly group = input.required<TermsGroup>();
  readonly prefix = input('tm');
  protected readonly maxDate = todayBogota();
  private readonly rawValue = toSignal(
    toObservable(this.group).pipe(switchMap((group) => group.valueChanges.pipe(startWith(null), map(() => group.getRawValue()))))
  );
  private readonly current = computed(() => this.rawValue() ?? this.group().getRawValue());
  protected schedule = computed(() => this.current().scheduleKind);
  protected policy = computed(() => this.current().interestPolicy);
  protected precision = computed(() => this.current().effectivePrecision);
}
