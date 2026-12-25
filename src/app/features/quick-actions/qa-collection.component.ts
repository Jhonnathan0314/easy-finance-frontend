import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { map, of, switchMap, take } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { AccountStore } from '../../core/state/account.store';
import { MovementResult, ReceivableView } from '../../shared/models';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { Option } from '../receivables/movement-fields.component';
import { MovementFormComponent } from '../receivables/movement-form.component';
import { loadFormOptions } from '../receivables/receivable-catalogs';
import { receivableErrorMessage, warningMessage } from '../receivables/receivable-errors';
import { QA_SEARCH_THRESHOLD, isInsideForm, loadAllPages, mergeById, searchKey } from './qa-paging';
import { copText } from '../receivables/receivable.utils';

/** Acciones rápidas · Registrar cobro: selector de cuentas por cobrar que admiten cobros + formulario oficial (`ef-movement-form`). */
@Component({
  selector: 'ef-qa-collection',
  standalone: true,
  imports: [ScrollIntoViewDirective, MovementFormComponent],
  styleUrl: './qa-flow.scss',
  template: `
    <section class="panel qa-flow" efScrollIntoView aria-labelledby="qa-collection-title" data-testid="qa-collection" (keydown.escape)="onEscape($event)">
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
        @if (eligible().length > searchThreshold) {
          <label class="field">
            <span>Buscar cuenta por cobrar</span>
            <input type="search" data-testid="qa-collection-search" autocomplete="off" placeholder="Nombre o deudor" [value]="query()" (input)="query.set($any($event.target).value)">
          </label>
        }
        <label class="field">
          <span>Cuenta por cobrar</span>
          <select data-testid="qa-collection-select" [value]="selectedId() ?? ''" (change)="select($any($event.target).value)">
            <option value="">Selecciona una cuenta por cobrar</option>
            @for (item of options(); track item.id) {
              <option [value]="item.id" [selected]="item.id === selectedId()">{{ item.name }} · pendiente {{ money(item.amounts.outstandingPrincipal) }}</option>
            }
          </select>
          @if (query() && options().length === 0) { <small class="hint" role="status" data-testid="qa-collection-no-match">Ninguna cuenta por cobrar coincide con la búsqueda.</small> }
        </label>
        @if (truncated()) { <p class="notice" role="status" data-testid="qa-collection-truncated">Hay más cuentas por cobrar de las que se pueden listar aquí; usa la búsqueda o el módulo Cuentas por cobrar.</p> }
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
  readonly query = signal('');
  readonly truncated = signal(false);
  protected readonly searchThreshold = QA_SEARCH_THRESHOLD;
  private readonly all = signal<ReceivableView[]>([]);
  readonly participants = signal<Option[]>([]);
  readonly paymentMethods = signal<Option[]>([]);
  /** Misma regla que receivable-detail (cuenta ACTIVE y cuenta por cobrar ACTIVE) más capital pendiente > 0. */
  readonly eligible = computed(() =>
    this.accountStore.selectedAccount()?.status === 'ACTIVE'
      ? this.all().filter((item) => item.state === 'ACTIVE' && item.amounts.outstandingPrincipal > 0)
      : []
  );
  /** Opciones visibles: filtradas por la búsqueda (nombre o deudor), conservando siempre la cuenta seleccionada. */
  readonly options = computed(() => {
    const key = searchKey(this.query());
    const selectedId = this.selectedId();

    return key ? this.eligible().filter((item) => item.id === selectedId || searchKey(`${item.name} ${item.counterpartyName}`).includes(key)) : this.eligible();
  });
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
    const traverse = (sort: 'outstanding' | 'name', descending: boolean) =>
      loadAllPages<ReceivableView>((page) =>
        this.store
          .loadReceivables(accountId, { page, size: 100, state: 'ACTIVE', sort, descending })
          .pipe(map(() => ({ page, items: this.store.receivables(), totalPages: this.store.pagination().totalPages, totalElements: this.store.pagination().totalElements })))
      );
    // Si el orden del servidor no es estable (empates) y las páginas se solapan, se repite con otro orden y se unen los resultados por id.
    traverse('outstanding', true)
      .pipe(
        switchMap((first) =>
          first.incomplete
            ? traverse('name', false).pipe(
                map((second) => {
                  const items = mergeById(first.items, second.items);

                  return { items, truncated: first.truncated || second.truncated, incomplete: items.length < this.store.pagination().totalElements };
                })
              )
            : of(first)
        )
      )
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.all.set(result.items);
          this.truncated.set(result.truncated || result.incomplete);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.loadError.set(receivableErrorMessage(error, 'No se pudieron cargar las cuentas por cobrar.'));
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

  onDone(result: MovementResult): void {
    const warnings = (result.warnings ?? []).map((warning) => warningMessage(warning));
    this.done.emit(['Movimiento registrado.', ...warnings].join(' '));
  }
}
