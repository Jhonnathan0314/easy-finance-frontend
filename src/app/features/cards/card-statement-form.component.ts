import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { take } from 'rxjs';

import { CardsApiService } from '../../core/cards/cards-api.service';
import { cardErrorMessage, cardWarningText } from '../../core/cards/cards-errors';
import { DeclareStatementRequest, StatementView } from '../../core/cards/cards.models';
import { IdempotencyKeyHolder, amountText, isCopAmountText, newStatementReasonValid, statementComponentsDifference, todayBogota } from '../../core/cards/cards.utils';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';

const COMPONENT_FIELDS = [
  { name: 'previousBalance', label: 'Saldo anterior' },
  { name: 'purchases', label: 'Compras' },
  { name: 'installments', label: 'Cuotas' },
  { name: 'interest', label: 'Intereses' },
  { name: 'fees', label: 'Comisiones y seguros' },
  { name: 'otherCharges', label: 'Otros cargos e impuestos' },
  { name: 'credits', label: 'Créditos y devoluciones' },
  { name: 'payments', label: 'Pagos recibidos' }
] as const;

/**
 * EF-11: declarar (o reemplazar) un extracto del banco. El extracto es inmutable: lo declarado no se corrige con lo calculado. Componentes que no suman
 * el total solo avisan (STATEMENT_COMPONENTS_INCONSISTENT): el banco manda. Las fechas son las reales del extracto.
 */
