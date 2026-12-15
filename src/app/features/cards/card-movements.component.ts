import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, of, switchMap, take } from 'rxjs';

import { CardsApiService } from '../../core/cards/cards-api.service';
import { cardErrorMessage, cardWarningText } from '../../core/cards/cards-errors';
import { CardMovementKind, MovementView, RecordingMode } from '../../core/cards/cards.models';
import { ALL_KINDS, CHARGE_KINDS, IdempotencyKeyHolder, amountText, directionOf, economicClassCardLabel, movementErrors, movementKindLabel, newStatementReasonValid, remainingForExpense, todayBogota } from '../../core/cards/cards.utils';
import { DIRECTION_LABELS, RECORDING_MODE_LABELS } from '../../shared/labels/domains/cards.labels';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { ExpensesApiService } from '../../core/expenses/expenses-api.service';
import { ExpenseResponseDto } from '../../shared/models';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';
import { DateEsPipe } from '../../shared/format/format.pipes';

/**
 * EF-11: cargos y créditos de la tarjeta que NO están registrados como gasto (intereses, comisiones, seguros, impuestos, devoluciones, reversiones).
 * `recording_mode`: NEW_CHARGE suma a la deuda; CLASSIFY_EXISTING_EXPENSE solo reclasifica un gasto ya registrado (no suma deuda). Una devolución exige su gasto de origen.
 */
