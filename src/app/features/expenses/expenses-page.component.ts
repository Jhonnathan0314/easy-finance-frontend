import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {  take, finalize } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { ExpensesStore } from '../../core/expenses/expenses.store';
import { RECORD_REFERENCED_BY_CARD_MESSAGE } from '../../core/cards/cards-errors';
import { RECORD_REFERENCED_BY_FUND_MESSAGE } from '../../core/funds/funds-errors';
import { AccountStore } from '../../core/state/account.store';
import {
  AccountMemberResponseDto,
  CategoryResponseDto,
  CreateInstallmentExpenseRequest,
  ExpenseFinancialState,
  ExpensePaymentState,
  ExpenseResponseDto,
  ExpenseRecordState,
  ExpenseType,
  PaymentMethodResponseDto,
  installmentCapitalProgress,
  isDebtPaymentExpense
} from '../../shared/models';
import { enumLabel } from '../../shared/ui/enum-labels';
import { MultiSelectDropdownComponent, MultiSelectOption } from '../../shared/ui/multi-select-dropdown.component';

type ExpenseFormMode = 'simple' | 'installment';
type ExpenseDateSort = 'expenseDate,asc' | 'expenseDate,desc';
type ExpenseOriginFilter = '' | 'DEBT_PAYMENT' | 'NOT_DEBT_PAYMENT';
import { reconciliationMessage } from '../debts/reconciliation/reconciliation-messages';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { FundCoverageComponent } from '../funds/fund-coverage.component';
import { DateEsPipe, MoneyPipe } from '../../shared/format/format.pipes';
import { serverMessageOrGeneric } from '../../core/errors/error-text';
import { DialogService } from '../../shared/dialog/dialog.service';
import { COMMON_ERROR_TEXT } from '../../core/errors/common-messages';
import { confirmGuarded } from '../../shared/dialog/guarded-action';

