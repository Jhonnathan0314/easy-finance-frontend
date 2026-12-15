import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { take } from 'rxjs';

import { ExpensesApiService } from '../../core/expenses/expenses-api.service';
import { FundsApiService } from '../../core/funds/funds-api.service';
import { fundErrorMessage } from '../../core/funds/funds-errors';
import { FundEligibleCardPayment, FundEligibleTransfer, FundExpenseCoverageView, FundMovementResult, FundMovementType, FundMovementView, FundView, FundingMode } from '../../core/funds/funds.models';
import { FundsStore } from '../../core/funds/funds.store';
import { IdempotencyKeyHolder, VIRTUAL_NOTICE, allowedMovementTypes, copText, heldAccountForeign, isFutureDate, isValidAmount, todayBogota } from '../../core/funds/funds.utils';
import { FUNDING_MODE_LABELS, MOVEMENT_TYPE_LABELS } from '../../shared/labels/domains/funds.labels';
import { AccountStore } from '../../core/state/account.store';
import { ExpenseResponseDto } from '../../shared/models';
import { FUNDS_STYLES } from './funds-styles';
import { DateEsPipe } from '../../shared/format/format.pipes';

/**
 * EF-10: registrar (o reemplazar) un movimiento: aporte, retiro, utilización o saldo inicial declarado. VIRTUAL no mueve dinero;
 * TRANSFERRED referencia una transferencia elegible (ASSET_TRANSFER vigente hacia la cuenta del fondo). La utilización puede
 * vincular un gasto y muestra lo que falta por cubrir (`fund-coverage`). Una clave de idempotencia por intento.
 */
