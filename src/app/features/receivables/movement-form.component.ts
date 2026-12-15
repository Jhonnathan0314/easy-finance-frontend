import { Component, DestroyRef, ElementRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { MovementBody, MovementResult, PreviewResult, RecMovementType, RecMovementView, ReceivableView } from '../../shared/models';
import {
  MovementGroup,
  MovementFieldsComponent,
  Option,
  buildMovementBody,
  buildMovementGroup,
  movementFormErrors
} from './movement-fields.component';
import { isPreviewStale, receivableErrorMessage, warningMessage } from './receivable-errors';
import { CASH_GENERAL_FLOW_NOTICE, IdempotencyKeyHolder, copText, stateLabel } from './receivable.utils';

/** Precarga el formulario con un movimiento existente (para reemplazarlo). */
export function patchMovementGroup(group: MovementGroup, movement: RecMovementView): void {
  const precision = movement.date?.precision ?? 'UNKNOWN';
  const date = movement.date?.date ?? '';
  group.reset({
    capitalAmount: String(movement.capitalAmount),
    interestAmount: String(movement.interestAmount ?? 0),
    datePrecision: precision,
    date: precision === 'MONTH' ? date.slice(0, 7) : precision === 'YEAR' ? date.slice(0, 4) : precision === 'EXACT' ? date : '',
    cashEffect: movement.cashEffect ?? 'NONE',
    cashNoneReason: movement.cashNoneReason ?? '',
    paymentMethodId: movement.paymentMethodId?.toString() ?? '',
    participantId: movement.participantId?.toString() ?? '',
    notes: movement.notes ?? '',
    referenceKind: movement.cashReferenceKind ?? '',
    referenceId: movement.cashReferenceId?.toString() ?? '',
    referenceText: movement.cashReferenceText ?? ''
  });
}

/** Registro de cobro/desembolso y reemplazo de movimiento: vista previa obligatoria y confirmación con `previewHash`. */
@Component({
  selector: 'ef-movement-form',
  standalone: true,
  imports: [ReactiveFormsModule, MovementFieldsComponent],
  styles: `
    :host { display: block; }
    .mf { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.85rem; border: 1px solid var(--color-border); border-radius: 8px; padding: 0.85rem; background: var(--color-bg); }
    .mf > * { min-width: 0; }
    .wide { grid-column: 1 / -1; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .form-error { color: var(--color-error-text); margin: 0; }
    .hint { color: var(--color-text-secondary); font-size: 0.85rem; margin: 0; }
    .preview { display: grid; gap: 0.4rem; border: 1px solid var(--color-info-border, var(--color-border)); background: var(--color-info-bg); color: var(--color-info-text); border-radius: 8px; padding: 0.75rem; }
    .preview p, .preview ul { margin: 0; }
    .notice { border: 1px solid var(--color-warning-border); background: var(--color-warning-bg); color: var(--color-warning-text); border-radius: 8px; padding: 0.6rem 0.75rem; margin: 0; }
  `,
  template: `
    <form class="mf" [attr.aria-labelledby]="'mf-title-' + uid" [attr.aria-busy]="busy()" novalidate (submit)="$event.preventDefault(); runPreview()" (keydown.escape)="onEscape()">
      <h3 class="wide" [attr.id]="'mf-title-' + uid" style="margin: 0">{{ title() }}</h3>
      @if (mode() === 'replace') {
        <p class="hint wide">El movimiento original queda como «reemplazado» (no se borra) y el nuevo lo sustituye en los saldos.</p>
      }
      <ef-movement-fields class="wide" [group]="group" [type]="movementType()" [paymentMethods]="paymentMethods()" [participants]="participants()" [prefix]="'mf' + uid" />
      @if (mode() === 'replace') {
        <label class="field wide">
          <span>Motivo del reemplazo (obligatorio, 5 a 500 caracteres)</span>
          <input type="text" maxlength="500" [formControl]="reason" [attr.id]="'mf-reason-' + uid">
        </label>
      }
      @if (showErrors() && validationErrors().length) {
        <ul class="form-error wide" role="alert">
          @for (message of validationErrors(); track message) {
            <li>{{ message }}</li>
          }
        </ul>
      }
      @if (formError(); as message) {
        <p class="form-error wide" role="alert">{{ message }}</p>
      }
      @if (staleNotice()) {
        <p class="notice wide" role="status">{{ staleNotice() }}</p>
      }
      @if (preview(); as result) {
        <section class="preview wide" role="region" aria-live="polite" [attr.aria-label]="'Vista previa'">
          <strong>Vista previa</strong>
          <p>Capital pendiente resultante: <strong class="preview-outstanding">{{ copText(result.resultingOutstandingPrincipal) }}</strong></p>
          <p>Estado resultante: {{ stateLabel(result.resultingState) }}</p>
          @if (result.warnings.length) {
            <ul class="preview-warnings">
              @for (warning of result.warnings; track warning) {
                <li>{{ warningMessage(warning) }}</li>
              }
            </ul>
          }
          @if (cashNotice()) {
            <p class="notice preview-cash-notice" role="note">{{ cashNoticeText }}</p>
          }
        </section>
      }
      <div class="actions wide">
        <button class="button btn-info mf-preview" type="submit" [disabled]="busy()" [attr.aria-busy]="previewing() ? 'true' : null">{{ previewing() ? 'Calculando…' : 'Calcular vista previa' }}</button>
        <button class="button btn-success mf-confirm" type="button" [disabled]="!preview() || busy()" (click)="confirm()" [attr.aria-busy]="submitting() ? 'true' : null">{{ submitting() ? 'Guardando…' : confirmLabel() }}</button>
        <button class="button secondary mf-cancel" type="button" [disabled]="submitting()" (click)="cancelled.emit()">Cancelar</button>
      </div>
    </form>
  `
})
export class MovementFormComponent implements OnInit {
  private static nextUid = 0;
  protected readonly uid = ++MovementFormComponent.nextUid;
  private readonly store = inject(ReceivablesStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly accountId = input.required<number>();
  readonly receivable = input.required<ReceivableView>();
  readonly mode = input<'register' | 'replace'>('register');
  readonly type = input<RecMovementType>('COLLECTION');
  readonly replacing = input<RecMovementView | null>(null);
  readonly paymentMethods = input<Option[]>([]);
  readonly participants = input<Option[]>([]);
  readonly done = output<MovementResult>();
  readonly cancelled = output<void>();

  protected group: MovementGroup = buildMovementGroup('COLLECTION');
  readonly reason = new FormControl<string>('', { nonNullable: true });
  readonly preview = signal<PreviewResult | null>(null);
  readonly previewing = signal(false);
  readonly submitting = signal(false);
  readonly formError = signal<string | null>(null);
  readonly staleNotice = signal<string | null>(null);
  readonly showErrors = signal(false);
  readonly validationErrors = signal<string[]>([]);
  readonly busy = computed(() => this.previewing() || this.submitting());
  protected readonly cashNotice = signal(false);
  protected readonly cashNoticeText = CASH_GENERAL_FLOW_NOTICE;
  protected readonly copText = copText;
  protected readonly stateLabel = stateLabel;
  protected readonly warningMessage = warningMessage;
  private readonly key = new IdempotencyKeyHolder();
  private lastBody: MovementBody | null = null;
  private readonly destroyRef = inject(DestroyRef);

  readonly movementType = computed<RecMovementType>(() => (this.mode() === 'replace' ? this.replacing()?.type ?? 'COLLECTION' : this.type()));
  protected readonly title = computed(() =>
    this.mode() === 'replace' ? 'Reemplazar movimiento' : this.type() === 'COLLECTION' ? 'Registrar cobro' : 'Registrar desembolso'
  );
  protected readonly confirmLabel = computed(() => (this.mode() === 'replace' ? 'Confirmar reemplazo' : 'Confirmar y registrar'));

  get currentIdempotencyKey(): string {
    return this.key.current;
  }

  ngOnInit(): void {
    this.group = buildMovementGroup(this.movementType());
    const replacing = this.replacing();
    if (this.mode() === 'replace' && replacing) {
      patchMovementGroup(this.group, replacing);
    }
    const onEdit = () => {
      // Editar el formulario es un envío distinto: se invalida la vista previa y se usa una clave nueva.
      this.preview.set(null);
      this.staleNotice.set(null);
      if (!this.submitting()) {
        this.key.renew();
      }
      if (this.showErrors()) {
        this.validationErrors.set(this.collectErrors());
      }
    };
    this.group.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(onEdit);
    this.reason.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(onEdit);
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('input')?.focus());
  }

  private collectErrors(): string[] {
    const errors = movementFormErrors(this.group, this.movementType());
    if (this.mode() === 'replace') {
      const length = this.reason.value.trim().length;
      if (length < 5 || length > 500) {
        errors.push('Escribe el motivo del reemplazo (entre 5 y 500 caracteres).');
      }
    }
    return errors;
  }

  onEscape(): void {
    if (!this.submitting()) {
      this.cancelled.emit();
    }
  }

  runPreview(): void {
    if (this.busy()) {
      return;
    }
    this.formError.set(null);
    this.showErrors.set(true);
    const errors = this.collectErrors();
    this.validationErrors.set(errors);
    if (errors.length) {
      return;
    }
    const body = buildMovementBody(this.group, this.movementType());
    this.lastBody = body;
    this.previewing.set(true);
    const request =
      this.mode() === 'replace'
        ? this.store.previewReplacement(this.accountId(), this.receivable().id, this.replacing()!.id, body, this.reason.value.trim())
        : this.store.previewMovement(this.accountId(), this.receivable().id, body);
    request.pipe(take(1)).subscribe({
      next: (result) => {
        this.previewing.set(false);
        this.preview.set(result);
        this.cashNotice.set(body.cashEffect !== undefined && body.cashEffect !== null && body.cashEffect !== 'NONE');
      },
      error: (error: unknown) => {
        this.previewing.set(false);
        this.preview.set(null);
        this.formError.set(receivableErrorMessage(error, 'No se pudo calcular la vista previa.'));
      }
    });
  }

  confirm(): void {
    const preview = this.preview();
    if (!preview || this.busy() || !this.lastBody) {
      return;
    }
    this.formError.set(null);
    this.submitting.set(true);
    const id = this.receivable().id;
    const request =
      this.mode() === 'replace'
        ? this.store.replaceMovement(this.accountId(), id, this.replacing()!.id, {
            idempotencyKey: this.key.current,
            movement: this.lastBody,
            reason: this.reason.value.trim(),
            previewHash: preview.previewHash
          })
        : this.store.registerMovement(this.accountId(), id, { idempotencyKey: this.key.current, movement: this.lastBody, previewHash: preview.previewHash });
    request.pipe(take(1)).subscribe({
      next: (result) => {
        this.submitting.set(false);
        this.key.renew();
        this.done.emit(result);
      },
      error: (error: unknown) => {
        // La clave NO se regenera: reintentar el mismo envío no debe duplicar el movimiento.
        this.submitting.set(false);
        if (isPreviewStale(error)) {
          this.preview.set(null);
          this.staleNotice.set(receivableErrorMessage(error));
          this.runPreview();
          return;
        }
        this.formError.set(receivableErrorMessage(error, 'No se pudo registrar el movimiento.'));
      }
    });
  }
}