@Component({
  selector: 'ef-expenses-page',
  standalone: true,
  imports: [DateEsPipe, ScrollIntoViewDirective, MoneyPipe, ReactiveFormsModule, RouterLink, MultiSelectDropdownComponent, FundCoverageComponent],
  styleUrl: './expenses-page.component.scss',
  template: `
    <section class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Gastos</h1>
          <p class="page-subtitle">Gastos de la cuenta {{ accountId() }}.</p>
        </div>
        <div class="header-actions">
          @if (canCreate()) {
            <button class="button btn-success" type="button" [disabled]="!hasRequiredCatalogs()" (click)="startCreateSimple()">
              Gasto simple
            </button>
            <button class="button secondary btn-success" type="button" [disabled]="!hasRequiredCatalogs()" (click)="startCreateInstallment()">
              Gasto en cuotas
            </button>
          }
          @if (isAccountAdmin()) {
            <button class="button secondary" type="button" (click)="goToCreditCardClosing()">Cerrar tarjeta de crédito</button>
          }
        </div>
      </div>

      @if (accountStore.selectedAccountArchived()) {
        <div class="panel warning-panel">La cuenta está archivada. Las acciones de escritura están bloqueadas.</div>
      }

      @if (!hasRequiredCatalogs()) {
        <div class="panel warning-panel">
          Necesitas al menos una categoría de gasto activa y un medio de pago activo.
          <a [routerLink]="['/app/accounts', accountId(), 'catalogs']">Ir a catálogos</a>
        </div>
      }

      @if (successMessage(); as message) {
        <div class="panel success-panel">{{ message }}</div>
      }

      @if (blockedActionMessage(); as message) {
        <div class="panel warning-panel">{{ message }}</div>
      }

      @if (expensesStore.error(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ friendlyError(error.code, error.message) }}</span>
        </div>
      }

      <form class="filters" [formGroup]="filterForm" (ngSubmit)="applyFilters()">
        <label class="search-field">
          <span>Buscar descripción</span>
          <input type="search" formControlName="search" placeholder="Buscar gasto por descripción">
        </label>
        <label>
          <span>Desde</span>
          <input type="date" formControlName="from">
        </label>
        <label>
          <span>Hasta</span>
          <input type="date" formControlName="to">
        </label>
        <label>
          <span>Categoría</span>
          <ef-multi-select-dropdown
            [options]="categoryFilterOptions()"
            [selectedIds]="filterForm.controls.categoryIds.value"
            placeholder="Todas"
            (selectedIdsChange)="filterForm.controls.categoryIds.setValue($event)"
          />
        </label>
        <label>
          <span>Medio</span>
          <ef-multi-select-dropdown
            [options]="paymentMethodFilterOptions()"
            [selectedIds]="filterForm.controls.paymentMethodIds.value"
            placeholder="Todos"
            (selectedIdsChange)="filterForm.controls.paymentMethodIds.setValue($event)"
          />
        </label>
        <label>
          <span>Estado de pago registrado</span>
          <select formControlName="paymentState">
            <option value="">Todos</option>
            @for (state of paymentStates; track state) {
              <option [value]="state">{{ enumLabel(state) }}</option>
            }
          </select>
        </label>
        <label>
          <span>Estado de la compra a cuotas</span>
          <ef-multi-select-dropdown
            [options]="financialStateOptions"
            [selectedIds]="filterForm.controls.financialStateIds.value"
            placeholder="Todos"
            (selectedIdsChange)="filterForm.controls.financialStateIds.setValue($event)"
          />
        </label>
        <label>
          <span>Estado del registro</span>
          <select formControlName="recordState">
            <option value="ACTIVE">Activos</option>
            <option value="CANCELLED">Cancelados</option>
            <option value="ALL">Todos</option>
          </select>
        </label>
        <label>
          <span>Tipo de gasto</span>
          <select formControlName="expenseType">
            <option value="">Todos</option>
            @for (type of expenseTypes; track type) {
              <option [value]="type">{{ enumLabel(type) }}</option>
            }
          </select>
        </label>
        <label>
          <span>Origen</span>
          <select formControlName="origin">
            <option value="">Todos</option>
            <option value="DEBT_PAYMENT">Pago de deuda</option>
            <option value="NOT_DEBT_PAYMENT">No pago de deuda</option>
          </select>
        </label>
        <div class="filter-actions">
          <button type="submit">Filtrar</button>
          <button type="button" (click)="clearFilters()">Limpiar filtros</button>
        </div>
      </form>

      @if (showCancelledHint()) {
        <p class="hint filter-note" role="note">Las compras cuyo gasto está cancelado solo aparecen si el estado del registro es Cancelados o Todos.</p>
      }

      <div class="sort-toolbar" aria-label="Orden de gastos por fecha">
        <span>Ordenar por fecha</span>
        <div class="sort-actions">
          @for (option of dateSortOptions; track option.value) {
            <button
              type="button"
              [class.active]="currentDateSort() === option.value"
              [attr.aria-pressed]="currentDateSort() === option.value"
              (click)="changeDateSort(option.value)"
            >
              {{ option.label }}
            </button>
          }
        </div>
      </div>

      @if (showForm()) {
        <form class="panel form-grid expense-form" [efScrollIntoView]="editingExpense()" [formGroup]="activeForm()" (ngSubmit)="saveExpense()">
          <h2>{{ formTitle() }}</h2>
          <label class="field">
            <span>Categoría</span>
            <select formControlName="categoryId">
              <option [ngValue]="0">Selecciona</option>
              @for (category of expenseCategories(); track category.id) {
                <option [ngValue]="category.id">{{ category.path || category.name }}</option>
              }
            </select>
          </label>
          <label class="field">
            <span>Medio de pago</span>
            <select formControlName="paymentMethodId">
              <option [ngValue]="0">Selecciona</option>
              @for (method of paymentMethods(); track method.id) {
                <option [ngValue]="method.id">{{ method.name }}</option>
              }
            </select>
          </label>
          <label class="field wide">
            <span>Descripción</span>
            <input type="text" formControlName="description">
          </label>
          <label class="field">
            <span>Participante</span>
            <select formControlName="participantId">
              <option value="">Yo mismo</option>
              @for (member of assignableParticipants(); track member.participantId) {
                <option [value]="member.participantId">{{ participantLabel(member) }}</option>
              }
            </select>
          </label>

          @if (formMode() === 'simple') {
            <label class="field">
              <span>Monto</span>
              <input type="number" min="0.01" step="0.01" formControlName="amount">
            </label>
            <label class="field">
              <span>Fecha</span>
              <input type="date" formControlName="expenseDate">
            </label>
            <label class="field">
              <span>Estado de pago</span>
              <select formControlName="paymentState">
                @for (state of paymentStates; track state) {
                  <option [value]="state">{{ enumLabel(state) }}</option>
                }
              </select>
            </label>
          } @else {
            <label class="field">
              <span>Valor original / capital</span>
              <input type="number" min="0.01" step="0.01" formControlName="totalAmount">
            </label>
            <label class="field">
              <span>Fecha gasto</span>
              <input type="date" formControlName="expenseDate">
            </label>
            <label class="field">
              <span>Número de cuotas</span>
              <input type="number" min="1" step="1" formControlName="installmentCount">
            </label>
            <label class="field">
              <span>Valor cuota</span>
              <input type="number" min="0.01" step="0.01" formControlName="installmentAmount">
            </label>
            <label class="field">
              <span>Primera cuota</span>
              <input type="date" formControlName="firstInstallmentDate">
            </label>
            <label class="field">
              <span>Nombre deuda</span>
              <input type="text" formControlName="debtName">
            </label>
            <label class="field wide">
              <span>Notas</span>
              <textarea rows="3" formControlName="notes"></textarea>
            </label>
            <div class="installment-summary wide">
              <span>Total financiado/programado</span>
              <strong>{{ installmentFinancedTotal() | money }}</strong>
              <p class="hint">El valor original queda en el gasto; el total financiado/programado queda en la deuda.</p>
              <p class="hint">La deuda asociada quedará asignada a {{ selectedInstallmentParticipantLabel() }}.</p>
              @if (installmentFinancingDifference() > 0) {
                <p class="hint">
                  La diferencia corresponde a intereses o costos financieros:
                  {{ installmentFinancingDifference() | money }}.
                </p>
              }
            </div>
            @if (installmentForm.hasError('installmentFinancedTotalTooLow')) {
              <p class="form-error">El total financiado no puede ser menor al valor original del gasto.</p>
            }
          }

          <div class="form-actions">
            <button class="button btn-success" type="submit" [disabled]="activeForm().invalid || expensesStore.isSaving()">
              Guardar
            </button>
            <button class="btn-danger" type="button" (click)="cancelForm()">Cancelar</button>
          </div>
        </form>
      }

      @if (showDuplicateForm()) {
        <form class="panel form-grid duplicate-expense-form" [efScrollIntoView]="duplicatingExpense()" [formGroup]="duplicateExpenseForm" (ngSubmit)="saveDuplicateExpense()">
          <h2>Duplicar gasto</h2>
          @if (duplicatingExpense(); as expense) {
            <p class="form-note">Origen: {{ expense.description }} - {{ expense.expenseDate | dateEs }}</p>
          }
          @if (duplicateExpenseError(); as error) {
            <p class="form-error">{{ error }}</p>
          }
          <label class="field">
            <span>Fecha nueva</span>
            <input type="date" formControlName="expenseDate">
          </label>
          <label class="field">
            <span>Monto</span>
            <input type="number" min="0.01" step="0.01" formControlName="amount">
          </label>
          <label class="field">
            <span>Estado de pago</span>
            <select formControlName="paymentState">
              <option value="">Usar estado origen</option>
              @for (state of paymentStates; track state) {
                <option [value]="state">{{ enumLabel(state) }}</option>
              }
            </select>
          </label>
          <label class="field wide">
            <span>Descripción</span>
            <input type="text" formControlName="description">
          </label>
          <div class="form-actions">
            <button class="button btn-success" type="submit" [disabled]="duplicateExpenseForm.invalid || expensesStore.isSaving()">
              Duplicar gasto
            </button>
            <button class="btn-danger" type="button" (click)="cancelDuplicateForm()">Cancelar</button>
          </div>
        </form>
      }

      @if (expensesStore.isLoading()) {
        <div class="panel">Cargando gastos...</div>
      } @else if (!expensesStore.expenses().length) {
        <div class="panel empty-state">No hay gastos para los filtros actuales.</div>
      } @else {
        <nav class="pagination pagination-top" aria-label="Paginacion superior de gastos">
          <label class="page-size-field">
            <span>Tamaño página</span>
            <select [value]="expensesStore.pagination().size" [disabled]="expensesStore.isLoading()" (change)="changePageSize($any($event.target).value)">
              @for (size of pageSizeOptions; track size) {
                <option [value]="size" [selected]="expensesStore.pagination().size === size">{{ size }}</option>
              }
            </select>
          </label>
          <div class="pagination-actions">
            <button type="button" [disabled]="!canGoPreviousPage() || expensesStore.isLoading()" (click)="goToPreviousPage()">
              Anterior
            </button>
            <span>Página {{ currentPageNumber() }} de {{ totalPagesNumber() }}</span>
            <span>{{ expensesStore.pagination().totalElements }} registros</span>
            <button type="button" [disabled]="!canGoNextPage() || expensesStore.isLoading()" (click)="goToNextPage()">
              Siguiente
            </button>
            <button type="button" title="Suma de los gastos de esta página, no de todos los resultados filtrados" (click)="openTotalModal()">Ver total de esta página</button>
          </div>
        </nav>
        <div class="expense-list">
          @for (expense of expensesStore.expenses(); track expense.id) {
            <article class="expense-card" [class.cancelled]="expense.status === 'CANCELLED'">
              <div>
                <h3>{{ expense.description }}</h3>
                <p>{{ expense.expenseDate | dateEs }} · {{ categoryName(expense.categoryId) }} · {{ paymentMethodName(expense.paymentMethodId) }}</p>
              </div>
              <strong>{{ expense.amount | money }}</strong>
              @if (expense.status === 'ACTIVE') { <ef-fund-coverage [expenseId]="expense.id" /> }
              <div class="badges">
                @if (showsFinancialState(expense)) {
                  <span [class]="financialBadgeClass(expense.financialState)" title="Estado financiero de la compra a cuotas (calculado a partir de su deuda)">{{ enumLabel(expense.financialState) }}</span>
                } @else {
                  <span>{{ enumLabel(expense.paymentState) }}</span>
                }
                <span>{{ enumLabel(expense.expenseType) }}</span>
                @if (expense.status === 'CANCELLED') {
                  <span class="badge-state-none">{{ enumLabel('CANCELLED') }}</span>
                }
                @if (isDebtPaymentExpense(expense)) {
                  <span class="badge-debt-payment">{{ enumLabel('DEBT_PAYMENT') }}</span>
                }
                @if (expense.reconciledDebtPaymentId) {
                  <span class="badge-reconciled">Conciliado con pago #{{ expense.reconciledDebtPaymentId }}</span>
                }
              </div>
              @if (showsFinancialState(expense)) {
                <div class="installment-state">
                  @if (expense.financialState !== 'NO_ACTIVE_OBLIGATION' && capitalProgress(expense); as progress) {
                    <p>
                      Capital pendiente {{ progress.pending | money }} de {{ progress.original | money }}
                      · {{ progress.percent }}% amortizado
                    </p>
                  }
                  @if (expense.financialState === 'SETTLED') {
                    <p>La deuda de esta compra está liquidada.</p>
                  } @else if (expense.financialState === 'NO_ACTIVE_OBLIGATION') {
                    <p>
                      Deuda cancelada: no hay obligación vigente.
                      @if (expense.installmentDebt; as debt) {
                        Saldo histórico registrado: {{ debt.pendingCapital | money }} (no es un monto por pagar).
                        @if (debt.amortizedCapital > 0) {
                          Capital amortizado antes de cancelar: {{ debt.amortizedCapital | money }}.
                        }
                      }
                    </p>
                  } @else if (expense.financialState === 'REQUIRES_REVIEW') {
                    <p class="review-warning" role="note">Los datos de esta compra y su deuda no coinciden; revísalos antes de confiar en este estado.</p>
                  }
                </div>
              }
              <div class="actions">
                @if (expense.sourceDebtId || expense.installmentDebt?.debtId) {
                  <button type="button" (click)="goToRelatedDebt(expense)">{{ expense.reconciledDebtPaymentId ? 'Editar pago de deuda' : 'Ir a deuda' }}</button>
                }
                @if (canMutateExpense(expense)) {
                  @if (!expense.reconciledDebtPaymentId) {
                    <button class="btn-info" type="button" (click)="startEditSimple(expense)">Editar</button>
                  }
                  <button class="btn-danger" type="button" [disabled]="!!expense.reconciledDebtPaymentId" [attr.title]="expense.reconciledDebtPaymentId ? 'Conciliado con un pago de deuda: desvincule primero' : null" (click)="cancelExpense(expense)">Cancelar</button>
                }
                @if (canDuplicateExpense(expense)) {
                  <button type="button" [disabled]="!!expense.reconciledDebtPaymentId" [attr.title]="expense.reconciledDebtPaymentId ? 'Conciliado con un pago de deuda: desvincule primero' : null" (click)="startDuplicateExpense(expense)">Duplicar</button>
                }

              </div>
            </article>
          }
        </div>
        <nav class="pagination pagination-bottom" aria-label="Paginacion inferior de gastos">
          <div class="pagination-actions">
            <button type="button" [disabled]="!canGoPreviousPage() || expensesStore.isLoading()" (click)="goToPreviousPage()">
              Anterior
            </button>
            <span>Página {{ currentPageNumber() }} de {{ totalPagesNumber() }}</span>
            <span>{{ expensesStore.pagination().totalElements }} registros</span>
            <button type="button" [disabled]="!canGoNextPage() || expensesStore.isLoading()" (click)="goToNextPage()">
              Siguiente
            </button>
          </div>
        </nav>
      }

      @if (showTotalModal()) {
        <div class="modal-backdrop" (click)="closeTotalModal()">
          <div class="modal-panel" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
            <h2>Total de esta página</h2>
            <p class="hint">Suma de los {{ expensesStore.expenses().length }} gastos visibles en esta página (no de todos los resultados filtrados).</p>
            @if (visibleCancelledCount() > 0) {
              <p class="hint">Incluye {{ visibleCancelledCount() }} gasto(s) cancelado(s) de esta página.</p>
            }
            <strong class="modal-total">{{ visiblePageTotal() | money }}</strong>
            <div class="form-actions">
              <button type="button" (click)="closeTotalModal()">Cerrar</button>
            </div>
          </div>
        </div>
      }
    </section>
  `
})
export class ExpensesPageComponent implements OnInit {
  private readonly inFlight = new Set<string>();
  private readonly dialog = inject(DialogService);
  protected readonly expensesStore = inject(ExpensesStore);
  protected readonly accountStore = inject(AccountStore);
  protected readonly enumLabel = enumLabel;
  protected readonly isDebtPaymentExpense = isDebtPaymentExpense;
  private readonly authStore = inject(AuthStore);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly catalogsApi = inject(CatalogsApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);

