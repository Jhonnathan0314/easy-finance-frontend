import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { take } from 'rxjs';

import { LiquidityApiService } from '../../core/liquidity/liquidity-api.service';
import { liquidityErrorMessage, liquidityMessage } from '../../core/liquidity/liquidity-errors';
import { FinancialAccountView } from '../../core/liquidity/liquidity.models';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { IdempotencyKeyHolder, copText, todayBogota } from '../../core/liquidity/liquidity.utils';
import { LIQUIDITY_STYLES } from './liquidity-styles';
import { DateEsPipe } from '../../shared/format/format.pipes';

/** EF-08: saldo de apertura de una cuenta financiera (ADMIN). El saldo se declara al CIERRE del día elegido. */
@Component({
  selector: 'ef-opening-balance-form',
  standalone: true,
  imports: [DateEsPipe, ReactiveFormsModule],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="ob-title" data-testid="opening-balance">
      <h2 id="ob-title">Saldo de apertura</h2>
      <p class="info" role="note" data-testid="opening-explain">
        El saldo de apertura es el dinero que había <strong>al cierre</strong> de la fecha elegida. Desde la cuenta se computan solo los movimientos
        <strong>posteriores</strong> a esa fecha; los anteriores (o de ese mismo día) no cuentan y no se modifican.
      </p>
      @if (current(); as opening) {
        <p data-testid="opening-current">Apertura vigente: <strong>{{ money(opening.amount) }}</strong> al cierre del <strong>{{ opening.balanceDate | dateEs }}</strong>.</p>
      } @else {
        <p class="notice" data-testid="opening-missing">Esta cuenta aún no tiene saldo de apertura (no inicializada): no se calcula su saldo hasta registrarlo.</p>
      }

      @if (store.canWrite()) {
        <form [formGroup]="form" (ngSubmit)="submit()" class="ef-form" data-testid="opening-form" aria-label="Registrar saldo de apertura">
          <label class="field">
            <span>Fecha (cierre del día)</span>
            <input type="date" formControlName="balanceDate" [max]="today" data-testid="opening-date">
          </label>
          <label class="field">
            <span>{{ account().accountClass === 'LIABILITY' ? 'Deuda al cierre (COP)' : 'Saldo al cierre (COP)' }}</span>
            <input type="number" step="0.01" formControlName="amount" data-testid="opening-amount">
          </label>
          <label class="field wide">
            <span>Nota (opcional)</span>
            <input type="text" maxlength="500" formControlName="note" data-testid="opening-note">
          </label>
          @if (current()) {
            <p class="notice wide" role="note">Registrar uno nuevo reemplaza la apertura vigente (queda auditada) y las conciliaciones previas pasan a «obsoletas».</p>
          }
          @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="opening-error">{{ text }}</p> }
          @if (message(); as text) { <p class="success wide" role="status" data-testid="opening-success">{{ text }}</p> }
          <div class="ef-form-actions">
            <button class="button btn-success" type="submit" data-testid="opening-save" [disabled]="form.invalid || saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : 'Registrar apertura' }}</button>
          </div>
        </form>
      } @else {
        <p class="hint" data-testid="opening-readonly">Solo el administrador puede registrar el saldo de apertura.</p>
      }
    </section>
  `
})
export class OpeningBalanceFormComponent {
  private readonly api = inject(LiquidityApiService);
  protected readonly store = inject(LiquidityStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();

  readonly accountId = input.required<number>();
  readonly account = input.required<FinancialAccountView>();
  readonly opening = input<{ balanceDate: string | null; amount: number | null } | null>(null);
  readonly saved = output<void>();

  readonly today = todayBogota();
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly current = computed(() => {
    const value = this.opening();

    return value?.balanceDate && value.amount != null ? { balanceDate: value.balanceDate, amount: value.amount } : null;
  });

  readonly form = new FormGroup({
    balanceDate: new FormControl(this.today, { nonNullable: true, validators: [Validators.required] }),
    amount: new FormControl<number | null>(null, { validators: [Validators.required] }),
    note: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] })
  });

  protected readonly money = copText;

  constructor() {
    // Cada edición del formulario es un intento nuevo (clave nueva); un reintento sin cambios reutiliza la misma clave.
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.saving()) {
        this.key.renew();
      }
    });
  }

  /** Clave del intento actual (visible para pruebas). */
  get idempotencyKey(): string {
    return this.key.current;
  }

  submit(): void {
    if (this.form.invalid || this.saving()) {
      return;
    }
    const raw = this.form.getRawValue();

    this.error.set(null);
    this.message.set(null);
    if (raw.balanceDate > this.today) {
      this.error.set(liquidityMessage('OPENING_BALANCE_DATE_IN_FUTURE'));
      return;
    }
    if (!/^-?\d+(\.\d{1,2})?$/.test(String(raw.amount))) {
      this.error.set('El importe admite como máximo 2 decimales.');
      return;
    }

    this.saving.set(true);
    this.api
      .setOpeningBalance(this.accountId(), this.account().id, {
        balanceDate: raw.balanceDate,
        amount: Number(raw.amount),
        note: raw.note.trim() || null,
        idempotencyKey: this.key.current
      })
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.saving.set(false);
          this.message.set(
            result.replayed
              ? 'Esta apertura ya estaba registrada (reintento seguro): no se duplicó.'
              : result.replacedPrevious
                ? 'Apertura registrada. Reemplazó a la anterior, que queda auditada; las conciliaciones previas pasan a obsoletas.'
                : 'Apertura registrada. Se computan los movimientos posteriores a esa fecha.'
          );
          this.key.renew();
          this.saved.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(liquidityErrorMessage(error));
        }
      });
  }
}
