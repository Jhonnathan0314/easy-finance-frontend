import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, ElementRef, HostListener, Injector, OnDestroy, OnInit, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { DebtsStore } from '../../../core/debts/debts.store';
import { DebtPaymentReconciliation, DebtPaymentResponseDto, DebtResponseDto } from '../../../shared/models';
import { apiErrorCode, apiErrorMessage, trapTabKey, treatmentShortLabel } from './reconciliation-messages';

/** Shows the current reconciliation of a payment (both records, differences, treatment) and allows unlinking it. */
@Component({
  selector: 'ef-reconciliation-detail-dialog',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, FormsModule],
  styleUrl: './reconciliation-dialog.scss',
  template: `
    <div class="modal-backdrop" (click)="requestClose()">
      <div class="dlg" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="reconciliation-detail-title" (click)="$event.stopPropagation()">
        <header class="dlg-header">
          <h2 id="reconciliation-detail-title">Conciliación vigente</h2>
          <button class="button secondary dlg-close" type="button" aria-label="Cerrar" [disabled]="debtsStore.isSaving()" (click)="requestClose()">✕</button>
        </header>
        <div class="dlg-body">
          <p class="hint"><strong>Conciliar no elimina registros ni modifica el saldo de la deuda.</strong> Desvincular devuelve ambos registros a su comportamiento anterior.</p>

          @if (loading()) {
            <p class="updating"><span class="spinner" aria-hidden="true"></span> Cargando conciliación...</p>
          }

          @if (reconciliation(); as r) {
            <dl class="summary">
              <div><dt>Pago #{{ payment().id }}</dt><dd>{{ r.paymentAmount | currency: 'COP':'symbol-narrow':'1.0-0' }} · {{ r.paymentDate }}</dd></div>
              <div><dt>Gasto #{{ r.expenseId }}</dt><dd>{{ r.expense.amount | currency: 'COP':'symbol-narrow':'1.0-0' }} · {{ r.expense.expenseDate }}</dd></div>
              <div><dt>Descripción del gasto</dt><dd>{{ r.expense.description }}</dd></div>
              <div><dt>Tratamiento de la diferencia</dt><dd>{{ treatmentLabel(r.differenceTreatment) }}</dd></div>
              <div><dt>Diferencia de importe (gasto − pago)</dt><dd>{{ r.differences.amountDifference | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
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
              <div><dt>Conciliado el</dt><dd>{{ r.reconciledAt | date: 'yyyy-MM-dd HH:mm' }}</dd></div>
            </dl>

            @if (canWrite()) {
              <form id="unlink-form" (submit)="$event.preventDefault(); unlink()">
                <label class="field">
                  <span>¿Por qué desvincular? (5 a 500 caracteres)</span>
                  <textarea rows="3" maxlength="500" name="reason" placeholder="Ej.: Vinculé el gasto equivocado." [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
                </label>
                @if (reason().length > 0 && !reasonValid()) {
                  <p class="form-error">El motivo es obligatorio y debe tener entre 5 y 500 caracteres.</p>
                }
              </form>
            }
          }

          @if (errorMessage(); as message) {
            <p class="form-error" role="alert">{{ message }}</p>
          }
        </div>
        <footer class="dlg-footer">
          @if (reconciliation() && canWrite()) {
            <p class="footer-hint" [class.blocked]="!reasonValid()">{{ reasonValid() ? 'Puedes desvincular.' : 'Para desvincular, explica el motivo (mínimo 5 caracteres).' }}</p>
          }
          <button class="button secondary" type="button" [disabled]="debtsStore.isSaving()" (click)="requestClose()">Cerrar</button>
          @if (reconciliation() && canWrite()) {
            <button class="button btn-danger" type="submit" form="unlink-form" [disabled]="!reasonValid() || debtsStore.isSaving()">Desvincular</button>
          }
        </footer>
      </div>
    </div>
  `
})
export class ReconciliationDetailDialogComponent implements OnInit, OnDestroy {
  protected readonly debtsStore = inject(DebtsStore);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Element that opened the dialog: focus goes back to it on close. */
  private readonly opener = document.activeElement as HTMLElement | null;

  constructor() {
    afterNextRender(() => this.panel()?.focus({ preventScroll: true }), { injector: this.injector });
  }

  ngOnDestroy(): void {
    if (this.opener?.isConnected) {
      this.opener.focus?.({ preventScroll: true });
    }
  }

  private panel(): HTMLElement | null {
    return this.host.nativeElement.querySelector('.dlg');
  }

  @HostListener('keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    trapTabKey(event, this.panel());
  }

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
          this.debtsStore.clearError();

          if (apiErrorCode(error) === 'RECONCILIATION_LINK_STALE') {
            this.reason.set('');
            this.ngOnInit();
          }
        }
      });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.requestClose();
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