  readonly expenseCategories = signal<CategoryResponseDto[]>([]);
  readonly paymentMethods = signal<PaymentMethodResponseDto[]>([]);
  readonly accountMembers = signal<AccountMemberResponseDto[]>([]);
  readonly selectedDetail = signal<ExpenseResponseDto | null>(null);
  readonly showForm = signal(false);
  readonly showDuplicateForm = signal(false);
  readonly showTotalModal = signal(false);
  readonly formMode = signal<ExpenseFormMode>('simple');
  readonly editingExpense = signal<ExpenseResponseDto | null>(null);
  readonly duplicatingExpense = signal<ExpenseResponseDto | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly duplicateExpenseError = signal<string | null>(null);
  readonly blockedActionMessage = signal<string | null>(null);
  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly hasRequiredCatalogs = computed(() => this.expenseCategories().length > 0 && this.paymentMethods().length > 0);
  readonly categoryFilterOptions = computed<MultiSelectOption[]>(() =>
    this.expenseCategories().map((category) => ({ id: category.id, label: category.path || category.name }))
  );
  readonly paymentMethodFilterOptions = computed<MultiSelectOption[]>(() =>
    this.paymentMethods().map((method) => ({ id: method.id, label: method.name }))
  );
  readonly canCreate = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  readonly isAccountAdmin = computed(() => this.accountStore.selectedAccount()?.currentUserRole === 'ACCOUNT_ADMIN');
  readonly assignableParticipants = computed(() => {
    const activeMembers = this.accountMembers().filter((member) => member.status === 'ACTIVE');
    const account = this.accountStore.selectedAccount();
    const currentParticipantId = this.authStore.user()?.participantId;

    if (account?.currentUserRole === 'ACCOUNT_ADMIN') {
      return activeMembers;
    }

    return activeMembers.filter((member) => member.participantId === currentParticipantId);
  });
  readonly currentPageNumber = computed(() => (this.expensesStore.pagination().totalPages ? this.expensesStore.pagination().page + 1 : 1));
  readonly totalPagesNumber = computed(() => Math.max(this.expensesStore.pagination().totalPages, 1));
  readonly canGoPreviousPage = computed(() => this.expensesStore.pagination().page > 0);
  readonly canGoNextPage = computed(() => {
    const pagination = this.expensesStore.pagination();

    return pagination.totalPages > 0 && pagination.page + 1 < pagination.totalPages;
  });
  readonly visibleCancelledCount = computed(() => this.expensesStore.expenses().filter((expense) => expense.status === 'CANCELLED').length);
  readonly showCancelledHint = computed(() => {
    const filters = this.expensesStore.filters();

    return !!filters.financialStates?.includes('NO_ACTIVE_OBLIGATION') && filters.recordState === 'ACTIVE';
  });
  readonly visiblePageTotal = computed(() =>
    this.expensesStore.expenses().reduce((sum, expense) => sum + expense.amount, 0)
  );
  readonly formTitle = computed(() => {
    if (this.editingExpense()) {
      return 'Editar gasto simple';
    }

    return this.formMode() === 'simple' ? 'Crear gasto simple' : 'Crear gasto en cuotas';
  });

