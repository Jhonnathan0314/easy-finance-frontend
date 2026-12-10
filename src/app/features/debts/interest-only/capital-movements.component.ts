import { CurrencyPipe } from '@angular/common';
import { Component, ElementRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { take } from 'rxjs';

import { DebtsStore } from '../../../core/debts/debts.store';
import { CapitalMovementResponse, CreateCapitalMovementRequest, DatePrecision, DebtResponseDto } from '../../../shared/models';
import { enumLabel } from '../../../shared/ui/enum-labels';
import { rememberFocus, restoreFocus } from '../../../shared/ui/focus.utils';
import { interestOnlyErrorMessage, movementDateText, newIdempotencyKey } from './interest-only.utils';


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
    .btn-sm { min-height: 2.25rem; padding: 0.35rem 0.75rem; font-size: 0.9rem; }
  `,
  template: `
    <section class="cm" aria-labelledby="cm-title">
      <h3 id="cm-title">Movimientos de capital</h3>
      <p class="hint">Aquí se ve de qué se compone el capital prestado. Una ampliación histórica no genera ingreso ni movimiento de caja.</p>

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
                @if (movement.movementType === 'ADDITIONAL_DISBURSEMENT') {
                  <span class="meta">Ampliación histórica: no genera ingreso ni movimiento de caja.</span>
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
                  <p id="cm-cancel-desc">¿Anular la ampliación de {{ movement.amount | currency: 'COP':'symbol-narrow':'1.0-0' }}? El capital desembolsado y el pendiente disminuirán en ese valor. No se modifican pagos ni gastos.</p>
                  @if (cancelError(); as message) {
                    <p class="form-error" role="alert">{{ message }}</p>
                  }
                  <div class="actions">
                    <button class="btn-danger btn-sm" type="button" [disabled]="store.isSaving()" (click)="confirmCancel()">{{ store.isSaving() ? 'Anulando…' : 'Confirmar anulación' }}</button>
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
            <p class="hint wide">Ampliación histórica: no genera ingreso ni movimiento de caja. Solo aumenta el capital prestado y el pendiente.</p>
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
            @if (confirming()) {
              <div class="confirm-box wide" role="alertdialog" aria-labelledby="cm-confirm-title" aria-describedby="cm-confirm-desc">
                <strong id="cm-confirm-title">Confirmar ampliación</strong>
                <p id="cm-confirm-desc">Se registrará una ampliación histórica de {{ form.controls.amount.value | currency: 'COP':'symbol-narrow':'1.0-0' }}. Aumenta el capital prestado y el pendiente; no genera ingreso ni movimiento de caja.</p>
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
      notes: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(500)] })
    },
    { validators: (group) => (group.get('datePrecision')?.value === 'EXACT' && !group.get('movementDate')?.value ? { exactDateRequired: true } : null) }
  );

  /** Clave vigente (solo lectura; útil para pruebas y diagnóstico). */
  get currentIdempotencyKey(): string {
    return this.idempotencyKey;
  }

  constructor() {
    // Cualquier cambio de contenido es un envío distinto: nueva clave (evita 409 por reutilizar una clave con otro contenido).
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (!this.submitting()) {
        this.idempotencyKey = newIdempotencyKey();
      }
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
    this.form.reset({ amount: null, datePrecision: 'UNKNOWN', movementDate: '', notes: '' });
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
      cashEffect: 'NONE',
      notes: raw.notes.trim() || null,
      idempotencyKey: this.idempotencyKey
    };

    this.submitting.set(true);

    this.store
      .createCapitalMovement(this.accountId(), this.debt().id, request)
      .pipe(take(1))
      .subscribe({
        next: () => {
          // 201 (nueva) y 200 (repetición con la misma clave) se tratan igual: el movimiento ya existe una sola vez.
          this.submitting.set(false);
          this.idempotencyKey = newIdempotencyKey();
          this.successMessage.set('Ampliación registrada. No se generó ingreso ni movimiento de caja.');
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
