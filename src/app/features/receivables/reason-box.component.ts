import { Component, DestroyRef, ElementRef, OnInit, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { IdempotencyKeyHolder } from './receivable.utils';

let nextId = 0;

/** Diálogo en línea con motivo obligatorio (5 a 500 caracteres). Conserva la clave de idempotencia hasta que se edita el motivo. */
@Component({
  selector: 'ef-reason-box',
  standalone: true,
  imports: [ReactiveFormsModule],
  styles: `
    :host { display: block; }
    .box { display: grid; gap: 0.5rem; border: 1px solid var(--color-warning-border); border-radius: 8px; background: var(--color-warning-bg); color: var(--color-warning-text); padding: 0.75rem; }
    .box p { margin: 0; }
    .form-error { color: var(--color-error-text); }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  `,
  template: `
    <div class="box" role="alertdialog" [attr.aria-labelledby]="uid + '-title'" [attr.aria-describedby]="uid + '-desc'" (keydown.escape)="dismiss()">
      <strong [attr.id]="uid + '-title'">{{ heading() }}</strong>
      <p [attr.id]="uid + '-desc'">{{ description() }}</p>
      <label class="field">
        <span>Motivo (obligatorio, 5 a 500 caracteres)</span>
        <input class="reason-input" type="text" maxlength="500" [formControl]="reason" [attr.aria-invalid]="invalid" [attr.aria-describedby]="uid + '-err'">
      </label>
      @if (localError) {
        <p class="form-error" role="alert" [attr.id]="uid + '-err'">{{ localError }}</p>
      }
      @if (error(); as text) {
        <p class="form-error" role="alert">{{ text }}</p>
      }
      <div class="actions">
        <button class="btn-danger reason-confirm" type="button" [disabled]="submitting()" (click)="confirm()" [attr.aria-busy]="submitting() ? 'true' : null">{{ submitting() ? 'Procesando…' : confirmLabel() }}</button>
        <button class="button secondary reason-back" type="button" [disabled]="submitting()" (click)="dismiss()">Volver</button>
      </div>
    </div>
  `
})
export class ReasonBoxComponent implements OnInit {
  readonly heading = input.required<string>();
  readonly description = input('');
  readonly confirmLabel = input('Confirmar');
  readonly submitting = input(false);
  readonly error = input<string | null>(null);
  readonly confirmed = output<{ reason: string; idempotencyKey: string }>();
  readonly dismissed = output<void>();

  protected readonly uid = `rb-${++nextId}`;
  readonly reason = new FormControl<string>('', { nonNullable: true });
  protected localError: string | null = null;
  protected invalid = false;
  private readonly key = new IdempotencyKeyHolder();
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  ngOnInit(): void {
    this.reason.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.localError = null;
      this.invalid = false;
      if (!this.submitting()) {
        this.key.renew();
      }
    });
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('.reason-input')?.focus());
  }

  confirm(): void {
    if (this.submitting()) {
      return;
    }
    const reason = this.reason.value.trim();
    if (reason.length < 5 || reason.length > 500) {
      this.localError = 'Escribe un motivo de entre 5 y 500 caracteres.';
      this.invalid = true;
      return;
    }
    this.confirmed.emit({ reason, idempotencyKey: this.key.current });
  }

  dismiss(): void {
    if (!this.submitting()) {
      this.dismissed.emit();
    }
  }
}