  readonly paymentStates: ExpensePaymentState[] = ['PENDING', 'PARTIAL', 'IN_POCKET', 'PAID'];
  readonly financialStates: ExpenseFinancialState[] = ['PENDING', 'PARTIALLY_PAID', 'SETTLED', 'NO_ACTIVE_OBLIGATION', 'REQUIRES_REVIEW'];
  /** The shared multi-select works with numeric ids: id = position + 1 in `financialStates`. */
  readonly financialStateOptions: MultiSelectOption[] = this.financialStates.map((state, index) => ({ id: index + 1, label: enumLabel(state) }));
  readonly capitalProgress = installmentCapitalProgress;
  readonly expenseTypes: ExpenseType[] = ['SIMPLE', 'INSTALLMENT'];
  readonly pageSizeOptions = [10, 20, 50, 100];
  readonly dateSortOptions: Array<{ label: string; value: ExpenseDateSort }> = [
    { label: 'Fecha descendente', value: 'expenseDate,desc' },
    { label: 'Fecha ascendente', value: 'expenseDate,asc' }
  ];
  readonly currentDateSort = computed<ExpenseDateSort>(() =>
    this.expensesStore.filters().sort === 'expenseDate,asc' ? 'expenseDate,asc' : 'expenseDate,desc'
  );

