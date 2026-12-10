import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { DebtsStore } from '../../../core/debts/debts.store';
import { DebtPaymentReconciliation, DebtPaymentResponseDto, DebtResponseDto } from '../../../shared/models';
import { apiErrorCode, apiErrorMessage, treatmentShortLabel } from './reconciliation-messages';

/** Shows the current reconciliation of a payment (both records, differences, treatment) and allows unlinking it. */
@Component({
  selector: 'ef-reconciliation-detail-dialog',
  standalone: true,
  imports: [CurrencyPipe, FormsModule],
  styleUrl: './reconciliation-dialog.scss',
  template: `
    <div class="modal-backdrop" (click)="requestClose()">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="reconciliation-detail-title" (click)="$event.stopPropagation()">
        <h2 id="reconciliation-detail-title">Conciliación vigente</h2>
        <p class="hint"><strong>Conciliar no elimina registros ni modifica el saldo de la deuda.</strong> Desvincular devuelve ambos registros a su comportamiento anterior.</p>

        @if (loading()) {
          <p class="muted">Cargando conciliación...</p>
        }

        @if (reconciliation(); as r) {
          <dl class="reclassify-summary">
            <div><dt>Pago #{{ payment().id }}</dt><dd>{{ r.paymentAmount | currency: 'COP':'symbol-narrow':'1.0-0' }} · {{ r.paymentDate }}</dd></div>
            <div><dt>Gasto #{{ r.expenseId }}</dt><dd>{{ r.expense.amount | currency: 'COP':'symbol-narrow':'1.0-0' }} · {{ r.expense.expenseDate }}</dd></div>
            <div><dt>Descripción del gasto</dt><dd>{{ r.expense.description }}</dd></div>
            <div><dt>Tratamiento de la diferencia</dt><dd>{{ treatmentLabel(r.differenceTreatment) }}</dd></div>
            <div><dt>Diferencia de importe (gasto − pago)</dt><dd>{{ r.differences.amountDifference }}</dd></div>
            <div><dt>Diferencia de fecha (días)</dt><dd>{{ r.differences.daysDifference }}</dd></div>
            <div><dt>Salida de caja conciliada</dt><dd>{{ r.amounts.cashOutflowAmount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
            @if (r.amounts.excessCashAmount > 0) {
              <div><dt>Excedente pagado (caja adicional)</dt><dd>{{ r.amounts.excessCashAmount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
            }
            @if (r.amounts.recordDifferenceAmount > 0) {
              <div><dt>Diferencia de registro descartada</dt><dd>{{ r.amounts.recordDifferenceAmount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
            }
            @if (r.amounts.paymentAboveExpenseAmount > 0) {
              <div><dt>Pago mayor que el gasto</dt><dd>{{ r.amounts.paymentAboveExpenseAmount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
            }
            <div><dt>Conciliado el</dt><dd>{{ r.reconciledAt }}</dd></div>
          </dl>

          @if (canWrite()) {
            <form (submit)="$event.preventDefault(); unlink()">
              <label class="field">
                <span>Motivo para desvincular (5 a 500 caracteres)</span>
                <textarea rows="3" maxlength="500" name="reason" [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
              </label>
              @if (reason().length > 0 && !reasonValid()) {
                <p class="form-error">El motivo es obligatorio y debe tener entre 5 y 500 caracteres.</p>
              }
              <div class="form-actions">
                <button class="btn-danger" type="submit" [disabled]="!reasonValid() || debtsStore.isSaving()">Desvincular</button>
              </div>
            </form>
          }
        }

        @if (errorMessage(); as message) {
          <p class="form-error" role="alert">{{ message }}</p>
        }
        <div class="form-actions">
          <button type="button" [disabled]="debtsStore.isSaving()" (click)="requestClose()">Cerrar</button>
        </div>
      </div>
    </div>
  `
})
export class ReconciliationDetailDialogComponent implements OnInit {
  protected readonly debtsStore = inject(DebtsStore);

  readonly accountId = input.required<number>();
  readonly debt = input.required<DebtResponseDto>();
  readonly payment = input.required<DebtPaymentResponseDto>();
  readonly canWrite = input(true);

  readonly closed = output<void>();
  readonly unlinked = output<void>();

  readonly reconciliation = signal<DebtPaymentReconciliation | null>(null);
  readonly loading = signal(false);
  readonly reason = signal('');
  readonly errorMessage = signal<string | null>(null);
  readonly reasonValid = computed(() => {
    const length = this.reason().trim().length;

    return length >= 5 && length <= 500;
  });

  ngOnInit(): void {
    this.loading.set(true);
    this.debtsStore
      .getPaymentReconciliation(this.accountId(), this.debt().id, this.payment().id)
      .pipe(take(1))
      .subscribe({
        next: (reconciliation) => {
          this.reconciliation.set(reconciliation);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'No fue posible consultar la conciliación.'));
        }
      });
  }

  unlink(): void {
    const current = this.reconciliation();

    if (!current || !this.reasonValid() || this.debtsStore.isSaving()) {
      return;
    }

    this.errorMessage.set(null);
    this.debtsStore
      .unlinkPaymentReconciliation(this.accountId(), this.debt().id, this.payment().id, { reason: this.reason().trim(), expenseId: current.expenseId, reconciledAt: current.reconciledAt })
      .pipe(take(1))
      .subscribe({
        next: () => this.unlinked.emit(),
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'No fue posible desvincular la conciliación.'));

          if (apiErrorCode(error) === 'RECONCILIATION_LINK_STALE') {
            this.reason.set('');
            this.ngOnInit();
          }
        }
      });
  }

  requestClose(): void {
    if (!this.debtsStore.isSaving()) {
      this.closed.emit();
    }
  }

  treatmentLabel(value: DebtPaymentReconciliation['differenceTreatment']): string {
    return treatmentShortLabel(value);
  }
}
