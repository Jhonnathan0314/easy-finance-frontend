import { Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { take } from 'rxjs';

import { CardsApiService } from '../../core/cards/cards-api.service';
import { cardErrorMessage, cardWarningText } from '../../core/cards/cards-errors';
import { OpeningCompositionView } from '../../core/cards/cards.models';
import { IdempotencyKeyHolder, amountText, isCopAmountText, openingStatusLabel } from '../../core/cards/cards.utils';
import { BasisBadgeComponent } from './card-shared.component';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';
import { DateEsPipe } from '../../shared/format/format.pipes';

/**
 * EF-11: composición de apertura. Total declarado (lo que muestra el banco) = capital de cuotas (calculado desde Deudas) + saldo revolvente
 * (calculado, no editable). La apertura de Cuentas financieras debe ser el saldo revolvente: si difiere se avisa, nunca se ajusta sola.
 */
@Component({
  selector: 'ef-card-opening',
  standalone: true,
  imports: [DateEsPipe, ReactiveFormsModule, BasisBadgeComponent],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="opening-comp-title" data-testid="card-opening">
      <h2 id="opening-comp-title">Composición de la apertura</h2>
      @if (loadError(); as text) {
        <p class="error" role="alert" data-testid="opening-comp-error">{{ text }}</p>
      } @else if (loaded()) {
        @if (view()?.id; as id) {
          <dl class="summary" data-testid="opening-comp-figures">
            <div class="figure"><dt>Total declarado al {{ view()?.asOfDate | dateEs }} <ef-basis [basis]="view()?.declaredBasis ?? 'DECLARED'" /></dt><dd data-testid="opening-declared">{{ amount(view()?.declaredTotal) }}</dd></div>
            <div class="figure"><dt>Capital de cuotas <ef-basis [basis]="view()?.installmentCapitalBasis ?? 'CALCULATED'" /></dt><dd data-testid="opening-installments">{{ amount(view()?.installmentCapital) }}</dd>
              @if (view()?.currentInstallmentCapital != null) { <small>Capital pendiente hoy: {{ amount(view()?.currentInstallmentCapital) }}</small> }
            </div>
            <div class="figure"><dt>Saldo revolvente <ef-basis basis="CALCULATED" /></dt><dd data-testid="opening-revolving">{{ amount(view()?.revolvingBalance) }}</dd><small>Total declarado − capital de cuotas (no editable).</small></div>
            <div class="figure"><dt>Apertura en Cuentas financieras</dt><dd data-testid="opening-amount-liquidity">{{ view()?.openingAmount != null ? amount(view()?.openingAmount) : 'Sin apertura' }}</dd></div>
          </dl>
          <p [class]="view()?.status === 'OK' ? 'success' : 'notice'" data-testid="opening-comp-status">
            {{ statusText(view()?.status) }}@if (view()?.difference) { · diferencia {{ amount(view()?.difference) }} }
          </p>
        } @else {
          <p class="notice" data-testid="opening-comp-missing">{{ missingText }}</p>
        }
        @for (w of view()?.warnings ?? []; track w.code) {
          <p class="notice" [attr.data-testid]="'opening-warning-' + w.code">{{ warning(w) }}</p>
        }
      } @else {
        <p class="meta" role="status">Cargando composición…</p>
      }

      @if (canWrite()) {
        <form [formGroup]="form" (ngSubmit)="submit()" class="ef-form" data-testid="opening-comp-form" aria-label="Declarar composición de apertura">
          <label class="field"><span>Total declarado por el banco (COP)</span><input type="number" step="0.01" min="0" formControlName="declaredTotal" data-testid="opening-comp-total"></label>
          <label class="field wide"><span>Nota (opcional)</span><input type="text" maxlength="500" formControlName="note" data-testid="opening-comp-note"></label>
          <p class="hint wide">El capital de cuotas se calcula con las deudas de cuotas ligadas a la tarjeta; no se digita. La apertura de la tarjeta en Cuentas financieras debe ser el saldo revolvente.</p>
          @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="opening-comp-form-error">{{ text }}</p> }
          @if (message(); as text) { <p class="success wide" role="status" data-testid="opening-comp-success">{{ text }}</p> }
          <div class="ef-form-actions"><button class="button btn-success" type="submit" data-testid="opening-comp-save" [disabled]="form.invalid || saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : 'Declarar composición' }}</button></div>
        </form>
      } @else {
        <p class="hint" data-testid="opening-comp-readonly">Solo el administrador o el titular de la tarjeta pueden declarar la composición.</p>
      }
    </section>
  `
})
export class CardOpeningComponent {
  private readonly api = inject(CardsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();

  readonly accountId = input.required<number>();
  readonly financialAccountId = input.required<number>();
  readonly canWrite = input(false);
  readonly changed = output<void>();

  readonly view = signal<OpeningCompositionView | null>(null);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  protected readonly amount = amountText;
  protected readonly warning = cardWarningText;
  protected readonly statusText = openingStatusLabel;
  protected readonly missingText = 'Aún no hay composición de apertura: el capital de las compras a cuotas podría contarse dos veces. Declara el total que muestra el banco.';

  readonly form = new FormGroup({
    declaredTotal: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    note: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] })
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.saving()) {
        this.key.renew();
      }
    });
    effect(() => {
      const account = this.accountId();
      const card = this.financialAccountId();
      untracked(() => this.load(account, card));
    });
  }

  get idempotencyKey(): string {
    return this.key.current;
  }

  load(accountId: number, faId: number): void {
    this.api.getOpeningComposition(accountId, faId).pipe(take(1)).subscribe({
      next: (view) => {
        this.view.set(view);
        this.loaded.set(true);
        this.loadError.set(null);
      },
      error: (error: unknown) => {
        this.loaded.set(true);
        this.loadError.set(cardErrorMessage(error));
      }
    });
  }

  submit(): void {
    if (this.form.invalid || this.saving()) {
      return;
    }
    const raw = this.form.getRawValue();

    this.error.set(null);
    this.message.set(null);
    if (!isCopAmountText(raw.declaredTotal)) {
      this.error.set('El total admite como máximo 2 decimales.');
      return;
    }
    this.saving.set(true);
    this.api
      .setOpeningComposition(this.accountId(), this.financialAccountId(), { declaredTotal: Number(raw.declaredTotal), note: raw.note.trim() || null, idempotencyKey: this.key.current })
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.saving.set(false);
          this.view.set(result);
          this.message.set(result.replayed ? 'Esta composición ya estaba registrada (reintento seguro): no se duplicó.' : 'Composición registrada.');
          this.key.renew();
          this.changed.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(cardErrorMessage(error));
        }
      });
  }
}