  readonly filterForm = this.fb.group({
    search: [''],
    from: [''],
    to: [''],
    categoryIds: [[] as number[]],
    paymentMethodIds: [[] as number[]],
    paymentState: [''],
    financialStateIds: [[] as number[]],
    recordState: ['ACTIVE' as ExpenseRecordState],
    expenseType: [''],
    origin: ['' as ExpenseOriginFilter]
  });

  readonly simpleForm = this.fb.group({
    categoryId: [0, [Validators.required, Validators.min(1)]],
    paymentMethodId: [0, [Validators.required, Validators.min(1)]],
    description: ['', [Validators.required, Validators.maxLength(500)]],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    expenseDate: [today(), [Validators.required]],
    paymentState: ['PAID' as ExpensePaymentState, [Validators.required]],
    participantId: ['']
  });

  readonly duplicateExpenseForm = this.fb.group({
    expenseDate: [today(), [Validators.required]],
    amount: [null as number | null, [Validators.min(0.01)]],
    description: ['', [Validators.maxLength(500)]],
    paymentState: ['' as ExpensePaymentState | '']
  });

  readonly installmentForm = this.fb.group(
    {
      categoryId: [0, [Validators.required, Validators.min(1)]],
      paymentMethodId: [0, [Validators.required, Validators.min(1)]],
      description: ['', [Validators.required, Validators.maxLength(500)]],
      totalAmount: [0, [Validators.required, Validators.min(0.01)]],
      expenseDate: [today(), [Validators.required]],
      installmentCount: [1, [Validators.required, Validators.min(1)]],
      installmentAmount: [0, [Validators.required, Validators.min(0.01)]],
      firstInstallmentDate: [today(), [Validators.required]],
      debtName: [''],
      notes: [''],
      participantId: ['']
    },
    { validators: installmentTotalValidator }
  );

  ngOnInit(): void {
    this.loadCatalogs();
    this.loadMembers();
    const filters = this.expensesStore.loadPersistedFilters(this.accountId());
    this.patchFilterForm(filters);
    this.expensesStore.loadExpenses(this.accountId(), filters).pipe(take(1)).subscribe({ error: () => undefined });
  }

  activeForm() {
    return this.formMode() === 'simple' ? this.simpleForm : this.installmentForm;
  }

  applyFilters(): void {
    const raw = this.filterForm.getRawValue();
    this.expensesStore
      .loadExpenses(this.accountId(), {
        search: raw.search.trim() || null,
        from: raw.from || null,
        to: raw.to || null,
        categoryIds: raw.categoryIds.length ? raw.categoryIds : null,
        paymentMethodIds: raw.paymentMethodIds.length ? raw.paymentMethodIds : null,
        paymentState: raw.paymentState ? (raw.paymentState as ExpensePaymentState) : null,
        financialStates: raw.financialStateIds.length ? raw.financialStateIds.map((id) => this.financialStates[id - 1]).filter(Boolean) : null,
        expenseType: raw.expenseType ? (raw.expenseType as ExpenseType) : null,
        debtPaymentOrigin: originFilterToBoolean(raw.origin),
        recordState: raw.recordState,
        page: 0
      }, { persist: true })
      .pipe(take(1))
      .subscribe({ error: () => undefined });
  }

  clearFilters(): void {
    const filters = this.expensesStore.clearPersistedFilters(this.accountId());
    this.patchFilterForm(filters);
    this.expensesStore.loadExpenses(this.accountId(), filters).pipe(take(1)).subscribe({ error: () => undefined });
  }

  goToPreviousPage(): void {
    if (!this.canGoPreviousPage()) {
      return;
    }

    this.loadPage(this.expensesStore.pagination().page - 1);
  }

  goToNextPage(): void {
    if (!this.canGoNextPage()) {
      return;
    }

    this.loadPage(this.expensesStore.pagination().page + 1);
  }

  changePageSize(value: string): void {
    const size = Number(value);

    if (!this.pageSizeOptions.includes(size) || size === this.expensesStore.pagination().size) {
      return;
    }

    this.expensesStore.loadExpenses(this.accountId(), { size, page: 0 }).pipe(take(1)).subscribe({ error: () => undefined });
  }

  changeDateSort(sort: ExpenseDateSort): void {
    if (this.currentDateSort() === sort) {
      return;
    }

    this.expensesStore.loadExpenses(this.accountId(), { sort, page: 0 }, { persist: true }).pipe(take(1)).subscribe({ error: () => undefined });
  }

  startCreateSimple(): void {
    if (!this.hasRequiredCatalogs() || !this.canCreate()) {
      return;
    }

    this.formMode.set('simple');
    this.cancelDuplicateForm();
    this.editingExpense.set(null);
    this.setReconciledLock(false);
    this.simpleForm.reset({
      categoryId: this.expenseCategories()[0]?.id ?? 0,
      paymentMethodId: this.paymentMethods()[0]?.id ?? 0,
      description: '',
      amount: 0,
      expenseDate: today(),
      paymentState: 'PAID',
      participantId: ''
    });
    this.showForm.set(true);
  }

  startCreateInstallment(): void {
    if (!this.hasRequiredCatalogs() || !this.canCreate()) {
      return;
    }

    this.formMode.set('installment');
    this.cancelDuplicateForm();
    this.editingExpense.set(null);
    this.installmentForm.reset({
      categoryId: this.expenseCategories()[0]?.id ?? 0,
      paymentMethodId: this.paymentMethods()[0]?.id ?? 0,
      description: '',
      totalAmount: 0,
      expenseDate: today(),
      installmentCount: 1,
      installmentAmount: 0,
      firstInstallmentDate: today(),
      debtName: '',
      notes: '',
      participantId: ''
    });
    this.showForm.set(true);
  }