@Component({
  selector: 'ef-card-statement-form',
  standalone: true,
  imports: [ReactiveFormsModule],
  styles: [LIQUIDITY_STYLES],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="form-grid panel" data-testid="statement-form" [attr.aria-label]="replacing() ? 'Reemplazar extracto' : 'Declarar extracto'">
      <h3 class="wide">{{ replacing() ? 'Reemplazar el extracto #' + replacing()?.id : 'Declarar un extracto del banco' }}</h3>
      <label class="field"><span>Inicio del período</span><input type="date" formControlName="periodStart" data-testid="st-period-start"></label>
      <label class="field"><span>Fecha de corte real</span><input type="date" formControlName="cutDate" [max]="today" data-testid="st-cut"></label>
      <label class="field"><span>Fecha límite de pago real (opcional)</span><input type="date" formControlName="dueDate" data-testid="st-due"></label>
      <fieldset class="wide">
        <legend>Componentes declarados (opcionales)</legend>
        <div class="form-grid">
          @for (f of fields; track f.name) {
            <label class="field"><span>{{ f.label }}</span><input type="number" step="0.01" min="0" [formControlName]="f.name" [attr.data-testid]="'st-' + f.name"></label>
          }
        </div>
      </fieldset>
      <label class="field"><span>Total del extracto (saldo total, COP)</span><input type="number" step="0.01" formControlName="statementTotal" data-testid="st-total"></label>
      <label class="field"><span>Pago total facturado (opcional)</span><input type="number" step="0.01" min="0" formControlName="paymentTotal" data-testid="st-payment-total"></label>
      <label class="field"><span>Pago mínimo (opcional)</span><input type="number" step="0.01" min="0" formControlName="minimumPayment" data-testid="st-minimum"></label>
      <label class="field"><span>Cupo declarado (opcional)</span><input type="number" step="0.01" min="0" formControlName="declaredCreditLimit" data-testid="st-limit"></label>
      <label class="field"><span>Utilizado declarado (opcional)</span><input type="number" step="0.01" min="0" formControlName="declaredUsed" data-testid="st-used"></label>
      <label class="field"><span>Disponible declarado (opcional)</span><input type="number" step="0.01" formControlName="declaredAvailable" data-testid="st-available"></label>
      <label class="field wide"><span>Referencia o documento (opcional)</span><input type="text" maxlength="300" formControlName="sourceRef" data-testid="st-source"></label>
      @if (replacing()) {
        <label class="field wide"><span>Motivo del reemplazo (5 a 500 caracteres)</span><textarea rows="2" maxlength="500" formControlName="reason" data-testid="st-reason"></textarea></label>
      }
      @if (difference(); as d) {
        <p class="notice wide" role="status" data-testid="st-inconsistent">
          {{ inconsistentText }} Diferencia: {{ money(d) }}.
        </p>
      }
      <p class="hint wide">Un extracto anterior a la apertura de la tarjeta se guarda como declarado de solo lectura y no se puede conciliar. Declarar no crea gastos, pagos ni ajustes.</p>
      @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="st-error">{{ text }}</p> }
      @for (w of warnings(); track w) { <p class="notice wide" [attr.data-testid]="'st-warning-' + w">{{ warningText(w) }}</p> }
      <div class="form-actions">
        <button class="button btn-success" type="submit" data-testid="st-save" [disabled]="form.invalid || saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : replacing() ? 'Reemplazar extracto' : 'Declarar extracto' }}</button>
        <button class="button" type="button" data-testid="st-cancel" (click)="closed.emit()">Cerrar</button>
      </div>
    </form>
  `
})
export class CardStatementFormComponent {
  private readonly api = inject(CardsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();

  readonly accountId = input.required<number>();
  readonly financialAccountId = input.required<number>();
  /** Extracto que se reemplaza (modo reemplazo); `null` declara uno nuevo. */
  readonly replacing = input<StatementView | null>(null);
  readonly saved = output<StatementView>();
  readonly closed = output<void>();

  readonly today = todayBogota();
  readonly fields = COMPONENT_FIELDS;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly warnings = signal<string[]>([]);
  protected readonly money = amountText;
  protected readonly warningText = cardWarningText;
  protected readonly inconsistentText = cardWarningText('STATEMENT_COMPONENTS_INCONSISTENT');

  readonly form = new FormGroup({
    periodStart: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    cutDate: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    dueDate: new FormControl('', { nonNullable: true }),
    previousBalance: new FormControl<number | null>(null, [Validators.min(0)]),
    purchases: new FormControl<number | null>(null, [Validators.min(0)]),
    installments: new FormControl<number | null>(null, [Validators.min(0)]),
    interest: new FormControl<number | null>(null, [Validators.min(0)]),
    fees: new FormControl<number | null>(null, [Validators.min(0)]),
    otherCharges: new FormControl<number | null>(null, [Validators.min(0)]),
    credits: new FormControl<number | null>(null, [Validators.min(0)]),
    payments: new FormControl<number | null>(null, [Validators.min(0)]),
    statementTotal: new FormControl<number | null>(null, [Validators.required]),
    paymentTotal: new FormControl<number | null>(null, [Validators.min(0)]),
    minimumPayment: new FormControl<number | null>(null, [Validators.min(0)]),
    declaredCreditLimit: new FormControl<number | null>(null, [Validators.min(0)]),
    declaredUsed: new FormControl<number | null>(null, [Validators.min(0)]),
    declaredAvailable: new FormControl<number | null>(null),
    sourceRef: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] }),
    reason: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] })
  });
  private readonly value = signal(this.form.getRawValue());
  /** Aviso (no bloquea): diferencia entre el total declarado y la suma de los componentes declarados. */
  readonly difference = computed(() => {
    const v = this.value();

    return statementComponentsDifference(v);
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.value.set(this.form.getRawValue());
      if (!this.saving()) {
        this.key.renew();
      }
    });
    effect(() => {
      const replacing = this.replacing();
      if (replacing) {
        untracked(() => this.prefill(replacing));
      }
    });
  }

  get idempotencyKey(): string {
    return this.key.current;
  }

  /** Precarga los valores del extracto que se reemplaza (el usuario corrige lo necesario). */
  prefill(s: StatementView): void {
    this.form.patchValue({
      periodStart: s.periodStart,
      cutDate: s.cutDate,
      dueDate: s.dueDate ?? '',
      previousBalance: s.previousBalance ?? null,
      purchases: s.purchases ?? null,
      installments: s.installments ?? null,
      interest: s.interest ?? null,
      fees: s.fees ?? null,
      otherCharges: s.otherCharges ?? null,
      credits: s.credits ?? null,
      payments: s.payments ?? null,
      statementTotal: s.statementTotal,
      paymentTotal: s.paymentTotal ?? null,
      minimumPayment: s.minimumPayment ?? null,
      declaredCreditLimit: s.declaredCreditLimit ?? null,
      declaredUsed: s.declaredUsed ?? null,
      declaredAvailable: s.declaredAvailable ?? null,
      sourceRef: s.sourceRef ?? ''
    });
  }

  validationError(): string | null {
    const raw = this.form.getRawValue();

    if (raw.periodStart > raw.cutDate) {
      return 'El inicio del período no puede ser posterior al corte.';
    }
    if (raw.cutDate > this.today) {
      return 'La fecha de corte no puede ser futura: el extracto se declara cuando el banco ya lo emitió.';
    }
    if (raw.dueDate && raw.dueDate < raw.cutDate) {
      return 'La fecha límite de pago no puede ser anterior al corte.';
    }
    for (const name of ['previousBalance', 'purchases', 'installments', 'interest', 'fees', 'otherCharges', 'credits', 'payments', 'statementTotal', 'paymentTotal', 'minimumPayment', 'declaredCreditLimit', 'declaredUsed', 'declaredAvailable'] as const) {
      const value = raw[name];
      if (value != null && !isCopAmountText(String(value).replace('-', ''))) {
        return 'Los importes admiten como máximo 2 decimales.';
      }
    }
    if (this.replacing() && !newStatementReasonValid(raw.reason)) {
      return 'Escribe el motivo del reemplazo (5 a 500 caracteres).';
    }

    return null;
  }

  submit(): void {
    if (this.form.invalid || this.saving()) {
      return;
    }
    this.error.set(null);
    this.warnings.set([]);
    const problem = this.validationError();
    if (problem) {
      this.error.set(problem);
      return;
    }
    const raw = this.form.getRawValue();
    const request: DeclareStatementRequest = {
      periodStart: raw.periodStart,
      cutDate: raw.cutDate,
      dueDate: raw.dueDate || null,
      previousBalance: raw.previousBalance,
      purchases: raw.purchases,
      installments: raw.installments,
      interest: raw.interest,
      fees: raw.fees,
      otherCharges: raw.otherCharges,
      credits: raw.credits,
      payments: raw.payments,
      statementTotal: Number(raw.statementTotal),
      paymentTotal: raw.paymentTotal,
      minimumPayment: raw.minimumPayment,
      declaredCreditLimit: raw.declaredCreditLimit,
      declaredUsed: raw.declaredUsed,
      declaredAvailable: raw.declaredAvailable,
      sourceRef: raw.sourceRef.trim() || null,
      reason: this.replacing() ? raw.reason.trim() : null,
      idempotencyKey: this.key.current
    };
    const replacing = this.replacing();
    const call = replacing
      ? this.api.replaceStatement(this.accountId(), this.financialAccountId(), replacing.id, request)
      : this.api.declareStatement(this.accountId(), this.financialAccountId(), request);

    this.saving.set(true);
    call.pipe(take(1)).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.warnings.set((result.warnings ?? []).map((w) => w.code));
        this.key.renew();
        this.saved.emit(result);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(cardErrorMessage(error));
      }
    });
  }
}