@Component({
  selector: 'ef-fund-movement-form',
  standalone: true,
  imports: [DateEsPipe, ReactiveFormsModule],
  styles: [FUNDS_STYLES],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="form-grid panel" data-testid="movement-form" [attr.aria-label]="replacing() ? 'Reemplazar movimiento' : 'Registrar movimiento'">
      @if (replacing(); as old) {
        <p class="info wide" data-testid="replace-note">Reemplazas el movimiento #{{ old.id }}: se anula y se registra el nuevo en una sola operación. El saldo se valida sobre todo el historial.</p>
      }
      @if (blockedByHeldAccount()) {
        <p class="notice wide" role="note" data-testid="held-foreign-note">La cuenta financiera de este fondo no es tuya: solo su titular o el administrador pueden registrar movimientos.</p>
      }
      <label class="field">
        <span>Tipo de movimiento</span>
        <select formControlName="type" data-testid="movement-type">
          @for (t of types(); track t) { <option [value]="t">{{ typeLabels[t] }}</option> }
        </select>
      </label>
      <label class="field"><span>Monto (COP)</span><input type="number" min="0.01" step="0.01" formControlName="amount" data-testid="movement-amount"></label>
      <label class="field"><span>Fecha (exacta, no futura)</span><input type="date" [max]="today" formControlName="date" data-testid="movement-date"></label>
      @if (isAdmin()) {
        <label class="field">
          <span>Participante</span>
          <select formControlName="participant" data-testid="movement-participant">
            <option value="">Yo</option>
            @for (m of store.activeMembers(); track m.participantId) { <option [value]="m.participantId">{{ m.displayName || m.email }}</option> }
          </select>
        </label>
      }
      @if (form.controls.type.value === 'CONTRIBUTION') {
        <fieldset class="wide">
          <legend>Cómo se aporta</legend>
          <label><input type="radio" formControlName="mode" value="VIRTUAL" data-testid="mode-virtual"> {{ modeLabels['VIRTUAL'] }}</label>
          <label><input type="radio" formControlName="mode" value="TRANSFERRED" data-testid="mode-transferred" [attr.disabled]="fund().heldFinancialAccountId == null ? true : null"> {{ modeLabels['TRANSFERRED'] }}</label>
          @if (fund().heldFinancialAccountId == null) {
            <p class="hint" data-testid="no-held-note">El fondo no tiene cuenta financiera: solo admite aportes virtuales.</p>
          }
        </fieldset>
        @if (form.controls.mode.value === 'VIRTUAL') {
          <p class="info wide" data-testid="virtual-note">{{ virtualNotice }}</p>
        } @else {
          <label class="field wide">
            <span>Transferencia que respalda el aporte (hacia {{ store.financialAccountName(fund().heldFinancialAccountId) }})</span>
            <select formControlName="transfer" data-testid="movement-transfer">
              <option value="">Selecciona</option>
              @for (t of transfers(); track t.transferId) { <option [value]="t.transferId">#{{ t.transferId }} · {{ t.date }} · importe {{ money(t.amount) }} · referenciado {{ money(t.referenced) }} · restante {{ money(t.remaining) }}</option> }
            </select>
            @if (transfersLoaded() && transfers().length === 0) {
              <small class="hint" data-testid="no-transfers">{{ noTransfersText() }}</small>
            }
            @if (selectedTransfer(); as t) {
              <small class="hint" data-testid="transfer-remaining">Transferencia #{{ t.transferId }}: importe {{ money(t.amount) }}, ya referenciado {{ money(t.referenced) }}, restante <strong>{{ money(t.remaining) }}</strong>. El aporte no puede superar el restante.</small>
              @if (overRemaining()) { <small class="form-error" role="alert" data-testid="over-remaining">El monto supera lo que queda de la transferencia ({{ money(t.remaining) }}).</small> }
            }
            <small class="hint">La transferencia es el único movimiento de dinero; la suma de aportes que la referencian no puede superar su importe.</small>
          </label>
        }
      }
      @if (form.controls.type.value === 'WITHDRAWAL' && fund().cardFinancialAccountId != null) {
        <label class="field wide">
          <span>Pago de tarjeta que financia este retiro (opcional, hacia {{ store.financialAccountName(fund().cardFinancialAccountId) }})</span>
          <select formControlName="cardPayment" data-testid="movement-card-payment">
            <option value="">Ninguno: retiro libre</option>
            @for (p of cardPayments(); track p.payment.transferId) { <option [value]="p.payment.transferId">#{{ p.payment.transferId }} · {{ p.payment.date }} · pago {{ money(p.payment.amount) }} · restante {{ money(p.remaining) }}</option> }
          </select>
          @if (cardPaymentsLoaded() && cardPayments().length === 0) {
            <small class="hint" data-testid="no-card-payments">No hay pagos de esta tarjeta (transferencias «Pago de tarjeta» activas) para referenciar. Regístralo primero en Cuentas financieras.</small>
          }
          @if (selectedCardPayment(); as p) {
            <small class="hint" data-testid="card-payment-remaining">Pago #{{ p.payment.transferId }}: importe {{ money(p.payment.amount) }}, restante {{ money(p.remaining) }} (considera los retiros de todos los fondos). El retiro no mueve caja: solo libera la reserva.</small>
            @if (overCardPayment()) { <small class="form-error" role="alert" data-testid="over-card-payment">El monto supera lo que queda del pago ({{ money(p.remaining) }}).</small> }
          }
        </label>
      }
      @if (form.controls.type.value === 'UTILIZATION') {
        <label class="field wide">
          <span>Gasto que se paga con el fondo (opcional)</span>
          <select formControlName="expense" data-testid="movement-expense">
            <option value="">Sin gasto (retiro libre)</option>
            @for (e of expenses(); track e.id) { <option [value]="e.id">{{ e.expenseDate | dateEs }} · {{ e.description }} · {{ money(e.amount) }}</option> }
          </select>
        </label>
        @if (coverage(); as c) {
          <p class="info wide" data-testid="expense-coverage">
            Pendiente por cubrir: <strong>{{ money(c.uncovered) }}</strong> de {{ money(c.effectiveAmount) }}.
            @if (c.hiddenCovered > 0) { Otra parte ({{ money(c.hiddenCovered) }}) ya está cubierta por fondos que no puedes ver. }
            El gasto conserva su categoría, su consumo y su caja.
          </p>
          @if (overCoverage()) { <p class="notice wide" role="note" data-testid="over-coverage">El monto supera lo pendiente por cubrir del gasto; el servidor lo rechazará si excede su importe.</p> }
        }
      }
      <label class="field wide">
        <span>{{ replacing() ? 'Motivo del reemplazo (obligatorio, 5 a 500 caracteres)' : 'Motivo o nota (opcional)' }}</span>
        <input type="text" maxlength="500" formControlName="reason" data-testid="movement-reason">
      </label>
      @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="movement-error">{{ text }}</p> }
      <div class="actions wide">
        <button class="button btn-success" type="submit" data-testid="movement-save" [disabled]="saving() || blockedByHeldAccount()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : replacing() ? 'Reemplazar movimiento' : 'Registrar movimiento' }}</button>
        <button class="button secondary" type="button" data-testid="movement-cancel" (click)="cancelled.emit()">Cancelar</button>
      </div>
    </form>
  `
})
export class FundMovementFormComponent implements OnInit {
  readonly fund = input.required<FundView>();
  readonly replacing = input<FundMovementView | null>(null);
  readonly presetType = input<FundMovementType | null>(null);
  readonly done = output<FundMovementResult>();
  readonly cancelled = output<void>();

  protected readonly store = inject(FundsStore);
  private readonly api = inject(FundsApiService);
  private readonly expensesApi = inject(ExpensesApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();
  private readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);

  protected readonly today = todayBogota();
  protected readonly typeLabels = MOVEMENT_TYPE_LABELS;
  protected readonly modeLabels = FUNDING_MODE_LABELS;
  protected readonly virtualNotice = VIRTUAL_NOTICE;
  protected readonly money = copText;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly transfers = signal<FundEligibleTransfer[]>([]);
  readonly transfersLoaded = signal(false);
  readonly expenses = signal<ExpenseResponseDto[]>([]);
  readonly coverage = signal<FundExpenseCoverageView | null>(null);
  /** EF-11: pagos de tarjeta (LIABILITY_PAYMENT activos hacia la tarjeta del fondo) con lo que queda por referenciar. */
  readonly cardPayments = signal<Array<{ payment: FundEligibleCardPayment; remaining: number }>>([]);
  readonly cardPaymentsLoaded = signal(false);

  readonly form = new FormGroup({
    type: new FormControl<FundMovementType>('CONTRIBUTION', { nonNullable: true }),
    amount: new FormControl<number | null>(null, { validators: [Validators.required] }),
    date: new FormControl(this.today, { nonNullable: true, validators: [Validators.required] }),
    participant: new FormControl('', { nonNullable: true }),
    mode: new FormControl<FundingMode>('VIRTUAL', { nonNullable: true }),
    transfer: new FormControl('', { nonNullable: true }),
    expense: new FormControl('', { nonNullable: true }),
    cardPayment: new FormControl('', { nonNullable: true }),
    reason: new FormControl('', { nonNullable: true })
  });
  private readonly formValue = signal(this.form.getRawValue());

  protected readonly isAdmin = computed(() => this.store.isAdmin());
  protected readonly types = computed(() => allowedMovementTypes(this.store.actor(), this.fund()));
  protected readonly blockedByHeldAccount = computed(() =>
    heldAccountForeign(this.store.actor(), this.fund(), (id) => this.store.financialAccountOwner(id))
  );
  protected readonly selectedTransfer = computed(() => {
    const v = this.formValue();

    return v.type === 'CONTRIBUTION' && v.mode === 'TRANSFERRED' && v.transfer ? this.transfers().find((t) => String(t.transferId) === v.transfer) ?? null : null;
  });
  protected readonly selectedCardPayment = computed(() => {
    const v = this.formValue();

    return v.type === 'WITHDRAWAL' && v.cardPayment ? this.cardPayments().find((p) => String(p.payment.transferId) === v.cardPayment) ?? null : null;
  });
  protected readonly overCardPayment = computed(() => {
    const p = this.selectedCardPayment();
    const amount = Number(this.formValue().amount);

    return !!p && Number.isFinite(amount) && amount > p.remaining;
  });
  protected readonly overRemaining = computed(() => {
    const t = this.selectedTransfer();
    const amount = Number(this.formValue().amount);

    return !!t && Number.isFinite(amount) && amount > t.remaining;
  });
  protected readonly noTransfersText = computed(() =>
    this.fund().heldFinancialAccountId == null
      ? 'El fondo no tiene cuenta financiera retenida, así que no hay transferencias que lo respalden. Usa una reserva virtual.'
      : 'No hay transferencias hacia la cuenta del fondo con importe restante por referenciar. Registra primero la transferencia en Cuentas financieras.'
  );
  protected readonly overCoverage = computed(() => {
    const c = this.coverage();
    const amount = Number(this.formValue().amount);

    return !!c && Number.isFinite(amount) && amount > c.uncovered;
  });

  get idempotencyKey(): string {
    return this.key.current;
  }

  ngOnInit(): void {
    const old = this.replacing();
    const types = this.types();
    const first = this.presetType() ?? old?.movementType ?? types[0] ?? 'CONTRIBUTION';
    this.form.patchValue({ type: types.includes(first) ? first : types[0] ?? first });
    if (old) {
      this.form.patchValue({
        amount: old.amount,
        date: old.movementDate,
        mode: old.fundingMode,
        transfer: old.transferId != null ? String(old.transferId) : '',
        expense: old.expenseId != null ? String(old.expenseId) : '',
        cardPayment: old.cardPaymentTransferId != null ? String(old.cardPaymentTransferId) : '',
        participant: old.participantId != null && this.isAdmin() ? String(old.participantId) : ''
      });
    }
    this.formValue.set(this.form.getRawValue());
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.formValue.set(this.form.getRawValue());
      if (!this.saving()) {
        this.key.renew();
      }
    });
    this.form.controls.type.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((type) => {
      if (type !== 'CONTRIBUTION') {
        this.form.patchValue({ mode: 'VIRTUAL', transfer: '' }, { emitEvent: false });
      }
      if (type !== 'WITHDRAWAL') {
        this.form.patchValue({ cardPayment: '' }, { emitEvent: false });
      }
      this.maybeLoadLists();
    });
    this.form.controls.mode.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.maybeLoadLists());
    this.form.controls.expense.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((id) => this.loadCoverage(Number(id) || null));
    this.maybeLoadLists();
    if (old?.expenseId != null) {
      this.loadCoverage(old.expenseId);
    }
  }

  private maybeLoadLists(): void {
    const raw = this.form.getRawValue();
    const held = this.fund().heldFinancialAccountId;

    if (raw.type === 'CONTRIBUTION' && raw.mode === 'TRANSFERRED' && held != null && !this.transfersLoaded()) {
      this.store
        .loadEligibleTransfers(this.accountId(), this.fund().id, this.replacing()?.id ?? null)
        .pipe(take(1))
        .subscribe({
          next: (view) => {
            this.transfers.set(view.transfers);
            this.transfersLoaded.set(true);
          },
          error: () => {
            this.transfers.set([]);
            this.transfersLoaded.set(true);
          }
        });
    }
    const card = this.fund().cardFinancialAccountId;
    if (raw.type === 'WITHDRAWAL' && card != null && !this.cardPaymentsLoaded()) {
      this.loadCardPayments();
    }
    if (raw.type === 'UTILIZATION' && this.expenses().length === 0) {
      this.expensesApi
        .listExpenses(this.accountId(), { status: 'ACTIVE', size: 50, sort: 'expenseDate,desc' })
        .pipe(take(1))
        .subscribe({ next: (page) => this.expenses.set(page.content), error: () => this.expenses.set([]) });
    }
  }

  private loadCardPayments(): void {
    this.cardPaymentsLoaded.set(true);
    this.api
      .eligibleCardPayments(this.accountId(), this.fund().id, this.replacing()?.id ?? null)
      .pipe(take(1))
      .subscribe({
        next: (view) => this.cardPayments.set(view.payments.map((payment) => ({ payment, remaining: payment.remaining }))),
        error: () => this.cardPayments.set([])
      });
  }

  private loadCoverage(expenseId: number | null): void {
    this.coverage.set(null);
    if (expenseId) {
      this.api.expenseCoverage(this.accountId(), expenseId).pipe(take(1)).subscribe({ next: (c) => this.coverage.set(c), error: () => this.coverage.set(null) });
    }
  }

  submit(): void {
    if (this.saving() || this.blockedByHeldAccount()) {
      return;
    }
    const raw = this.form.getRawValue();
    const old = this.replacing();
    this.error.set(null);

    if (!isValidAmount(raw.amount)) {
      this.error.set('El monto debe ser mayor que cero y tener como máximo 2 decimales.');
      return;
    }
    if (!raw.date || isFutureDate(raw.date, this.today)) {
      this.error.set('La fecha debe ser exacta y no puede ser futura.');
      return;
    }
    if (raw.type === 'CONTRIBUTION' && raw.mode === 'TRANSFERRED' && !raw.transfer) {
      this.error.set('Elige la transferencia que respalda el aporte o usa una reserva virtual.');
      return;
    }
    const picked = raw.type === 'CONTRIBUTION' && raw.mode === 'TRANSFERRED' ? this.selectedTransfer() : null;
    if (picked && Number(raw.amount) > picked.remaining) {
      this.error.set(`El monto supera lo que queda de la transferencia (${copText(picked.remaining)}). Reduce el aporte o elige otra transferencia.`);
      return;
    }
    const pickedPayment = raw.type === 'WITHDRAWAL' && raw.cardPayment ? this.selectedCardPayment() : null;
    if (pickedPayment && Number(raw.amount) > pickedPayment.remaining) {
      this.error.set(`El monto supera lo que queda del pago de la tarjeta (${copText(pickedPayment.remaining)}). Reduce el retiro o elige otro pago.`);
      return;
    }
    const reason = raw.reason.trim();
    if (old && (reason.length < 5 || reason.length > 500)) {
      this.error.set('Escribe el motivo del reemplazo (5 a 500 caracteres).');
      return;
    }
    const request = {
      movementType: raw.type,
      amount: Number(raw.amount),
      movementDate: raw.date,
      fundingMode: raw.type === 'CONTRIBUTION' ? raw.mode : ('VIRTUAL' as FundingMode),
      transferId: raw.type === 'CONTRIBUTION' && raw.mode === 'TRANSFERRED' ? Number(raw.transfer) : null,
      expenseId: raw.type === 'UTILIZATION' && raw.expense ? Number(raw.expense) : null,
      participantId: this.isAdmin() ? (raw.participant ? Number(raw.participant) : null) : this.store.participantId(),
      reason: reason || null,
      cardPaymentTransferId: raw.type === 'WITHDRAWAL' && raw.cardPayment ? Number(raw.cardPayment) : null,
      idempotencyKey: this.key.current
    };

    this.saving.set(true);
    (old ? this.api.replaceMovement(this.accountId(), this.fund().id, old.id, request) : this.api.registerMovement(this.accountId(), this.fund().id, request)).pipe(take(1)).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.key.renew();
        this.done.emit(result);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(fundErrorMessage(error));
      }
    });
  }
}