  startEditSimple(expense: ExpenseResponseDto): void {
    if (isDebtPaymentExpense(expense)) {
      this.blockedActionMessage.set('Este gasto fue generado por un pago de deuda y debe gestionarse desde la deuda asociada.');
      return;
    }

    if (!this.canMutateExpense(expense)) {
      return;
    }

    this.blockedActionMessage.set(null);
    this.formMode.set('simple');
    this.cancelDuplicateForm();
    this.editingExpense.set(expense);
    this.simpleForm.reset({
      categoryId: expense.categoryId,
      paymentMethodId: expense.paymentMethodId,
      description: expense.description,
      amount: expense.amount,
      expenseDate: expense.expenseDate,
      paymentState: expense.paymentState,
      participantId: expense.participantId.toString()
    });
    this.setReconciledLock(!!expense.reconciledDebtPaymentId);
    this.showForm.set(true);
  }

  /** EF-03: a reconciled expense only allows editing its description; financial fields are disabled. */
  private setReconciledLock(locked: boolean): void {
    const controls = this.simpleForm.controls;

    for (const control of [controls.categoryId, controls.paymentMethodId, controls.amount, controls.expenseDate, controls.paymentState, controls.participantId]) {
      if (locked) {
        control.disable({ emitEvent: false });
      } else {
        control.enable({ emitEvent: false });
      }
    }
  }

  cancelForm(): void {
    this.setReconciledLock(false);
    this.showForm.set(false);
    this.editingExpense.set(null);
  }

  startDuplicateExpense(expense: ExpenseResponseDto): void {
    if (expense.reconciledDebtPaymentId) {
      this.blockedActionMessage.set('Un gasto conciliado no se puede duplicar. Desvincule la conciliación primero.');
      return;
    }

    if (!this.canDuplicateExpense(expense)) {
      return;
    }

    this.successMessage.set(null);
    this.blockedActionMessage.set(null);
    this.showForm.set(false);
    this.editingExpense.set(null);
    this.duplicatingExpense.set(expense);
    this.duplicateExpenseError.set(null);
    this.duplicateExpenseForm.reset({
      expenseDate: nextMonthDate(expense.expenseDate),
      amount: expense.amount,
      description: expense.description,
      paymentState: expense.paymentState
    });
    this.showDuplicateForm.set(true);
  }

  saveDuplicateExpense(): void {
    const source = this.duplicatingExpense();

    if (!source || this.duplicateExpenseForm.invalid || !this.canDuplicateExpense(source)) {
      this.duplicateExpenseForm.markAllAsTouched();
      return;
    }

    const raw = this.duplicateExpenseForm.getRawValue();

    this.successMessage.set(null);
    this.blockedActionMessage.set(null);
    this.duplicateExpenseError.set(null);

    this.expensesStore
      .duplicateExpense(this.accountId(), source.id, {
        expenseDate: raw.expenseDate,
        amount: optionalNumber(raw.amount),
        description: raw.description.trim() || undefined,
        paymentState: raw.paymentState || undefined
      })
      .pipe(take(1))
      .subscribe({
        next: (expense) => {
          this.selectedDetail.set(expense);
          this.successMessage.set('Gasto duplicado correctamente.');
          this.cancelDuplicateForm();
        },
        error: () => undefined
      });
  }

  openTotalModal(): void {
    this.showTotalModal.set(true);
  }

  closeTotalModal(): void {
    this.showTotalModal.set(false);
  }

  cancelDuplicateForm(): void {
    this.showDuplicateForm.set(false);
    this.duplicatingExpense.set(null);
    this.duplicateExpenseError.set(null);
  }

  saveExpense(): void {
    this.successMessage.set(null);
    this.blockedActionMessage.set(null);

    if (this.formMode() === 'simple') {
      this.saveSimpleExpense();
      return;
    }

    this.saveInstallmentExpense();
  }

  saveSimpleExpense(): void {
    if (this.simpleForm.invalid || !this.canCreate()) {
      this.simpleForm.markAllAsTouched();
      return;
    }

    const raw = this.simpleForm.getRawValue();
    const editing = this.editingExpense();
    const request = {
      categoryId: raw.categoryId,
      paymentMethodId: raw.paymentMethodId,
      description: raw.description,
      amount: raw.amount,
      expenseDate: raw.expenseDate,
      paymentState: raw.paymentState,
      participantId: this.selectedParticipantId(raw.participantId)
    };
    const request$ = editing
      ? this.expensesStore.updateExpense(this.accountId(), editing.id, request)
      : this.expensesStore.createSimpleExpense(this.accountId(), request);

    request$.pipe(take(1)).subscribe({
      next: () => {
        this.successMessage.set(editing ? 'Gasto actualizado.' : 'Gasto creado.');
        this.cancelForm();
      },
      error: () => undefined
    });
  }

