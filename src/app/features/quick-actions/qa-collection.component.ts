import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { take } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { AccountStore } from '../../core/state/account.store';
import { MovementResult } from '../../shared/models';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { Option } from '../receivables/movement-fields.component';
import { MovementFormComponent } from '../receivables/movement-form.component';
import { loadFormOptions } from '../receivables/receivable-catalogs';
import { receivableErrorMessage, warningMessage } from '../receivables/receivable-errors';
import { copText } from '../receivables/receivable.utils';

/** Acciones rápidas · Registrar cobro: selector de cuentas por cobrar que admiten cobros + formulario oficial (`ef-movement-form`). */
@Component({
  selector: 'ef-qa-collection',
  standalone: true,
  imports: [ScrollIntoViewDirective, MovementFormComponent],
  styleUrl: './qa-flow.scss',
  template: `
    <section class="panel qa-flow" efScrollIntoView aria-labelledby="qa-collection-title" data-testid="qa-collection">
      <h2 id="qa-collection-title">Registrar cobro</h2>
      @if (loading()) {
        <p class="meta" role="status" aria-live="polite">Cargando cuentas por cobrar…</p>
      } @else if (loadError(); as text) {
        <p class="error" role="alert" data-testid="qa-collection-error">{{ text }}</p>
        <div class="actions"><button type="button" (click)="load()">Reintentar</button><button type="button" (click)="closed.emit()">Cancelar</button></div>
      } @else if (!eligible().length) {
        <p class="notice" role="status" data-testid="qa-collection-empty">No hay cuentas por cobrar activas con saldo pendiente para registrar cobros.</p>
        <div class="actions"><button type="button" (click)="closed.emit()">Cerrar</button></div>
      } @else {
        <label class="field">
          <span>Cuenta por cobrar</span>
          <select data-testid="qa-collection-select" [value]="selectedId() ?? ''" (change)="select($any($event.target).value)">
            <option value="">Selecciona una cuenta por cobrar</option>
            @for (item of eligible(); track item.id) {
              <option [value]="item.id" [selected]="item.id === selectedId()">{{ item.name }} · pendiente {{ money(item.amounts.outstandingPrincipal) }}</option>
            }
          </select>
        </label>
        @for (item of selectedList(); track item.id) {
          <p class="summary" data-testid="qa-collection-summary"><span>Deudor: <strong>{{ item.counterpartyName }}</strong></span><span>Capital pendiente actual: <strong>{{ money(item.amounts.outstandingPrincipal) }}</strong></span></p>
          <ef-movement-form
            [accountId]="accountId()"
            [receivable]="item"
            mode="register"
            type="COLLECTION"
            [paymentMethods]="paymentMethods()"
            [participants]="participants()"
            (done)="onDone($event)"
            (cancelled)="closed.emit()" />
        } @empty {
          <div class="actions"><button type="button" (click)="closed.emit()">Cancelar</button></div>
        }
      }
    </section>
  `
})
export class QaCollectionComponent implements OnInit {
  readonly done = output<string>();
  readonly closed = output<void>();

  private readonly store = inject(ReceivablesStore);
  private readonly accountStore = inject(AccountStore);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly catalogsApi = inject(CatalogsApiService);
  private readonly liquidityStore = inject(LiquidityStore);

  protected readonly money = copText;
  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly selectedId = signal<number | null>(null);
  readonly participants = signal<Option[]>([]);
  readonly paymentMethods = signal<Option[]>([]);
  /** Misma regla que receivable-detail (cuenta ACTIVE y cuenta por cobrar ACTIVE) más capital pendiente > 0. */
  readonly eligible = computed(() =>
    this.accountStore.selectedAccount()?.status === 'ACTIVE'
      ? this.store.receivables().filter((item) => item.state === 'ACTIVE' && item.amounts.outstandingPrincipal > 0)
      : []
  );
  readonly selected = computed(() => this.eligible().find((item) => item.id === this.selectedId()) ?? null);
  protected readonly selectedList = computed(() => {
    const item = this.selected();

    return item ? [item] : [];
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const accountId = this.accountId();
    this.loading.set(true);
    this.loadError.set(null);
    loadFormOptions(this.accountsApi, this.catalogsApi, accountId)
      .pipe(take(1))
      .subscribe((options) => {
        this.participants.set(options.participants);
        this.paymentMethods.set(options.paymentMethods);
        this.liquidityStore.loadMethodAccess(accountId, options.paymentMethods.map((method) => method.id));
      });
    this.store
      .loadReceivables(accountId, { page: 0, size: 100, state: 'ACTIVE' })
      .pipe(take(1))
      .subscribe({
        next: () => this.loading.set(false),
        error: (error: unknown) => {
          this.loading.set(false);
          this.loadError.set(receivableErrorMessage(error, 'No se pudieron cargar las cuentas por cobrar.'));
        }
      });
  }

  select(value: string): void {
    this.selectedId.set(value ? Number(value) : null);
  }

  onDone(result: MovementResult): void {
    const warnings = (result.warnings ?? []).map((warning) => warningMessage(warning));
    this.done.emit(['Movimiento registrado.', ...warnings].join(' '));
  }
}