@Component({
  selector: 'ef-card-movements',
  standalone: true,
  imports: [DateEsPipe, ReactiveFormsModule, FormsModule],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="movs-title" data-testid="card-movements">
      <h2 id="movs-title">Movimientos de tarjeta</h2>
      <p class="hint">Cargos y créditos del banco que no están registrados como gasto. Un cargo que ya digitaste como gasto se clasifica (no se duplica).</p>
      @if (loadError(); as text) {
        <p class="error" role="alert" data-testid="movements-error">{{ text }}</p>
      } @else if (!loaded()) {
        <p class="meta" role="status">Cargando movimientos…</p>
      } @else if (movements().length === 0) {
        <p class="meta" data-testid="movements-empty">Aún no hay movimientos de tarjeta registrados.</p>
      } @else {
        <div class="table-wrap">
          <table data-testid="movements-table">
            <caption class="sr-only">Movimientos de la tarjeta</caption>
            <thead><tr><th scope="col">Fecha</th><th scope="col">Tipo</th><th scope="col">Modo</th><th scope="col" class="num">Importe</th><th scope="col">Clasificación</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
            <tbody>
              @for (m of movements(); track m.id) {
                <tr [attr.data-testid]="'movement-' + m.id">
                  <td>{{ m.movementDate | dateEs }}</td>
                  <td>{{ kindLabel(m.kind) }} <span class="badge muted">{{ directionLabels[m.direction] }}</span>@if (m.reversedKind) { <small class="hint"> (revierte: {{ kindLabel(m.reversedKind) }})</small> }@if (m.expenseId) { <small class="hint"> gasto #{{ m.expenseId }}</small> }</td>
                  <td>{{ modeLabels[m.recordingMode] }}</td>
                  <td class="num" [class.neg]="m.direction === 'CREDIT'">{{ m.direction === 'CREDIT' ? '−' : '' }}{{ money(m.amount) }}</td>
                  <td>{{ classLabel(m.economicClass) }}@for (w of m.warnings ?? []; track w.code) { <small class="hint" [attr.data-testid]="'movement-warning-' + w.code"> · {{ warning(w) }}</small> }</td>
                  <td><span class="badge" [class.muted]="m.status !== 'ACTIVE'">{{ m.status === 'ACTIVE' ? 'Activo' : 'Anulado' }}</span>@if (m.cancelReason) { <small class="hint"> {{ m.cancelReason }}</small> }</td>
                  <td>@if (canWrite() && m.status === 'ACTIVE') { <button type="button" class="button btn-danger" [attr.data-testid]="'movement-cancel-' + m.id" (click)="startCancel(m.id)">Anular</button> }</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      @if (cancelling(); as id) {
        <div class="panel stack" role="group" aria-label="Anular movimiento" data-testid="movement-cancel-box">
          <label class="field"><span>Motivo de la anulación (5 a 500 caracteres)</span><textarea rows="2" maxlength="500" [ngModel]="reason()" (ngModelChange)="reason.set($event)" data-testid="movement-cancel-reason"></textarea></label>
          @if (actionError(); as text) { <p class="form-error" role="alert" data-testid="movement-cancel-error">{{ text }}</p> }
          <div class="actions">
            <button type="button" class="button btn-danger" data-testid="movement-cancel-confirm" [disabled]="busy()" (click)="confirmCancel(id)">Confirmar anulación</button>
            <button type="button" class="button" (click)="cancelling.set(null)">Cerrar</button>
          </div>
        </div>
      }

      @if (canWrite()) {
        <form [formGroup]="form" (ngSubmit)="submit()" class="ef-form" data-testid="movement-form" aria-label="Registrar cargo o crédito de tarjeta">
          <label class="field"><span>Tipo</span>
            <select formControlName="kind" data-testid="movement-kind">
              <option value="">Elige…</option>
              <optgroup label="Cargos">@for (k of chargeKinds; track k) { <option [value]="k">{{ kindLabel(k) }}</option> }</optgroup>
              <optgroup label="Créditos">@for (k of creditKinds; track k) { <option [value]="k">{{ kindLabel(k) }}</option> }</optgroup>
            </select>
          </label>
          <p class="meta" data-testid="movement-direction">Dirección: {{ directionText() }}</p>
          @if (isCharge()) {
            <label class="field"><span>Modo de registro</span>
              <select formControlName="recordingMode" data-testid="movement-mode">
                @for (m of modes; track m) { <option [value]="m">{{ modeLabels[m] }}</option> }
              </select>
            </label>
          }
          <label class="field"><span>Importe (COP)</span><input type="number" step="0.01" min="0.01" formControlName="amount" data-testid="movement-amount"></label>
          @if (!usesExpense()) {
            <label class="field"><span>Fecha</span><input type="date" formControlName="movementDate" [max]="today" data-testid="movement-date"></label>
          } @else if (needsRefundDate()) {
            <label class="field"><span>Fecha de la devolución</span><input type="date" formControlName="movementDate" [max]="today" data-testid="movement-date"></label>
          } @else {
            <p class="hint">La fecha del movimiento es la fecha del gasto que clasificas.</p>
          }
          @if (kind() === 'CHARGE_REVERSAL') {
            <label class="field"><span>Tipo de cargo que revierte</span>
              <select formControlName="reversedKind" data-testid="movement-reversed">
                <option value="">Elige…</option>
                @for (k of chargeKinds; track k) { <option [value]="k">{{ kindLabel(k) }}</option> }
              </select>
            </label>
          }
          @if (usesExpense()) {
            <label class="field wide"><span>{{ kind() === 'REFUND' ? 'Gasto de origen de la devolución' : 'Gasto que se clasifica' }}</span>
              <select formControlName="expense" data-testid="movement-expense">
                <option value="">Elige un gasto…</option>
                @for (e of expenses(); track e.id) { <option [value]="e.id">{{ e.expenseDate | dateEs }} · {{ e.description }} · {{ money(e.amount) }}</option> }
              </select>
            </label>
            @if (remaining(); as r) {
              <p class="info wide" data-testid="movement-remaining">
                {{ kind() === 'REFUND' ? 'Tope restante para devolver' : 'Tope restante para clasificar' }}: <strong>{{ money(r.remaining) }}</strong>
                (gasto {{ money(r.effective) }} − ya registrado {{ money(r.used) }}). El servidor valida el tope definitivo.
              </p>
            }
          }
          <label class="field wide"><span>Descripción (opcional)</span><input type="text" maxlength="300" formControlName="description" data-testid="movement-description"></label>
          @for (e of formErrors(); track e) { <p class="hint wide" data-testid="movement-hint">{{ e }}</p> }
          @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="movement-error">{{ text }}</p> }
          @if (message(); as text) { <p class="success wide" role="status" data-testid="movement-success">{{ text }}</p> }
          <div class="ef-form-actions"><button class="button btn-success" type="submit" data-testid="movement-save" [disabled]="saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : 'Registrar movimiento' }}</button></div>
        </form>
      } @else {
        <p class="hint" data-testid="movements-readonly">Solo el administrador o el titular de la tarjeta pueden registrar o anular movimientos.</p>
      }
    </section>
  `
})
export class CardMovementsComponent {
  private readonly api = inject(CardsApiService);
  private readonly expensesApi = inject(ExpensesApiService);
  private readonly catalogs = inject(CatalogsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();

  readonly accountId = input.required<number>();
  readonly financialAccountId = input.required<number>();
  readonly canWrite = input(false);
  readonly changed = output<void>();

  readonly today = todayBogota();
  readonly chargeKinds = CHARGE_KINDS;
  readonly creditKinds = ALL_KINDS.filter((k) => !CHARGE_KINDS.includes(k));
  readonly modes: RecordingMode[] = ['NEW_CHARGE', 'CLASSIFY_EXISTING_EXPENSE'];
  protected readonly modeLabels = RECORDING_MODE_LABELS;
  protected readonly directionLabels = DIRECTION_LABELS;
  protected readonly kindLabel = movementKindLabel;
  protected readonly classLabel = economicClassCardLabel;
  protected readonly money = amountText;
  protected readonly warning = cardWarningText;

  readonly movements = signal<MovementView[]>([]);
  readonly expenses = signal<ExpenseResponseDto[]>([]);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly cancelling = signal<number | null>(null);
  readonly reason = signal('');
  readonly busy = signal(false);
  readonly actionError = signal<string | null>(null);

  readonly form = new FormGroup({
    kind: new FormControl<CardMovementKind | ''>('', { nonNullable: true, validators: [Validators.required] }),
    recordingMode: new FormControl<RecordingMode>('NEW_CHARGE', { nonNullable: true }),
    amount: new FormControl<number | null>(null, [Validators.required]),
    movementDate: new FormControl(this.today, { nonNullable: true }),
    reversedKind: new FormControl<CardMovementKind | ''>('', { nonNullable: true }),
    expense: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] })
  });
  private readonly value = signal(this.form.getRawValue());
  readonly kind = computed(() => this.value().kind);
  readonly isCharge = computed(() => directionOf(this.kind()) === 'CHARGE');
  readonly usesExpense = computed(() => this.kind() === 'REFUND' || (this.isCharge() && this.value().recordingMode === 'CLASSIFY_EXISTING_EXPENSE'));
  readonly directionText = computed(() => (directionOf(this.kind()) ? DIRECTION_LABELS[directionOf(this.kind()) as string] : 'según el tipo'));
  readonly needsRefundDate = computed(() => this.kind() === 'REFUND');
  /** Tope restante del gasto elegido (gasto − devoluciones o clasificaciones ACTIVAS ya registradas en esta tarjeta). */
  readonly remaining = computed(() => {
    const id = Number(this.value().expense) || null;
    const expense = this.expenses().find((e) => e.id === id);

    return expense ? remainingForExpense(expense.amount, this.movements(), expense.id, this.kind() === 'REFUND' ? 'REFUND' : 'CLASSIFY_EXISTING_EXPENSE') : null;
  });
  readonly formErrors = computed(() => this.currentErrors());

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.value.set(this.form.getRawValue());
      if (!this.saving()) {
        this.key.renew();
      }
    });
    effect(() => {
      const account = this.accountId();
      const card = this.financialAccountId();
      untracked(() => this.load(account, card));
    });
    effect(() => {
      if (this.usesExpense() && this.expenses().length === 0) {
        untracked(() => this.loadExpenses());
      }
    });
  }

  get idempotencyKey(): string {
    return this.key.current;
  }

  private currentErrors(): string[] {
    const v = this.value();
    if (!v.kind && !v.amount) {
      return [];
    }

    return movementErrors({ kind: v.kind, recordingMode: v.recordingMode, amount: v.amount, movementDate: v.movementDate, expenseId: Number(v.expense) || null, reversedKind: v.reversedKind }, this.today);
  }

  load(accountId: number, faId: number): void {
    this.api.listMovements(accountId, faId, { size: 100 }).pipe(take(1)).subscribe({
      next: (page) => {
        this.movements.set(page.content);
        this.loaded.set(true);
        this.loadError.set(null);
      },
      error: (error: unknown) => {
        this.loaded.set(true);
        this.loadError.set(cardErrorMessage(error));
      }
    });
  }

  /** Gastos activos pagados con tarjeta de crédito (si el catálogo falla se listan los activos y el servidor valida con CARD_EXPENSE_INVALID). */
  private loadExpenses(): void {
    this.catalogs
      .listPaymentMethods(this.accountId(), { size: 100 })
      .pipe(
        take(1),
        catchError(() => of(null)),
        switchMap((methods) => {
          const ids = (methods?.content ?? []).filter((m) => m.type === 'CREDIT_CARD').map((m) => m.id);

          return this.expensesApi.listExpenses(this.accountId(), { status: 'ACTIVE', size: 100, sort: 'expenseDate,desc', paymentMethodIds: ids.length ? ids : null });
        })
      )
      .subscribe({ next: (page) => this.expenses.set(page.content), error: () => this.expenses.set([]) });
  }

  submit(): void {
    if (this.saving()) {
      return;
    }
    this.error.set(null);
    this.message.set(null);
    const v = this.form.getRawValue();
    const problems = this.currentErrors();
    if (problems.length) {
      this.error.set(problems[0]);
      return;
    }
    const kind = v.kind as CardMovementKind;
    const mode: RecordingMode = directionOf(kind) === 'CHARGE' ? v.recordingMode : 'NEW_CHARGE';
    const expenseId = this.usesExpense() ? Number(v.expense) : null;

    this.saving.set(true);
    this.api
      .createMovement(this.accountId(), this.financialAccountId(), {
        kind,
        recordingMode: mode,
        amount: Number(v.amount),
        movementDate: this.usesExpense() && kind !== 'REFUND' ? this.expenses().find((e) => e.id === expenseId)?.expenseDate ?? v.movementDate : v.movementDate,
        expenseId,
        reversedKind: kind === 'CHARGE_REVERSAL' ? (v.reversedKind as CardMovementKind) : null,
        description: v.description.trim() || null,
        idempotencyKey: this.key.current
      })
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.saving.set(false);
          this.message.set(result.replayed ? 'Este movimiento ya estaba registrado (reintento seguro): no se duplicó.' : 'Movimiento registrado.');
          this.key.renew();
          this.load(this.accountId(), this.financialAccountId());
          this.changed.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(cardErrorMessage(error));
        }
      });
  }

  startCancel(id: number): void {
    this.reason.set('');
    this.actionError.set(null);
    this.cancelling.set(id);
  }

  confirmCancel(id: number): void {
    if (!newStatementReasonValid(this.reason())) {
      this.actionError.set(cardErrorMessage({ error: { code: 'CARD_MOVEMENT_REASON_REQUIRED' } }));
      return;
    }
    this.busy.set(true);
    this.api.cancelMovement(this.accountId(), this.financialAccountId(), id, this.reason().trim()).pipe(take(1)).subscribe({
      next: () => {
        this.busy.set(false);
        this.cancelling.set(null);
        this.load(this.accountId(), this.financialAccountId());
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.actionError.set(cardErrorMessage(error));
      }
    });
  }
}