  saveInstallmentExpense(): void {
    if (this.installmentForm.invalid || !this.canCreate()) {
      this.installmentForm.markAllAsTouched();
      return;
    }

    const raw = this.installmentForm.getRawValue();
    const request: CreateInstallmentExpenseRequest = {
      categoryId: raw.categoryId,
      paymentMethodId: raw.paymentMethodId,
      description: raw.description,
      totalAmount: raw.totalAmount,
      expenseDate: raw.expenseDate,
      installmentCount: raw.installmentCount,
      installmentAmount: raw.installmentAmount,
      firstInstallmentDate: raw.firstInstallmentDate,
      debtName: raw.debtName || null,
      notes: raw.notes || null,
      participantId: this.selectedParticipantId(raw.participantId)
    };

    this.expensesStore
      .createInstallmentExpense(this.accountId(), request)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.successMessage.set('Gasto en cuotas creado con deuda asociada.');
          this.cancelForm();
        },
        error: () => undefined
      });
  }

  installmentFinancedTotal(): number {
    const raw = this.installmentForm.getRawValue();

    return Number(raw.installmentCount ?? 0) * Number(raw.installmentAmount ?? 0);
  }

  installmentFinancingDifference(): number {
    return Math.max(0, this.installmentFinancedTotal() - Number(this.installmentForm.controls.totalAmount.value ?? 0));
  }

  cancelExpense(expense: ExpenseResponseDto): void {
    if (isDebtPaymentExpense(expense)) {
      this.blockedActionMessage.set('Este gasto fue generado por un pago de deuda y debe gestionarse desde la deuda asociada.');
      return;
    }

    if (expense.reconciledDebtPaymentId) {
      this.blockedActionMessage.set('Este gasto está conciliado con un pago de deuda. Desvincule la conciliación antes de cancelarlo.');
      return;
    }

    if (!this.canMutateExpense(expense)) {
      return;
    }

    const accountId = this.accountId();
    const inFlightKey = `cancelExpense:${expense.id}`;

    void confirmGuarded(this.inFlight, inFlightKey, () => this.dialog.confirm({ title: '¿Cancelar este gasto?', message: expense.description, confirmLabel: 'Cancelar gasto', cancelLabel: 'Volver', destructive: true }), () => this.accountId() === accountId && this.canMutateExpense(expense)).then((proceed) => {
      if (!proceed) {
        return;
      }

      this.blockedActionMessage.set(null);
      this.expensesStore.cancelExpense(accountId, expense.id).pipe(take(1), finalize(() => this.inFlight.delete(inFlightKey))).subscribe({ error: () => undefined });
    });
  }

  goToCreditCardClosing(): void {
    this.router.navigate(['/app/accounts', this.accountId(), 'expenses', 'credit-card-closing']);
  }

  /** Opens the related debt: the debt of a debt-payment expense, or the debt of an installment purchase (EF-04). */
  goToRelatedDebt(expense: ExpenseResponseDto): void {
    const debtId = expense.sourceDebtId ?? expense.installmentDebt?.debtId;

    if (!debtId) {
      return;
    }

    this.router.navigate(['/app/accounts', this.accountId(), 'debts'], {
      queryParams: {
        openDebtId: debtId,
        ...((expense.reconciledDebtPaymentId ?? expense.sourceDebtPaymentId)
          ? { openPaymentId: expense.reconciledDebtPaymentId ?? expense.sourceDebtPaymentId }
          : {})
      }
    });
  }

  /** EF-04: installment purchases show the derived state; an older backend (no field) keeps the historic payment-state badge. */
  showsFinancialState(expense: ExpenseResponseDto): boolean {
    return expense.expenseType === 'INSTALLMENT' && !!expense.financialState;
  }

  financialBadgeClass(state: ExpenseFinancialState | null | undefined): string {
    switch (state) {
      case 'SETTLED':
        return 'badge-state-settled';
      case 'PARTIALLY_PAID':
        return 'badge-debt-payment';
      case 'NO_ACTIVE_OBLIGATION':
        return 'badge-state-none';
      case 'REQUIRES_REVIEW':
        return 'badge-state-review';
      default:
        return '';
    }
  }

  canMutateExpense(expense: ExpenseResponseDto): boolean {
    if (
      this.accountStore.selectedAccountArchived() ||
      expense.expenseType === 'INSTALLMENT' ||
      expense.status !== 'ACTIVE' ||
      isDebtPaymentExpense(expense)
    ) {
      return false;
    }

    return this.hasWriteAccessToExpense(expense);
  }

  canDuplicateExpense(expense: ExpenseResponseDto): boolean {
    if (this.accountStore.selectedAccountArchived() || expense.expenseType === 'INSTALLMENT' || expense.status !== 'ACTIVE') {
      return false;
    }

    return this.hasWriteAccessToExpense(expense);
  }

  private hasWriteAccessToExpense(expense: ExpenseResponseDto): boolean {
    const account = this.accountStore.selectedAccount();
    const participantId = this.authStore.user()?.participantId;

    return account?.currentUserRole === 'ACCOUNT_ADMIN' || expense.participantId === participantId;
  }

  categoryName(categoryId: number): string {
    const category = this.expenseCategories().find((item) => item.id === categoryId);
    return category?.path || category?.name || `Categoría ${categoryId}`;
  }

  paymentMethodName(paymentMethodId: number): string {
    return this.paymentMethods().find((method) => method.id === paymentMethodId)?.name ?? `Medio ${paymentMethodId}`;
  }

  participantLabel(member: AccountMemberResponseDto): string {
    return member.displayName ? `${member.displayName} (${member.email})` : member.email;
  }

  selectedInstallmentParticipantLabel(): string {
    const participantId = this.selectedParticipantId(this.installmentForm.controls.participantId.value);
    const member = this.assignableParticipants().find((item) => item.participantId === participantId);

    return member ? this.participantLabel(member) : 'el usuario logueado';
  }

  friendlyError(code: string, fallback: string): string {
    const reconciliation = reconciliationMessage(code);

    if (reconciliation) {
      return reconciliation;
    }

    const messages: Record<string, string> = {
      EXPENSE_CATEGORY_NOT_FOUND: 'La categoría no existe.',
      EXPENSE_CATEGORY_INACTIVE: COMMON_ERROR_TEXT.EXPENSE_CATEGORY_INACTIVE,
      EXPENSE_CATEGORY_INVALID_TYPE: COMMON_ERROR_TEXT.EXPENSE_CATEGORY_INVALID_TYPE,
      EXPENSE_PAYMENT_METHOD_NOT_FOUND: COMMON_ERROR_TEXT.EXPENSE_PAYMENT_METHOD_NOT_FOUND,
      EXPENSE_PAYMENT_METHOD_INACTIVE: COMMON_ERROR_TEXT.EXPENSE_PAYMENT_METHOD_INACTIVE,
      EXPENSE_AMOUNT_INVALID: COMMON_ERROR_TEXT.EXPENSE_AMOUNT_INVALID,
      EXPENSE_DUPLICATE_NOT_ALLOWED: 'Solo se pueden duplicar gastos simples activos.',
      EXPENSE_NOT_FOUND: 'No se encontró el gasto origen.',
      EXPENSE_UPDATE_NOT_ALLOWED: 'No se puede actualizar este gasto.',
      ACCOUNT_NOT_ACTIVE: COMMON_ERROR_TEXT.ACCOUNT_NOT_ACTIVE_EXPENSES,
      INSTALLMENT_FINANCED_TOTAL_INVALID: COMMON_ERROR_TEXT.INSTALLMENT_FINANCED_TOTAL_INVALID,
      INSTALLMENT_EXPENSE_UPDATE_NOT_ALLOWED: 'Los gastos en cuotas no se actualizan desde esta pantalla.',
      INSTALLMENT_EXPENSE_CANCEL_NOT_ALLOWED: 'Los gastos en cuotas no se cancelan desde esta pantalla.',
      EXPENSE_DEBT_PAYMENT_UPDATE_NOT_ALLOWED: 'Este gasto fue generado por un pago de deuda y debe gestionarse desde la deuda asociada.',
      EXPENSE_DEBT_PAYMENT_CANCEL_NOT_ALLOWED: 'Este gasto fue generado por un pago de deuda y debe gestionarse desde la deuda asociada.',
      RECORD_REFERENCED_BY_FUND: RECORD_REFERENCED_BY_FUND_MESSAGE,
      RECORD_REFERENCED_BY_CARD: RECORD_REFERENCED_BY_CARD_MESSAGE,
      VALIDATION_ERROR: COMMON_ERROR_TEXT.VALIDATION_ERROR_FORM
    };

    return messages[code] ?? serverMessageOrGeneric(code, fallback);
  }

  private loadCatalogs(): void {
    this.catalogsApi
      .listCategories(this.accountId(), { type: 'EXPENSE', status: 'ACTIVE', size: 100, sort: 'name,asc' })
      .pipe(take(1))
      .subscribe({
        next: (page) => this.expenseCategories.set(page.content),
        error: () => this.expenseCategories.set([])
      });

    this.catalogsApi
      .listPaymentMethods(this.accountId(), { status: 'ACTIVE', size: 100, sort: 'name,asc' })
      .pipe(take(1))
      .subscribe({
        next: (page) => this.paymentMethods.set(page.content),
        error: () => this.paymentMethods.set([])
      });
  }

  private loadMembers(): void {
    this.accountsApi
      .listMembers(this.accountId())
      .pipe(take(1))
      .subscribe({
        next: (members) => this.accountMembers.set(members),
        error: () => this.accountMembers.set([])
      });
  }

  private loadPage(page: number): void {
    this.expensesStore.loadExpenses(this.accountId(), { page }).pipe(take(1)).subscribe({ error: () => undefined });
  }

  private selectedParticipantId(value: string): number | null {
    const selectedParticipantId = toNumberOrNull(value);
    const currentParticipantId = this.authStore.user()?.participantId ?? null;

    if (!selectedParticipantId) {
      return currentParticipantId;
    }

    const canAssign = this.assignableParticipants().some((member) => member.participantId === selectedParticipantId);

    return canAssign ? selectedParticipantId : currentParticipantId;
  }

  private patchFilterForm(filters: {
    from: string | null;
    to: string | null;
    search: string | null;
    categoryIds: number[] | null;
    paymentMethodIds: number[] | null;
    paymentState: ExpensePaymentState | null;
    financialStates: ExpenseFinancialState[] | null;
    expenseType: ExpenseType | null;
    recordState: ExpenseRecordState;
    debtPaymentOrigin: boolean | null;
  }): void {
    this.filterForm.patchValue({
      search: filters.search ?? '',
      from: filters.from ?? '',
      to: filters.to ?? '',
      categoryIds: filters.categoryIds ?? [],
      paymentMethodIds: filters.paymentMethodIds ?? [],
      paymentState: filters.paymentState ?? '',
      financialStateIds: (filters.financialStates ?? []).map((state) => this.financialStates.indexOf(state) + 1).filter((id) => id > 0),
      recordState: filters.recordState,
      expenseType: filters.expenseType ?? '',
      origin: booleanToOriginFilter(filters.debtPaymentOrigin)
    });
  }
}

