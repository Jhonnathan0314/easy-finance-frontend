import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { FundsApiService } from '../../core/funds/funds-api.service';
import { fundErrorMessage } from '../../core/funds/funds-errors';
import { FundRenewalResult, FundView } from '../../core/funds/funds.models';
import { IdempotencyKeyHolder, buildTargetPayload, copText, targetDateText, targetText } from '../../core/funds/funds.utils';
import { AccountStore } from '../../core/state/account.store';
import { FUNDS_STYLES } from './funds-styles';
import { FundTargetFieldsComponent, newTargetGroup } from './fund-target-fields.component';

/**
 * EF-10: renovar la meta y el vencimiento de un fondo. Conserva movimientos y saldo remanente, guarda el objetivo anterior en el
 * historial y reabre un fondo CERRADO. Idempotente por clave (una por intento).
 */
@Component({
  selector: 'ef-fund-renew-form',
  standalone: true,
  imports: [ReactiveFormsModule, FundTargetFieldsComponent],
  styles: [FUNDS_STYLES],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="form-grid panel" data-testid="renew-form" aria-label="Renovar fondo">
      <h3 class="wide">Renovar «{{ fund().name }}»</h3>
      <p class="info wide" data-testid="renew-note">
        Renovar define un nuevo objetivo y una nueva fecha. <strong>Conserva todos los movimientos y el saldo remanente de {{ money(fund().balance) }}</strong>;
        el objetivo anterior ({{ targetText(fund().target) }}, {{ targetDateText(fund().target) }}) queda en el historial.
        @if (fund().state === 'CLOSED') { El fondo está cerrado: al renovarlo se reabre. }
      </p>
      <ef-fund-target-fields [group]="form.controls.target" [kind]="fund().kind" />
      <label class="field wide"><span>Motivo (opcional)</span><input type="text" maxlength="500" formControlName="reason" data-testid="renew-reason"></label>
      @if (error(); as text) { <p class="form-error wide" role="alert" data-testid="renew-error">{{ text }}</p> }
      <div class="actions wide">
        <button class="button btn-success" type="submit" data-testid="renew-save" [disabled]="saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Renovando…' : 'Renovar fondo' }}</button>
        <button class="button secondary" type="button" data-testid="renew-cancel" (click)="cancelled.emit()">Cancelar</button>
      </div>
    </form>
  `
})
export class FundRenewFormComponent implements OnInit {
  readonly fund = input.required<FundView>();
  readonly renewed = output<FundRenewalResult>();
  readonly cancelled = output<void>();

  private readonly api = inject(FundsApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();
  protected readonly money = copText;
  protected readonly targetText = targetText;
  protected readonly targetDateText = targetDateText;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = new FormGroup({ target: newTargetGroup(), reason: new FormControl('', { nonNullable: true }) });
  protected readonly kind = computed(() => this.fund().kind);

  get idempotencyKey(): string {
    return this.key.current;
  }

  ngOnInit(): void {
    const t = this.fund().target;
    this.form.controls.target.patchValue({
      targetAmount: this.fund().kind === 'RECURRING' ? null : t?.amount ?? null,
      expectedAmount: t?.expectedAmount ?? null,
      recurrenceMonths: t?.recurrenceMonths ?? null
    });
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.saving()) {
        this.key.renew();
      }
    });
  }

  submit(): void {
    if (this.saving()) {
      return;
    }
    this.error.set(null);
    const raw = this.form.getRawValue();
    const built = buildTargetPayload(raw.target, this.fund().kind);

    if (!built.payload) {
      this.error.set(built.errors.join(' '));
      return;
    }
    this.saving.set(true);
    this.api
      .renew(this.accountStore.selectedAccountId() ?? 0, this.fund().id, { ...built.payload, reason: raw.reason.trim() || null, idempotencyKey: this.key.current })
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.saving.set(false);
          this.key.renew();
          this.renewed.emit(result);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(fundErrorMessage(error));
        }
      });
  }
}
