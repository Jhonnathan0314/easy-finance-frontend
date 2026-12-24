import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { take } from 'rxjs';

import { DebtsStore } from '../../core/debts/debts.store';
import { serverMessageOrGeneric } from '../../core/errors/error-text';
import { AccountStore } from '../../core/state/account.store';
import { MoneyPipe } from '../../shared/format/format.pipes';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { DebtPaymentFormComponent } from '../debts/debt-payment-form.component';
import { canRegisterDebtPayment } from '../debts/debt-payment-form.logic';
import { GENERAL_DEBT_MESSAGES, GENERIC_ERROR_MESSAGE } from '../debts/interest-only/interest-only-errors';

/** Acciones rápidas · Pago de deuda: selector de deudas que admiten pagos + formulario oficial del módulo Deudas. */
@Component({
  selector: 'ef-qa-debt-payment',
  standalone: true,
  imports: [MoneyPipe, ScrollIntoViewDirective, DebtPaymentFormComponent],
  styleUrl: './qa-flow.scss',
  template: `
    <section class="panel qa-flow" efScrollIntoView aria-labelledby="qa-debt-title" data-testid="qa-debt-payment">
      <h2 id="qa-debt-title">Pago de deuda</h2>
      @if (loading()) {
        <p class="meta" role="status" aria-live="polite">Cargando deudas…</p>
      } @else if (loadError(); as text) {
        <p class="error" role="alert" data-testid="qa-debt-error">{{ text }}</p>
        <div class="actions"><button type="button" (click)="load()">Reintentar</button><button type="button" (click)="closed.emit()">Cancelar</button></div>
      } @else if (!eligible().length) {
        <p class="notice" role="status" data-testid="qa-debt-empty">No hay deudas activas con saldo pendiente para registrar pagos.</p>
        <div class="actions"><button type="button" (click)="closed.emit()">Cerrar</button></div>
      } @else {
        <label class="field">
          <span>Deuda</span>
          <select data-testid="qa-debt-select" [value]="selectedId() ?? ''" (change)="select($any($event.target).value)">
            <option value="">Selecciona una deuda</option>
            @for (debt of eligible(); track debt.id) {
              <option [value]="debt.id" [selected]="debt.id === selectedId()">{{ debt.name }} · pendiente {{ debt.remainingAmount | money }}</option>
            }
          </select>
        </label>
        @for (debt of selectedList(); track debt.id) {
          <p class="summary" data-testid="qa-debt-summary"><span>Saldo pendiente: <strong>{{ debt.remainingAmount | money }}</strong></span></p>
          <ef-debt-payment-form [debt]="debt" (saved)="done.emit($event)" (cancelled)="closed.emit()" />
        } @empty {
          <div class="actions"><button type="button" (click)="closed.emit()">Cancelar</button></div>
        }
      }
    </section>
  `
})
export class QaDebtPaymentComponent implements OnInit {
  readonly done = output<string>();
  readonly closed = output<void>();

  private readonly store = inject(DebtsStore);
  private readonly accountStore = inject(AccountStore);

  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly selectedId = signal<number | null>(null);
  /** Misma regla oficial que debts-page (`canRegisterPayment`) más saldo pendiente > 0. */
  readonly eligible = computed(() =>
    this.store.debts().filter((debt) => canRegisterDebtPayment(this.accountStore.selectedAccount()?.status, debt) && debt.remainingAmount > 0)
  );
  readonly selected = computed(() => this.eligible().find((debt) => debt.id === this.selectedId()) ?? null);
  protected readonly selectedList = computed(() => {
    const debt = this.selected();

    return debt ? [debt] : [];
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.store
      .loadDebts(this.accountStore.selectedAccountId() ?? 0, { state: 'ACTIVE', sourceType: null, participantId: null, from: null, to: null, page: 0, size: 100 })
      .pipe(take(1))
      .subscribe({
        next: () => this.loading.set(false),
        error: () => {
          const error = this.store.error();
          this.loading.set(false);
          this.loadError.set(error ? (GENERAL_DEBT_MESSAGES[error.code] ?? serverMessageOrGeneric(error.code, GENERIC_ERROR_MESSAGE)) : GENERIC_ERROR_MESSAGE);
        }
      });
  }

  select(value: string): void {
    this.selectedId.set(value ? Number(value) : null);
  }
}