function originFilterToBoolean(value: ExpenseOriginFilter): boolean | null {
  if (value === 'DEBT_PAYMENT') {
    return true;
  }

  if (value === 'NOT_DEBT_PAYMENT') {
    return false;
  }

  return null;
}

function booleanToOriginFilter(value: boolean | null | undefined): ExpenseOriginFilter {
  if (value === true) {
    return 'DEBT_PAYMENT';
  }

  if (value === false) {
    return 'NOT_DEBT_PAYMENT';
  }

  return '';
}

export function installmentTotalValidator(control: { get(path: string): { value: unknown } | null }) {
  const totalAmount = Number(control.get('totalAmount')?.value ?? 0);
  const installmentCount = Number(control.get('installmentCount')?.value ?? 0);
  const installmentAmount = Number(control.get('installmentAmount')?.value ?? 0);
  const originalTotalInCents = Math.round(totalAmount * 100);
  const financedTotalInCents = Math.round(installmentCount * installmentAmount * 100);

  if (totalAmount <= 0 || installmentCount <= 0 || installmentAmount <= 0) {
    return null;
  }

  return financedTotalInCents >= originalTotalInCents
    ? null
    : { installmentFinancedTotalTooLow: true };
}

function today(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = (now.getMonth() + 1).toString().padStart(2, '0');
  const day = now.getDate().toString().padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function nextMonthDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number);

  if (!year || !month || !day) {
    return today();
  }

  const targetYear = month === 12 ? year + 1 : year;
  const targetMonth = month === 12 ? 1 : month + 1;
  const lastDay = new Date(targetYear, targetMonth, 0).getDate();
  const targetDay = Math.min(day, lastDay);

  return `${targetYear}-${targetMonth.toString().padStart(2, '0')}-${targetDay.toString().padStart(2, '0')}`;
}

function toNumberOrNull(value: string): number | null {
  return value ? Number(value) : null;
}

function optionalNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }

  return Number(value);
}
