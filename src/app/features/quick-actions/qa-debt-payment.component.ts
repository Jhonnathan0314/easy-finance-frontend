import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { map, take } from 'rxjs';

import { DebtResponseDto } from '../../shared/models';
import { DebtsStore } from '../../core/debts/debts.store';
import { serverMessageOrGeneric } from '../../core/errors/error-text';
import { AccountStore } from '../../core/state/account.store';
import { MoneyPipe } from '../../shared/format/format.pipes';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { DebtPaymentFormComponent } from '../debts/debt-payment-form.component';
import { canRegisterDebtPayment } from '../debts/debt-payment-form.logic';
import { QA_SEARCH_THRESHOLD, isInsideForm, loadAllPages, searchKey } from './qa-paging';
import { GENERAL_DEBT_MESSAGES, GENERIC_ERROR_MESSAGE } from '../debts/interest-only/interest-only-errors';

/** Acciones rápidas · Pago de deuda: selector de deudas que admiten pagos + formulario oficial del módulo Deudas. */
@Component({
  selector: 'ef-qa-debt-payment',
  standalone: true,
  imports: [MoneyPipe, ScrollIntoViewDirective, DebtPaymentFormComponent],
  styleUrl: './qa-flow.scss',
  template: `
    <section class="panel qa-flow" efScrollIntoView aria-labelledby="qa-debt-title" data-testid="qa-debt-payment" (keydown.escape)="onEscape($event)">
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
        @if (eligible().length > searchThreshold) {
          <label class="field">
            <span>Buscar deuda</span>
            <input type="search" data-testid="qa-debt-search" autocomplete="off" placeholder="Nombre de la deuda" [value]="query()" (input)="query.set($any($event.target).value)">
          </label>
        }
        <label class="field">
          <span>Deuda</span>
          <select data-testid="qa-debt-select" [value]="selectedId() ?? ''" (change)="select($any($event.target).value)">
            <option value="">Selecciona una deuda</option>
            @for (debt of options(); track debt.id) {
              <option [value]="debt.id" [selected]="debt.id === selectedId()">{{ debt.name }} · pendiente {{ debt.remainingAmount | money }}</option>
            }
          </select>
          @if (query() && options().length === 0) { <small class="hint" role="status" data-testid="qa-debt-no-match">Ninguna deuda coincide con la búsqueda.</small> }
        </label>
        @if (truncated()) { <p class="notice" role="status" data-testid="qa-debt-truncated">Hay más deudas de las que se pueden listar aquí; usa la búsqueda o el módulo Deudas.</p> }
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
  readonly query = signal('');
  readonly truncated = signal(false);
  protected readonly searchThreshold = QA_SEARCH_THRESHOLD;
  private readonly all = signal<DebtResponseDto[]>([]);
  /** Misma regla oficial que debts-page (`canRegisterPayment`) más saldo pendiente > 0. */
  readonly eligible = computed(() =>
    this.all().filter((debt) => canRegisterDebtPayment(this.accountStore.selectedAccount()?.status, debt) && debt.remainingAmount > 0)
  );
  /** Opciones visibles: filtradas por la búsqueda, conservando siempre la deuda seleccionada. */
  readonly options = computed(() => {
    const key = searchKey(this.query());
    const selectedId = this.selectedId();

    return key ? this.eligible().filter((debt) => debt.id === selectedId || searchKey(debt.name).includes(key)) : this.eligible();
  });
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
    const accountId = this.accountStore.selectedAccountId() ?? 0;
    loadAllPages<DebtResponseDto>((page) =>
      this.store
        .loadDebts(accountId, { state: 'ACTIVE', sourceType: null, participantId: null, from: null, to: null, page, size: 100, sort: 'id,asc' })
        .pipe(map((items) => ({ page, items, totalPages: this.store.pagination().totalPages, totalElements: this.store.pagination().totalElements })))
    )
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.all.set(result.items);
          this.truncated.set(result.truncated || result.incomplete);
          this.loading.set(false);
        },
        error: () => {
          const error = this.store.error();
          this.loading.set(false);
          this.loadError.set(error ? (GENERAL_DEBT_MESSAGES[error.code] ?? serverMessageOrGeneric(error.code, GENERIC_ERROR_MESSAGE)) : GENERIC_ERROR_MESSAGE);
        }
      });
  }

  onEscape(event: Event): void {
    if (isInsideForm(event)) return;
    if (this.query() && (event.target as HTMLElement).tagName === 'INPUT') {
      this.query.set('');
      return;
    }
    this.closed.emit();
  }

  select(value: string): void {
    this.selectedId.set(value ? Number(value) : null);
  }
}
