import { CurrencyPipe } from '@angular/common';
import { Component, ElementRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { take } from 'rxjs';

import { DebtsStore } from '../../../core/debts/debts.store';
import { LiquidityStore } from '../../../core/liquidity/liquidity.store';
import {
  AccountMemberResponseDto,
  CapitalCashEffect,
  CapitalCashNoneReason,
  CapitalMovementResponse,
  CreateCapitalMovementRequest,
  DatePrecision,
  DebtResponseDto,
  PaymentMethodResponseDto
} from '../../../shared/models';
import { enumLabel } from '../../../shared/ui/enum-labels';
import { rememberFocus, restoreFocus } from '../../../shared/ui/focus.utils';
import { todayBogota } from '../../../core/liquidity/liquidity.utils';
import { interestOnlyErrorMessage, movementDateText, newIdempotencyKey } from './interest-only.utils';

export const CASH_NONE_REASON_LABELS: Readonly<Record<CapitalCashNoneReason, string>> = {
  ALREADY_RECORDED_ELSEWHERE: 'Ya lo registré en otro lugar (como ingreso)',
  NON_CASH: 'No hubo dinero (sin movimiento de caja)',
  HISTORICAL_PRE_REGISTRATION: 'Histórico anterior al registro en Easy Finance'
};


/** EF-05: «Movimientos de capital» (solo INTEREST_ONLY activa). Ampliaciones históricas: sin ingreso ni caja. */
@Component({
  selector: 'ef-capital-movements',
  standalone: true,
  imports: [CurrencyPipe, ReactiveFormsModule],
  styles: `
    :host { display: block; }
    .cm { display: grid; gap: 0.75rem; }
    .cm h3, .cm p { margin: 0; }
    .hint, .meta { color: var(--color-text-secondary); font-size: 0.85rem; }
    .form-error { color: var(--color-error-text); }
    .cm-list { display: grid; gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
    .cm-item { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem 0.75rem; border: 1px solid var(--color-border); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--color-bg-panel); }
    .cm-item.cancelled { opacity: 0.75; }
    .cm-main { display: grid; gap: 0.15rem; min-width: 0; flex: 1 1 12rem; }
    .cm-main strong { color: var(--color-text); overflow-wrap: anywhere; }
    .cm-side { display: grid; justify-items: end; align-content: start; gap: 0.4rem; }
    .badge { display: inline-block; border-radius: 999px; background: var(--color-info-bg); color: var(--color-info-text); padding: 0.15rem 0.55rem; font-size: 0.8rem; font-weight: 700; }
    .badge.cancelled { background: var(--color-border); color: var(--color-text-secondary); }
    .cm-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.85rem; border: 1px solid var(--color-border); border-radius: 8px; padding: 0.85rem; background: var(--color-bg); }
    .cm-form > * { min-width: 0; }
    .cm-form .wide { grid-column: 1 / -1; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .confirm-box { display: grid; gap: 0.5rem; border: 1px solid var(--color-warning-border); border-radius: 8px; background: var(--color-warning-bg); color: var(--color-warning-text); padding: 0.75rem; }
    .confirm-box p { margin: 0; }
    .cash-effect { display: grid; gap: 0.5rem; border: 1px solid var(--color-border); border-radius: 8px; padding: 0.6rem 0.75rem; }
    .mode-row { display: flex; gap: 0.5rem; align-items: center; }
    .btn-sm { min-height: 2.25rem; padding: 0.35rem 0.75rem; font-size: 0.9rem; }
  `,
  template: `
    <section class="cm" aria-labelledby="cm-title">
      <h3 id="cm-title">Movimientos de capital</h3>
      <p class="hint">Aquí se ve de qué se compone el capital prestado. Cada ampliación puede ser histórica (sin movimiento de caja) o un préstamo recibido que entra a la liquidez.</p>

      @if (loadingList()) {
        <p class="meta" role="status" aria-live="polite">Cargando movimientos…</p>
      }
      @if (loadError(); as message) {
        <p class="form-error" role="alert">{{ message }}</p>
      }
      @if (successMessage(); as message) {
        <p class="meta ok" role="status" aria-live="polite">{{ message }}</p>
      }

      @if (store.capitalMovements().length) {
        <ul class="cm-list">
          @for (movement of store.capitalMovements(); track movement.id) {
            <li class="cm-item" [class.cancelled]="movement.status === 'CANCELLED'">
              <div class="cm-main">
                <strong>{{ typeLabel(movement) }} · {{ movement.amount | currency: 'COP':'symbol-narrow':'1.0-0' }}</strong>
                <span class="meta">{{ dateText(movement) }}</span>
                @if (movement.notes) {
                  <span class="meta">{{ movement.notes }}</span>
                }
                @if (movement.cashEffect === 'CASH_INFLOW') {
                  <span class="meta" data-testid="movement-cash-inflow">Préstamo recibido con efecto de caja: entra a la liquidez de la cuenta del medio de pago indicado. No es un ingreso operativo.</span>
                } @else if (movement.movementType === 'ADDITIONAL_DISBURSEMENT') {
                  <span class="meta">Ampliación histórica: no genera movimiento de caja.</span>
                  @if (movement.cashNoneReason) {
                    <span class="meta" data-testid="movement-none-reason">Motivo: {{ noneReasonLabel(movement.cashNoneReason) }}@if (movement.cashReference; as ref) { (ingreso #{{ ref.id }}) }.</span>
                  }
                }
              </div>
              <div class="cm-side">
                <span class="badge" [class.cancelled]="movement.status === 'CANCELLED'">{{ movement.status === 'CANCELLED' ? 'Anulado' : 'Activo' }}</span>
                @if (canCancel(movement)) {
                  <button class="btn-danger btn-sm" type="button" [attr.data-cancel-id]="movement.id" [attr.aria-label]="'Anular ampliación de ' + (movement.amount | currency: 'COP':'symbol-narrow':'1.0-0')" [disabled]="store.isSaving()" (click)="askCancel(movement)">Anular</button>
                }
              </div>
              @if (cancelling()?.id === movement.id) {
                <div class="confirm-box" role="alertdialog" aria-labelledby="cm-cancel-title" aria-describedby="cm-cancel-desc" (keydown.escape)="dismissCancel()">
                  <strong id="cm-cancel-title">Confirmar anulación</strong>
                  @if (cancelForeign(movement)) {
                    <p class="form-error" role="note" data-testid="cancel-foreign-note">Este préstamo movió una cuenta financiera ajena: solo su titular puede anularlo.</p>
                  }
                  <p id="cm-cancel-desc">¿Anular la ampliación de {{ movement.amount | currency: 'COP':'symbol-narrow':'1.0-0' }}? El capital desembolsado y el pendiente disminuirán en ese valor. No se modifican pagos ni gastos.</p>
                  @if (cancelError(); as message) {
                    <p class="form-error" role="alert">{{ message }}</p>
                  }
                  <div class="actions">
                    <button class="btn-danger btn-sm" type="button" [disabled]="store.isSaving() || cancelForeign(movement)" (click)="confirmCancel()">{{ store.isSaving() ? 'Anulando…' : 'Confirmar anulación' }}</button>
                    <button class="button secondary btn-sm cm-back" type="button" [disabled]="store.isSaving()" (click)="dismissCancel()">Volver</button>
                  </div>
                </div>
              }
            </li>
          }
        </ul>
      } @else if (!loadError()) {
        <p class="meta">Aún no hay movimientos de capital registrados.</p>
      }

      @if (canWrite()) {
        @if (!showForm()) {
          <div class="actions">
            <button id="cm-open-form" class="button btn-info" type="button" (click)="openForm()">Registrar ampliación de capital</button>
          </div>
        } @else {
          <form class="cm-form" [formGroup]="form" aria-labelledby="cm-form-title" [attr.aria-busy]="submitting()" (ngSubmit)="submitForm()" (keydown.escape)="onFormEscape()">
            <strong id="cm-form-title" class="wide">Registrar ampliación de capital</strong>
            @if (isCashInflow()) {
              <p class="hint wide" data-testid="effect-text-inflow">Préstamo recibido: entra a la liquidez de la cuenta del medio de pago, no es ingreso. Aumenta el capital prestado y el pendiente.</p>
            } @else {
              <p class="hint wide" data-testid="effect-text-none">Ampliación histórica: no genera movimiento de caja. Solo aumenta el capital prestado y el pendiente.</p>
            }
            <label class="field">
              <span>Monto de la ampliación</span>
              <input type="number" min="0.01" step="0.01" formControlName="amount" inputmode="decimal">
            </label>
            <label class="field">
              <span>Precisión de la fecha</span>
              <select formControlName="datePrecision">
                <option value="EXACT">Exacta</option>
                <option value="APPROXIMATE">Aproximada</option>
                <option value="UNKNOWN">Desconocida</option>
              </select>
            </label>
            @if (form.controls.datePrecision.value !== 'UNKNOWN') {
              <label class="field">
                <span>Fecha {{ form.controls.datePrecision.value === 'EXACT' ? '' : '(aproximada, opcional)' }}</span>
                <input type="date" formControlName="movementDate">
                @if (form.controls.datePrecision.value === 'APPROXIMATE') {
                  <small class="meta">Aproximada: se mostrará solo el mes y el año.</small>
                }
              </label>
            }
            <fieldset class="wide cash-effect" data-testid="cash-effect-fieldset">
              <legend>Efecto de caja</legend>
              <label class="mode-row">
                <input type="radio" formControlName="cashEffect" value="NONE" data-testid="cash-effect-none">
                <span>Sin efecto de caja (registro histórico)</span>
              </label>
              <label class="mode-row">
                <input type="radio" formControlName="cashEffect" value="CASH_INFLOW" data-testid="cash-effect-inflow">
                <span>Préstamo recibido: el dinero entró a una cuenta</span>
              </label>
              @if (isCashInflow()) {
                <p class="hint" data-testid="cash-inflow-hint">Entra a la liquidez de la cuenta financiera del medio de pago, como financiación (no es un ingreso). Requiere fecha exacta que no sea futura y posterior a la apertura de esa cuenta.</p>
                <label class="field">
                  <span>Medio de pago que recibió el dinero</span>
                  <select formControlName="paymentMethodId" data-testid="cash-method">
                    <option [ngValue]="null">Selecciona</option>
                    @for (method of cashMethods(); track method.id) {
                      <option [ngValue]="method.id" [disabled]="isForeign(method.id)">{{ method.name }}{{ isForeign(method.id) ? ' (cuenta ajena: no disponible)' : '' }}</option>
                    }
                  </select>
                  @if (hasForeign()) {
                    <small class="meta" role="note" data-testid="foreign-method-note">Solo puedes mover cuentas financieras de las que eres titular: los medios vinculados a cuentas ajenas o sin titular no están disponibles. Un medio sin cuenta vinculada sí se puede usar.</small>
                  }
                </label>
                <label class="field">
                  <span>Participante que recibió el dinero</span>
                  <select formControlName="participantId" data-testid="cash-participant">
                    <option [ngValue]="null">Selecciona</option>
                    @for (member of activeMembers(); track member.participantId) {
                      <option [ngValue]="member.participantId">{{ member.displayName || member.email }}</option>
                    }
                  </select>
                </label>
                @if (!cashMethods().length) {
                  <p class="form-error wide">No hay medios de pago activos distintos de tarjeta de crédito para recibir el dinero.</p>
                }
              } @else {
                <label class="field">
                  <span>Motivo (opcional)</span>
                  <select formControlName="cashNoneReason" data-testid="cash-none-reason">
                    <option value="">Sin indicar</option>
                    @for (reason of noneReasons; track reason) {
                      <option [value]="reason">{{ noneReasonLabel(reason) }}</option>
                    }
                  </select>
                </label>
                @if (form.controls.cashNoneReason.value === 'ALREADY_RECORDED_ELSEWHERE') {
                  <label class="field">
                    <span>Número del ingreso donde ya lo registraste (opcional)</span>
                    <input type="number" min="1" step="1" formControlName="cashReferenceIncomeId" data-testid="cash-reference">
                    <small class="meta">Ese ingreso se reclasifica como préstamo recibido en los indicadores de Flujos financieros.</small>
                  </label>
                }
              }
            </fieldset>
            <label class="field wide">
              <span>Notas (opcional)</span>
              <textarea rows="2" maxlength="500" formControlName="notes"></textarea>
            </label>
            @if (form.touched && form.controls.amount.invalid) {
              <p class="form-error wide">El monto debe ser mayor a cero.</p>
            }
            @if (form.touched && form.hasError('exactDateRequired')) {
              <p class="form-error wide">Si la fecha es exacta, indica cuál es.</p>
            }
            @if (form.touched && form.hasError('cashNotReady')) {
              <p class="form-error wide" data-testid="cash-not-ready">Para un préstamo recibido con efecto de caja indica fecha exacta, medio de pago y participante.</p>
            }
            @if (form.touched && form.hasError('cashDateInFuture')) {
              <p class="form-error wide" data-testid="cash-date-future">La fecha del préstamo recibido no puede ser futura.</p>
            }
            @if (confirming()) {
              <div class="confirm-box wide" role="alertdialog" aria-labelledby="cm-confirm-title" aria-describedby="cm-confirm-desc">
                <strong id="cm-confirm-title">Confirmar ampliación</strong>
                @if (isCashInflow()) {
                  <p id="cm-confirm-desc" data-testid="confirm-inflow">Se registrará un préstamo recibido de {{ form.controls.amount.value | currency: 'COP':'symbol-narrow':'1.0-0' }} que entra a la liquidez de la cuenta del medio de pago elegido. Aumenta el capital prestado y el pendiente; no es un ingreso operativo.</p>
                } @else {
                  <p id="cm-confirm-desc">Se registrará una ampliación histórica de {{ form.controls.amount.value | currency: 'COP':'symbol-narrow':'1.0-0' }}. Aumenta el capital prestado y el pendiente; no genera movimiento de caja.</p>
                }
                <p class="meta confirm-date">{{ confirmDateText() }}</p>
                <div class="actions">
                  <button class="button btn-success btn-sm" type="button" [disabled]="submitting() || store.isSaving()" (click)="confirmCreate()">{{ submitting() ? 'Guardando…' : 'Confirmar ampliación' }}</button>
                  <button class="button secondary btn-sm cm-edit" type="button" [disabled]="submitting() || store.isSaving()" (click)="backToEdit()">Editar</button>
                </div>
              </div>
            }
            @if (formError(); as message) {
              <p class="form-error wide" role="alert">{{ message }}</p>
            }
            @if (!confirming()) {
              <div class="actions wide">
                <button class="button btn-success" type="submit" [disabled]="form.invalid">Continuar</button>
                <button class="btn-danger" type="button" (click)="closeForm()">Cancelar</button>
              </div>
            }
          </form>
        }
      }
    </section>
  `
})
export class CapitalMovementsComponent {
  protected readonly store = inject(DebtsStore);

  readonly accountId = input.required<number>();
  readonly debt = input.required<DebtResponseDto>();
  readonly canWrite = input(true);
  /** EF-09: medios de pago y miembros para el préstamo recibido con efecto de caja (el padre ya los carga). */
  readonly paymentMethods = input<PaymentMethodResponseDto[]>([]);
  readonly members = input<AccountMemberResponseDto[]>([]);
  readonly cashMethods = computed(() => this.paymentMethods().filter((method) => method.type !== 'CREDIT_CARD'));
  readonly activeMembers = computed(() => this.members().filter((member) => member.status === 'ACTIVE'));
  protected readonly noneReasons = Object.keys(CASH_NONE_REASON_LABELS) as CapitalCashNoneReason[];
  private readonly debtId = computed(() => this.debt().id);

  readonly showForm = signal(false);
  readonly confirming = signal(false);
  readonly cancelling = signal<CapitalMovementResponse | null>(null);
  readonly formError = signal<string | null>(null);
  readonly cancelError = signal<string | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly loadingList = signal(false);
  /** Anti doble clic: verdadero mientras la petición de creación está en curso. */
  readonly submitting = signal(false);
  /** Clave de idempotencia del envío actual: se reutiliza en reintentos idénticos y se regenera al cambiar el contenido. */
  private idempotencyKey = newIdempotencyKey();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private formTrigger: HTMLElement | null = null;
  private cancelTrigger: HTMLElement | null = null;

  readonly form = new FormGroup(
    {
      amount: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(0.01)] }),
      datePrecision: new FormControl<DatePrecision>('UNKNOWN', { nonNullable: true }),
      movementDate: new FormControl<string>('', { nonNullable: true }),
      cashEffect: new FormControl<CapitalCashEffect>('NONE', { nonNullable: true }),
      paymentMethodId: new FormControl<number | null>(null),
      participantId: new FormControl<number | null>(null),
      cashNoneReason: new FormControl<CapitalCashNoneReason | ''>('', { nonNullable: true }),
      cashReferenceIncomeId: new FormControl<number | null>(null),
      notes: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(500)] })
    },
    {
      validators: (group) => {
        const errors: Record<string, true> = {};
        const precision = group.get('datePrecision')?.value;
        const date = group.get('movementDate')?.value as string;

        if (precision === 'EXACT' && !date) {
          errors['exactDateRequired'] = true;
        }
        if (group.get('cashEffect')?.value === 'CASH_INFLOW') {
          if (precision !== 'EXACT' || !date || !group.get('paymentMethodId')?.value || !group.get('participantId')?.value) {
            errors['cashNotReady'] = true;
          } else if (date > todayBogota()) {
            errors['cashDateInFuture'] = true;
          }
        }

        return Object.keys(errors).length ? errors : null;
      }
    }
  );

  protected readonly cashEffectValue = signal<CapitalCashEffect>('NONE');
  readonly isCashInflow = computed(() => this.cashEffectValue() === 'CASH_INFLOW');

  /** Clave vigente (solo lectura; útil para pruebas y diagnóstico). */
  get currentIdempotencyKey(): string {
    return this.idempotencyKey;
  }

  constructor() {
    // Cualquier cambio de contenido es un envío distinto: nueva clave (evita 409 por reutilizar una clave con otro contenido).
    this.form.controls.cashEffect.valueChanges.pipe(takeUntilDestroyed()).subscribe((effect) => {
      this.cashEffectValue.set(effect);
      if (effect === 'CASH_INFLOW') {
        // Un préstamo con caja exige fecha exacta; se propone y el usuario la completa.
        this.form.controls.datePrecision.setValue('EXACT');
        this.form.controls.cashNoneReason.setValue('');
        this.form.controls.cashReferenceIncomeId.setValue(null);
      } else {
        this.form.controls.paymentMethodId.setValue(null);
        this.form.controls.participantId.setValue(null);
      }
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (!this.submitting()) {
        this.idempotencyKey = newIdempotencyKey();
      }
    });
    effect(() => {
      const methods = this.cashMethods();
      const accountId = this.accountId();
      untracked(() => this.liquidityStore.loadMethodAccess(accountId, methods.map((method) => method.id)));
    });
    // Solo cambiar de cuenta o de deuda recarga la lista (un `debt` actualizado con el mismo id no la reinicia).
    effect(() => {
      const accountId = this.accountId();
      const debtId = this.debtId();
      untracked(() => {
        this.showForm.set(false);
        this.confirming.set(false);
        this.cancelling.set(null);
        this.loadError.set(null);
        this.successMessage.set(null);
        this.store.capitalMovements.set([]);
        this.loadingList.set(true);
        this.store
          .loadCapitalMovements(accountId, debtId)
          .pipe(take(1))
          .subscribe({
            next: () => this.loadingList.set(false),
            error: (error: unknown) => {
              this.loadingList.set(false);
              this.loadError.set(interestOnlyErrorMessage(error, 'No se pudieron cargar los movimientos de capital.'));
            }
          });
      });
    });
  }

  private readonly liquidityStore = inject(LiquidityStore);

  /** EF-09 (D4): MEMBER no puede mover cuentas financieras ajenas (403 `DEBT_FINANCIAL_ACCOUNT_NOT_ALLOWED` como protección). */
  isForeign(methodId: number): boolean {
    return this.liquidityStore.isMethodForeign(methodId, this.form.controls.movementDate.value);
  }

  hasForeign(): boolean {
    return this.cashMethods().some((method) => this.isForeign(method.id));
  }

  cancelForeign(movement: CapitalMovementResponse): boolean {
    return movement.cashEffect === 'CASH_INFLOW' && this.liquidityStore.isMethodForeign(movement.paymentMethodId, movement.movementDate);
  }

  noneReasonLabel(reason: string | null | undefined): string {
    return (reason && (CASH_NONE_REASON_LABELS as Record<string, string>)[reason]) || 'Sin motivo indicado';
  }

  typeLabel(movement: CapitalMovementResponse): string {
    return enumLabel(movement.movementType);
  }

  /** Fecha que se enviará, según la precisión elegida (aproximada sin día; desconocida sin fecha). */
  confirmDateText(): string {
    const raw = this.form.getRawValue();

    return movementDateText(raw.datePrecision === 'UNKNOWN' ? null : raw.movementDate || null, raw.datePrecision);
  }

  dateText(movement: CapitalMovementResponse): string {
    return movementDateText(movement.movementDate, movement.datePrecision);
  }

  canCancel(movement: CapitalMovementResponse): boolean {
    return this.canWrite() && movement.movementType === 'ADDITIONAL_DISBURSEMENT' && movement.status === 'ACTIVE';
  }

  openForm(): void {
    this.formTrigger = rememberFocus();
    this.form.reset({ amount: null, datePrecision: 'UNKNOWN', movementDate: '', cashEffect: 'NONE', paymentMethodId: null, participantId: null, cashNoneReason: '', cashReferenceIncomeId: null, notes: '' });
    this.cashEffectValue.set('NONE');
    this.formError.set(null);
    this.successMessage.set(null);
    this.confirming.set(false);
    this.idempotencyKey = newIdempotencyKey();
    this.showForm.set(true);
    this.focus('.cm-form input[formControlName="amount"]');
  }

  closeForm(): void {
    this.showForm.set(false);
    this.confirming.set(false);
    this.formError.set(null);
    restoreFocus(this.formTrigger, '#cm-open-form', this.host.nativeElement);
  }

  onFormEscape(): void {
    if (this.submitting()) {
      return;
    }

    if (this.confirming()) {
      this.backToEdit();
    } else {
      this.closeForm();
    }
  }

  backToEdit(): void {
    this.confirming.set(false);
    this.focus('.cm-form input[formControlName="amount"]');
  }

  dismissCancel(): void {
    if (this.store.isSaving()) {
      return;
    }

    const id = this.cancelling()?.id;
    this.cancelling.set(null);
    restoreFocus(this.cancelTrigger, id === undefined ? undefined : `[data-cancel-id="${id}"]`, this.host.nativeElement);
  }

  private focus(selector: string): void {
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus());
  }

  submitForm(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.formError.set(null);
    this.confirming.set(true);
    this.focus('.cm-form .confirm-box .btn-success');
  }

  confirmCreate(): void {
    if (this.form.invalid || !this.confirming() || this.submitting() || this.store.isSaving()) {
      return;
    }

    const raw = this.form.getRawValue();
    // La clave es obligatoria en el contrato: nunca se envía una petición sin ella.
    this.idempotencyKey ||= newIdempotencyKey();
    const request: CreateCapitalMovementRequest = {
      movementType: 'ADDITIONAL_DISBURSEMENT',
      amount: Number(raw.amount),
      movementDate: raw.datePrecision === 'UNKNOWN' ? null : raw.movementDate || null,
      datePrecision: raw.datePrecision,
      cashEffect: raw.cashEffect,
      notes: raw.notes.trim() || null,
      idempotencyKey: this.idempotencyKey
    };

    if (raw.cashEffect === 'CASH_INFLOW') {
      request.paymentMethodId = raw.paymentMethodId;
      request.participantId = raw.participantId;
    } else if (raw.cashNoneReason) {
      request.cashNoneReason = raw.cashNoneReason;
      if (raw.cashNoneReason === 'ALREADY_RECORDED_ELSEWHERE' && raw.cashReferenceIncomeId) {
        request.cashReference = { kind: 'EF_INCOME', id: Number(raw.cashReferenceIncomeId) };
      }
    }

    this.submitting.set(true);

    this.store
      .createCapitalMovement(this.accountId(), this.debt().id, request)
      .pipe(take(1))
      .subscribe({
        next: (response) => {
          // 201 (nueva) y 200 (repetición con la misma clave, `replayed`): el movimiento existe una sola vez.
          this.submitting.set(false);
          this.idempotencyKey = newIdempotencyKey();
          this.successMessage.set(
            response?.replayed
              ? 'Este movimiento ya estaba registrado (reintento seguro): no se duplicó.'
              : request.cashEffect === 'CASH_INFLOW'
              ? 'Préstamo recibido registrado. Entró a la liquidez como financiación (no es un ingreso operativo).'
              : 'Ampliación registrada. No se generó ingreso ni movimiento de caja.'
          );
          this.closeForm();
        },
        error: (error: unknown) => {
          // La clave NO se regenera: reintentar el mismo envío no debe duplicar la ampliación.
          this.submitting.set(false);
          this.confirming.set(false);
          this.formError.set(interestOnlyErrorMessage(error, 'No se pudo registrar la ampliación de capital.'));
          this.focus('.cm-form input[formControlName="amount"]');
        }
      });
  }

  askCancel(movement: CapitalMovementResponse): void {
    this.cancelTrigger = rememberFocus();
    this.cancelError.set(null);
    this.successMessage.set(null);
    this.cancelling.set(movement);
    this.focus('.confirm-box .cm-back');
  }

  confirmCancel(): void {
    const movement = this.cancelling();

    if (!movement || !this.canCancel(movement)) {
      return;
    }

    this.store
      .cancelCapitalMovement(this.accountId(), this.debt().id, movement.id)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.cancelling.set(null);
          this.successMessage.set('Ampliación anulada.');
          restoreFocus(null, '#cm-open-form', this.host.nativeElement);
        },
        error: (error: unknown) => {
          this.cancelError.set(interestOnlyErrorMessage(error, 'No se pudo anular la ampliación. Revisa el estado de la deuda e inténtalo de nuevo.'));
          this.focus('.confirm-box .cm-back');
        }
      });
  }
}
