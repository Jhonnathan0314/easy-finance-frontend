import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { ReceivableView, TermsScope, TermsView } from '../../shared/models';
import { formatPercent } from '../debts/interest-only/interest-only.utils';
import { receivableErrorMessage } from './receivable-errors';
import { IdempotencyKeyHolder, copText, newIdempotencyKey, partialDateText } from './receivable.utils';
import { TermsFieldsComponent, TermsGroup, buildTermsBody, buildTermsGroup, patchTermsGroup, termsErrors } from './terms-fields.component';
import { POLICY_LABELS } from '../../shared/labels/domains/receivables.labels';

/** Texto de las condiciones pactadas. Informativo: sin «cuotas pendientes», sin calendario ni intereses calculados. */
export function termsSummaryText(terms: TermsView): string {
  const parts: string[] = [];
  if (terms.scheduleKind === 'FIXED_INSTALLMENTS') {
    parts.push(`Pactado: ${terms.agreedInstallmentCount ?? '?'} cuotas de ${copText(terms.installmentAmount)}${terms.periodicity === 'MONTHLY' ? ' (mensual)' : ''}`);
  } else if (terms.scheduleKind === 'FIXED_AMOUNT') {
    parts.push(`Pactado: ${copText(terms.installmentAmount)}${terms.periodicity === 'MONTHLY' ? ' mensuales' : ' periódicos'}`);
  } else {
    parts.push('Plan de pagos sin especificar');
  }
  parts.push(
    terms.interestPolicy === 'STATED_RATE' ? `Tasa pactada ${formatPercent(terms.statedPeriodicRate)} mensual (informativa)` : POLICY_LABELS[terms.interestPolicy] ?? ''
  );
  return parts.join(' · ');
}

@Component({
  selector: 'ef-receivable-terms',
  standalone: true,
  imports: [ReactiveFormsModule, TermsFieldsComponent],
  styles: `
    :host { display: block; }
    .tm { display: grid; gap: 0.75rem; }
    .tm h3, .tm p { margin: 0; }
    .meta { color: var(--color-text-secondary); font-size: 0.85rem; }
    .tm-list { display: grid; gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
    .tm-item { display: grid; gap: 0.25rem; border: 1px solid var(--color-border); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--color-bg-panel); }
    .tm-item.voided { opacity: 0.7; }
    .tm-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.85rem; border: 1px solid var(--color-border); border-radius: 8px; padding: 0.85rem; background: var(--color-bg); }
    .tm-form .wide { grid-column: 1 / -1; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .form-error { color: var(--color-error-text); margin: 0; }
    .badge { display: inline-block; border-radius: 999px; background: var(--color-info-bg); color: var(--color-info-text); padding: 0.1rem 0.55rem; font-size: 0.8rem; font-weight: 700; }
    .badge.voided { background: var(--color-border); color: var(--color-text-secondary); }
    .confirm-box { display: grid; gap: 0.5rem; border: 1px solid var(--color-warning-border); border-radius: 8px; background: var(--color-warning-bg); color: var(--color-warning-text); padding: 0.75rem; }
  `,
  template: `
    <section class="tm" aria-labelledby="tm-title">
      <h3 id="tm-title">Condiciones</h3>
      <p class="meta">Las condiciones son informativas: no generan calendario de cuotas ni calculan intereses.</p>

      @if (successMessage(); as text) {
        <p class="meta" role="status" aria-live="polite">{{ text }}</p>
      }
      @if (loading()) {
        <p class="meta" role="status" aria-live="polite">Cargando condiciones…</p>
      } @else if (loadError(); as text) {
        <p class="form-error" role="alert">{{ text }}</p>
      }

      <div class="tm-summary">
        <p><strong>Original:</strong> {{ receivable().originalTerms ? termsSummaryText(receivable().originalTerms!) : 'Sin condiciones originales registradas' }}</p>
        <p><strong>Vigentes:</strong> {{ receivable().currentTerms ? termsSummaryText(receivable().currentTerms!) : 'Sin condiciones vigentes registradas' }}</p>
      </div>

      @if (store.terms().length) {
        <h4 style="margin: 0">Historial de versiones</h4>
        <ul class="tm-list">
          @for (item of store.terms(); track item.id) {
            <li class="tm-item" [class.voided]="item.status === 'VOIDED'">
              <span><strong>Versión {{ item.versionNumber }}</strong> · {{ item.scope === 'ORIGINAL' ? 'Original' : 'Enmienda' }}
                <span class="badge" [class.voided]="item.status === 'VOIDED'">{{ item.status === 'VOIDED' ? 'Anulada' : 'Registrada' }}</span></span>
              <span>{{ termsSummaryText(item) }}</span>
              <span class="meta">Vigente desde: {{ dateText(item) }} · Razón: {{ item.reason }}</span>
              @if (item.replacesVersionId) {
                <span class="meta">Corrige la versión {{ item.replacesVersionId }}.</span>
              }
              @if (item.status === 'VOIDED') {
                <span class="meta">Anulada: {{ item.voidReason }}</span>
              }
              @if (canWrite() && item.status === 'ACTIVE') {
                <div class="actions">
                  <button class="button secondary tm-correct" type="button" [attr.aria-label]="'Corregir versión ' + item.versionNumber" [disabled]="busy()" (click)="openForm(item.scope, item)">Corregir</button>
                  <button class="btn-danger tm-void" type="button" [attr.aria-label]="'Anular versión ' + item.versionNumber" [disabled]="busy()" (click)="askVoid(item)">Anular</button>
                </div>
              }
              @if (voiding()?.id === item.id) {
                <div class="confirm-box" role="alertdialog" [attr.aria-labelledby]="'tm-void-title-' + item.id" (keydown.escape)="voiding.set(null)">
                  <strong [attr.id]="'tm-void-title-' + item.id">Anular versión {{ item.versionNumber }}</strong>
                  <label class="field">
                    <span>Motivo (obligatorio)</span>
                    <input class="tm-void-reason" type="text" maxlength="500" [formControl]="voidReason">
                  </label>
                  @if (voidError(); as text) {
                    <p class="form-error" role="alert">{{ text }}</p>
                  }
                  <div class="actions">
                    <button class="btn-danger tm-void-confirm" type="button" [disabled]="busy()" (click)="confirmVoid()" [attr.aria-busy]="submitting() ? 'true' : null">{{ submitting() ? 'Anulando…' : 'Confirmar anulación' }}</button>
                    <button class="button secondary" type="button" [disabled]="busy()" (click)="voiding.set(null)">Volver</button>
                  </div>
                </div>
              }
            </li>
          }
        </ul>
      } @else if (!loading() && !loadError()) {
        <p class="meta tm-empty">Aún no hay versiones de condiciones.</p>
      }

      @if (canWrite() && !formScope()) {
        <div class="actions">
          @if (!receivable().originalTerms) {
            <button id="tm-new-original" class="button btn-info" type="button" (click)="openForm('ORIGINAL', null)">Registrar condiciones originales</button>
          }
          <button id="tm-new-amendment" class="button btn-info" type="button" (click)="openForm('AMENDMENT', null)">Registrar enmienda</button>
        </div>
      }

      @if (formScope(); as scope) {
        <form class="tm-form" aria-labelledby="tm-form-title" [attr.aria-busy]="submitting()" novalidate (submit)="$event.preventDefault(); save()" (keydown.escape)="closeForm()">
          <strong id="tm-form-title" class="wide">{{ correcting() ? 'Corregir versión ' + correcting()!.versionNumber : scope === 'ORIGINAL' ? 'Condiciones originales' : 'Nueva enmienda' }}</strong>
          <ef-terms-fields class="wide" [group]="group" prefix="tmf" />
          @if (showErrors() && errors().length) {
            <ul class="form-error wide" role="alert">
              @for (message of errors(); track message) {
                <li>{{ message }}</li>
              }
            </ul>
          }
          @if (formError(); as text) {
            <p class="form-error wide" role="alert">{{ text }}</p>
          }
          <div class="actions wide">
            <button class="button btn-success tm-save" type="submit" [disabled]="submitting()" [attr.aria-busy]="submitting() ? 'true' : null">{{ submitting() ? 'Guardando…' : 'Guardar condiciones' }}</button>
            <button class="button secondary tm-cancel" type="button" [disabled]="submitting()" (click)="closeForm()">Cancelar</button>
          </div>
        </form>
      }
    </section>
  `
})
export class ReceivableTermsComponent implements OnInit {
  protected readonly store = inject(ReceivablesStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly accountId = input.required<number>();
  readonly receivable = input.required<ReceivableView>();
  readonly canWrite = input(true);
  readonly changed = output<void>();

  protected readonly termsSummaryText = termsSummaryText;
  readonly group: TermsGroup = buildTermsGroup();
  readonly formScope = signal<TermsScope | null>(null);
  readonly correcting = signal<TermsView | null>(null);
  readonly voiding = signal<TermsView | null>(null);
  readonly voidReason = new FormControl<string>('', { nonNullable: true });
  readonly voidError = signal<string | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly formError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly busy = () => this.submitting();
  readonly showErrors = signal(false);
  readonly errors = signal<string[]>([]);
  private readonly key = new IdempotencyKeyHolder();
  private voidKey = newIdempotencyKey();

  ngOnInit(): void {
    this.group.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.submitting()) {
        this.key.renew();
      }
      if (this.showErrors()) {
        this.errors.set(termsErrors(this.group));
      }
    });
    this.voidReason.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.submitting()) {
        this.voidKey = newIdempotencyKey();
      }
    });
    this.reload();
  }

  get currentIdempotencyKey(): string {
    return this.key.current;
  }

  dateText(item: TermsView): string {
    return partialDateText(item.effective);
  }

  reload(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.store
      .loadTerms(this.accountId(), this.receivable().id)
      .pipe(take(1))
      .subscribe({
        next: () => this.loading.set(false),
        error: (error: unknown) => {
          this.loading.set(false);
          this.loadError.set(receivableErrorMessage(error, 'No se pudieron cargar las condiciones.'));
        }
      });
  }

  openForm(scope: TermsScope, correcting: TermsView | null): void {
    this.group.reset({ scheduleKind: 'UNSPECIFIED', interestPolicy: 'UNKNOWN', effectivePrecision: 'UNKNOWN' });
    if (correcting) {
      patchTermsGroup(this.group, correcting);
    }
    this.correcting.set(correcting);
    this.formError.set(null);
    this.showErrors.set(false);
    this.successMessage.set(null);
    this.key.renew();
    this.formScope.set(scope);
    setTimeout(() => document.getElementById('tmf-schedule')?.focus());
  }

  closeForm(): void {
    if (!this.submitting()) {
      this.formScope.set(null);
      this.correcting.set(null);
    }
  }

  save(): void {
    const scope = this.formScope();
    if (!scope || this.submitting()) {
      return;
    }
    this.showErrors.set(true);
    const errors = termsErrors(this.group);
    this.errors.set(errors);
    if (errors.length) {
      return;
    }
    this.formError.set(null);
    this.submitting.set(true);
    this.store
      .registerTerms(this.accountId(), this.receivable().id, this.key.current, buildTermsBody(this.group, scope, this.correcting()?.id ?? null))
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.key.renew();
          this.formScope.set(null);
          this.correcting.set(null);
          this.successMessage.set('Condiciones guardadas.');
          this.reload();
          this.changed.emit();
        },
        error: (error: unknown) => {
          // La clave NO se regenera: reintentar el mismo envío no duplica la versión.
          this.submitting.set(false);
          this.formError.set(receivableErrorMessage(error, 'No se pudieron guardar las condiciones.'));
        }
      });
  }

  askVoid(item: TermsView): void {
    this.voidReason.reset('');
    this.voidKey = newIdempotencyKey();
    this.voidError.set(null);
    this.voiding.set(item);
    setTimeout(() => document.querySelector<HTMLElement>('.tm-void-reason')?.focus());
  }

  confirmVoid(): void {
    const item = this.voiding();
    if (!item || this.submitting()) {
      return;
    }
    if (!this.voidReason.value.trim()) {
      this.voidError.set('Escribe el motivo de la anulación.');
      return;
    }
    this.voidError.set(null);
    this.submitting.set(true);
    this.store
      .voidTerms(this.accountId(), this.receivable().id, item.id, this.voidKey, this.voidReason.value.trim())
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.voiding.set(null);
          this.voidKey = newIdempotencyKey();
          this.successMessage.set('Versión anulada.');
          this.reload();
          this.changed.emit();
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          this.voidError.set(receivableErrorMessage(error, 'No se pudo anular la versión.'));
        }
      });
  }
}
