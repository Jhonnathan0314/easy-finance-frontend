import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {  take, finalize } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { LIQUIDITY_ERROR_MESSAGES } from '../../core/liquidity/liquidity-errors';
import { IncomeFilters, IncomeStore } from '../../core/income/income.store';
import { AccountStore } from '../../core/state/account.store';
import { AccountMemberResponseDto, CategoryResponseDto, IncomeResponseDto, PeriodSelection, PeriodType } from '../../shared/models';
import { MultiSelectDropdownComponent, MultiSelectOption } from '../../shared/ui/multi-select-dropdown.component';
import { PeriodSelectorComponent } from '../../shared/ui/period-selector/period-selector.component';
import { localIsoDate } from '../../core/periods/period-dates';

const INCOME_DESTINATION_MESSAGES: Record<string, string> = Object.fromEntries(
  Object.entries(LIQUIDITY_ERROR_MESSAGES).filter(([code]) => code.startsWith('INCOME_DESTINATION_'))
);

type IncomeDateSort = 'incomeDate,asc' | 'incomeDate,desc';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { DateEsPipe, MoneyPipe } from '../../shared/format/format.pipes';
import { serverMessageOrGeneric } from '../../core/errors/error-text';
import { DialogService } from '../../shared/dialog/dialog.service';
import { COMMON_ERROR_TEXT } from '../../core/errors/common-messages';
import { confirmGuarded } from '../../shared/dialog/guarded-action';

@Component({
  selector: 'ef-income-page',
  standalone: true,
  imports: [DateEsPipe, ScrollIntoViewDirective, MoneyPipe, ReactiveFormsModule, RouterLink, MultiSelectDropdownComponent, PeriodSelectorComponent],
  styleUrl: './income-page.component.scss',
  template: `
    <section class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Ingresos</h1>
          <p class="page-subtitle">Ingresos de la cuenta {{ accountId() }}.</p>
        </div>
        @if (canCreate()) {
          <button class="button btn-success" type="button" [disabled]="!hasRequiredCatalogs()" (click)="startCreateIncome()">
            Crear ingreso
          </button>
        }
      </div>

      @if (accountStore.selectedAccountArchived()) {
        <div class="panel warning-panel">La cuenta está archivada. Las acciones de escritura están bloqueadas.</div>
      }

      @if (!hasRequiredCatalogs()) {
        <div class="panel warning-panel">
          Necesitas al menos una categoría de ingreso activa.
          <a [routerLink]="['/app/accounts', accountId(), 'catalogs']">Ir a catálogos</a>
        </div>
      }

      @if (successMessage(); as message) {
        <div class="panel success-panel">{{ message }}</div>
      }

      @if (incomeStore.error(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ friendlyError(error.code, error.message) }}</span>
        </div>
      }

      <section class="panel filters-panel" aria-label="Filtros de ingresos">
        <form class="filters income-filters-form" [formGroup]="filterForm" (ngSubmit)="applyFilters()">
          <div class="filter-fields">
            <label class="search-field">
              <span>Buscar descripción</span>
              <input type="search" formControlName="search" placeholder="Buscar ingreso por descripción">
            </label>
            <ef-period-selector
              class="period-filter"
              [nullable]="true"
              nullableMonthLabel="Todos"
              ariaLabel="Período de ingresos"
              [selection]="periodSelection()"
              (selectionChange)="onPeriodSelection($event)"
            />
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
          </div>

          <div class="filter-toolbar">
            <div class="sort-field" aria-label="Orden de ingresos por fecha">
              <span>Orden por fecha</span>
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
            <div class="filter-actions">
              <button type="submit">Filtrar</button>
              <button type="button" (click)="clearFilters()">Limpiar filtros</button>
            </div>
          </div>
        </form>
        @if (filterValidationMessage(); as validationMessage) {
          <p class="filter-validation-message" role="alert">{{ validationMessage }}</p>
        }
      </section>

      @if (showForm()) {
        <form class="panel form-grid income-form" [efScrollIntoView]="editingIncome()" [formGroup]="incomeForm" (ngSubmit)="saveIncome()">
          <h2>{{ editingIncome() ? 'Editar ingreso' : 'Crear ingreso' }}</h2>
          <label class="field">
            <span>Categoría</span>
            <select formControlName="categoryId">
              <option [ngValue]="0">Selecciona</option>
              @for (category of incomeCategories(); track category.id) {
                <option [ngValue]="category.id">{{ category.path || category.name }}</option>
              }
            </select>
          </label>
          <label class="field">
            <span>Monto</span>
            <input type="number" min="0.01" step="0.01" formControlName="amount">
          </label>
          <label class="field">
            <span>Fecha</span>
            <input type="date" formControlName="incomeDate">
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
          @if (lockedDestination(); as locked) {
            <div class="field" data-testid="income-destination-locked">
              <span>Cuenta destino</span>
              <strong>{{ locked.name }}</strong>
              <small class="form-note">Solo lectura: no tienes permiso para elegir esta cuenta. Se conserva sin cambios.</small>
            </div>
          } @else if (destinationOptions().length) {
            <label class="field">
              <span>Cuenta destino (opcional)</span>
              <select formControlName="financialAccountId" data-testid="income-destination">
                <option value="">Sin cuenta asignada</option>
                @for (option of destinationOptions(); track option.id) {
                  <option [value]="option.id">{{ option.name }}</option>
                }
              </select>
              <small class="form-note" data-testid="income-destination-hint">Solo cuentas de efectivo, banco o billetera activas. La fecha debe ser posterior a su saldo de apertura; los ingresos anteriores no se reinterpretan.</small>
            </label>
          }
          <label class="field wide">
            <span>Descripción</span>
            <input type="text" formControlName="description">
          </label>
          <div class="form-actions">
            <button class="button btn-success" type="submit" [disabled]="incomeForm.invalid || incomeStore.isSaving()">Guardar</button>
            <button class="btn-danger" type="button" (click)="cancelForm()">Cancelar</button>
          </div>
        </form>
      }

      @if (showDuplicateForm()) {
        <form class="panel form-grid duplicate-income-form" [efScrollIntoView]="duplicatingIncome()" [formGroup]="duplicateIncomeForm" (ngSubmit)="saveDuplicateIncome()">
          <h2>Duplicar ingreso</h2>
          @if (duplicatingIncome(); as income) {
            <p class="form-note">Origen: {{ income.description }} - {{ income.incomeDate | dateEs }}</p>
          }
          @if (duplicateIncomeError(); as error) {
            <p class="form-error">{{ error }}</p>
          }
          <label class="field">
            <span>Fecha nueva</span>
            <input type="date" formControlName="incomeDate">
          </label>
          <label class="field">
            <span>Monto</span>
            <input type="number" min="0.01" step="0.01" formControlName="amount">
          </label>
          <label class="field wide">
            <span>Descripción</span>
            <input type="text" formControlName="description">
          </label>
          <div class="form-actions">
            <button class="button btn-success" type="submit" [disabled]="duplicateIncomeForm.invalid || incomeStore.isSaving()">
              Duplicar ingreso
            </button>
            <button class="btn-danger" type="button" (click)="cancelDuplicateForm()">Cancelar</button>
          </div>
        </form>
      }

      @if (selectedDetail(); as income) {
        <section class="panel detail-panel">
          <div>
            <h2>{{ income.description }}</h2>
            <p>{{ income.incomeDate | dateEs }} - {{ categoryName(income.categoryId) }} - Participante {{ income.participantId }}</p>
          </div>
          <strong>{{ income.amount | money }}</strong>
          <button type="button" (click)="selectedDetail.set(null)">Cerrar detalle</button>
        </section>
      }

      @if (incomeStore.isLoading()) {
        <div class="panel">Cargando ingresos...</div>
      } @else if (!incomeStore.incomes().length) {
        <div class="panel empty-state">
          <h2>No hay ingresos para los filtros actuales</h2>
          @if (canCreate() && hasRequiredCatalogs()) {
            <button class="button btn-success" type="button" (click)="startCreateIncome()">Crear ingreso</button>
          }
        </div>
      } @else {
        <nav class="pagination pagination-top" aria-label="Paginacion superior de ingresos">
          <label class="page-size-field">
            <span>Tamaño página</span>
            <select [value]="incomeStore.pagination().size" [disabled]="incomeStore.isLoading()" (change)="changePageSize($any($event.target).value)">
              @for (size of pageSizeOptions; track size) {
                <option [value]="size" [selected]="incomeStore.pagination().size === size">{{ size }}</option>
              }
            </select>
          </label>
          <div class="pagination-actions">
            <button type="button" [disabled]="!canGoPreviousPage() || incomeStore.isLoading()" (click)="goToPreviousPage()">
              Anterior
            </button>
            <span>Página {{ currentPageNumber() }} de {{ totalPagesNumber() }}</span>
            <span>{{ incomeStore.pagination().totalElements }} registros</span>
            <button type="button" [disabled]="!canGoNextPage() || incomeStore.isLoading()" (click)="goToNextPage()">
              Siguiente
            </button>
          </div>
        </nav>
        <div class="income-list">
          @for (income of incomeStore.incomes(); track income.id) {
            <article class="income-card">
              <div>
                <h3>{{ income.description }}</h3>
                <p>{{ income.incomeDate | dateEs }} - {{ categoryName(income.categoryId) }} - Participante {{ income.participantId }}</p>
              </div>
              <strong>{{ income.amount | money }}</strong>
              <div class="actions">
                @if (canMutateIncome(income)) {
                  <button class="btn-info" type="button" (click)="startEditIncome(income)">Editar</button>
                  <button type="button" (click)="startDuplicateIncome(income)">Duplicar</button>
                  <button class="btn-danger" type="button" (click)="cancelIncome(income)">Cancelar</button>
                }
              </div>
            </article>
          }
        </div>
        <nav class="pagination pagination-bottom" aria-label="Paginacion inferior de ingresos">
          <div class="pagination-actions">
            <button type="button" [disabled]="!canGoPreviousPage() || incomeStore.isLoading()" (click)="goToPreviousPage()">
              Anterior
            </button>
            <span>Página {{ currentPageNumber() }} de {{ totalPagesNumber() }}</span>
            <span>{{ incomeStore.pagination().totalElements }} registros</span>
            <button type="button" [disabled]="!canGoNextPage() || incomeStore.isLoading()" (click)="goToNextPage()">
              Siguiente
            </button>
          </div>
        </nav>
      }
    </section>
  `
})
export class IncomePageComponent implements OnInit {
  private readonly inFlight = new Set<string>();
  private readonly dialog = inject(DialogService);
  protected readonly incomeStore = inject(IncomeStore);
  protected readonly accountStore = inject(AccountStore);
  private readonly authStore = inject(AuthStore);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly catalogsApi = inject(CatalogsApiService);
  private readonly liquidityStore = inject(LiquidityStore);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly incomeCategories = signal<CategoryResponseDto[]>([]);
  readonly accountMembers = signal<AccountMemberResponseDto[]>([]);
  /** EF-08: cuentas líquidas activas elegibles como destino del ingreso (vacío si el módulo no está configurado). */
  readonly selectedDetail = signal<IncomeResponseDto | null>(null);
  readonly showForm = signal(false);
  readonly showDuplicateForm = signal(false);
  readonly editingIncome = signal<IncomeResponseDto | null>(null);
  readonly duplicatingIncome = signal<IncomeResponseDto | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly duplicateIncomeError = signal<string | null>(null);
  readonly filterValidationMessage = signal<string | null>(null);
  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly canCreate = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  readonly hasRequiredCatalogs = computed(() => this.incomeCategories().length > 0);
  readonly categoryFilterOptions = computed<MultiSelectOption[]>(() =>
    this.incomeCategories().map((category) => ({ id: category.id, label: category.path || category.name }))
  );
  readonly assignableParticipants = computed(() => {
    const activeMembers = this.accountMembers().filter((member) => member.status === 'ACTIVE');
    const account = this.accountStore.selectedAccount();
    const currentParticipantId = this.authStore.user()?.participantId;

    if (account?.currentUserRole === 'ACCOUNT_ADMIN') {
      return activeMembers;
    }

    return activeMembers.filter((member) => member.participantId === currentParticipantId);
  });
  readonly currentPageNumber = computed(() => (this.incomeStore.pagination().totalPages ? this.incomeStore.pagination().page + 1 : 1));
  readonly totalPagesNumber = computed(() => Math.max(this.incomeStore.pagination().totalPages, 1));
  readonly canGoPreviousPage = computed(() => this.incomeStore.pagination().page > 0);
  readonly canGoNextPage = computed(() => {
    const pagination = this.incomeStore.pagination();

    return pagination.totalPages > 0 && pagination.page + 1 < pagination.totalPages;
  });
  readonly dateSortOptions: Array<{ label: string; value: IncomeDateSort }> = [
    { label: 'Fecha descendente', value: 'incomeDate,desc' },
    { label: 'Fecha ascendente', value: 'incomeDate,asc' }
  ];
  readonly pageSizeOptions = [10, 20, 50, 100];
  readonly currentDateSort = computed<IncomeDateSort>(() =>
    this.incomeStore.filters().sort === 'incomeDate,asc' ? 'incomeDate,asc' : 'incomeDate,desc'
  );

  readonly filterForm = this.fb.group({
    search: [''],
    year: [''],
    month: [''],
    from: [''],
    to: [''],
    categoryIds: [[] as number[]]
  });
  /** EF-07: tipo de período fuera del formulario para no alterar su forma; calendario = comportamiento histórico. */
  readonly periodType = signal<PeriodType>('CALENDAR_MONTH');
  readonly cycleStartDay = signal(15);
  private readonly yearMonth = signal<{ year: string; month: string }>({ year: '', month: '' });
  readonly periodSelection = computed<PeriodSelection>(() => ({
    periodType: this.periodType(),
    year: toNumberOrNull(this.yearMonth().year),
    month: toNumberOrNull(this.yearMonth().month),
    cycleStartDay: this.cycleStartDay()
  }));

  readonly incomeForm = this.fb.group({
    categoryId: [0, [Validators.required, Validators.min(1)]],
    description: ['', [Validators.required, Validators.maxLength(500)]],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    incomeDate: [today(), [Validators.required]],
    participantId: [''],
    financialAccountId: ['']
  });
  readonly duplicateIncomeForm = this.fb.group({
    incomeDate: [today(), [Validators.required]],
    amount: [null as number | null, [Validators.min(0.01)]],
    description: ['', [Validators.maxLength(500)]]
  });

  constructor() {
    this.filterForm.controls.year.valueChanges.subscribe(() => this.syncYearMonth());
    this.filterForm.controls.month.valueChanges.subscribe(() => this.syncYearMonth());
  }

  onPeriodSelection(selection: PeriodSelection): void {
    this.periodType.set(selection.periodType);
    this.cycleStartDay.set(selection.cycleStartDay);
    this.filterForm.patchValue({
      year: selection.year ? String(selection.year) : '',
      month: selection.month ? String(selection.month) : ''
    });
    this.syncYearMonth();
  }

  private syncYearMonth(): void {
    const raw = this.filterForm.getRawValue();
    this.yearMonth.set({ year: raw.year, month: raw.month });
  }

  ngOnInit(): void {
    this.loadCategories();
    this.loadMembers();
    this.loadDestinationAccounts();
    this.patchFilterForm(this.incomeStore.loadPersistedFilters(this.accountId()));
    this.incomeStore.loadIncomes(this.accountId()).pipe(take(1)).subscribe({ error: () => undefined });
  }

  applyFilters(): void {
    const raw = this.filterForm.getRawValue();
    const year = toNumberOrNull(raw.year);
    const month = toNumberOrNull(raw.month);

    if (month && !year) {
      this.filterValidationMessage.set('Selecciona un año para poder filtrar por mes.');
      return;
    }

    this.filterValidationMessage.set(null);
    this.incomeStore
      .loadIncomes(this.accountId(), {
        search: raw.search.trim() || null,
        year,
        month,
        ...this.periodFilterFields(),
        from: raw.from || null,
        to: raw.to || null,
        categoryIds: raw.categoryIds.length ? raw.categoryIds : null,
        page: 0
      },
      { persist: true })
      .pipe(take(1))
      .subscribe({ error: () => undefined });
  }

  /** Solo en modo ciclo/retrospectivo y con año+mes; en calendario la petición no cambia. */
  private periodFilterFields(): Partial<IncomeFilters> {
    const type = this.periodType();

    if (type === 'CALENDAR_MONTH') {
      // undefined limpia un tipo anterior del store (el merge de filtros conserva claves previas).
      return { periodType: undefined, cycleStartDay: undefined };
    }

    return {
      periodType: type,
      cycleStartDay: type === 'RETROSPECTIVE_CYCLE' ? this.cycleStartDay() : undefined
    };
  }

  clearFilters(): void {
    this.filterValidationMessage.set(null);
    const filters = this.incomeStore.clearPersistedFilters(this.accountId());

    this.patchFilterForm(filters);
    this.incomeStore.loadIncomes(this.accountId(), visibleFilterRequest(filters)).pipe(take(1)).subscribe({ error: () => undefined });
  }

  goToPreviousPage(): void {
    if (!this.canGoPreviousPage()) {
      return;
    }

    this.loadPage(this.incomeStore.pagination().page - 1);
  }

  goToNextPage(): void {
    if (!this.canGoNextPage()) {
      return;
    }

    this.loadPage(this.incomeStore.pagination().page + 1);
  }

  changePageSize(value: string): void {
    const size = Number(value);

    if (!this.pageSizeOptions.includes(size) || size === this.incomeStore.pagination().size) {
      return;
    }

    this.incomeStore.loadIncomes(this.accountId(), { size, page: 0 }).pipe(take(1)).subscribe({ error: () => undefined });
  }

  changeDateSort(sort: IncomeDateSort): void {
    if (this.currentDateSort() === sort) {
      return;
    }

    this.filterValidationMessage.set(null);
    this.incomeStore.loadIncomes(this.accountId(), { sort, page: 0 }, { persist: true }).pipe(take(1)).subscribe({ error: () => undefined });
  }

  startCreateIncome(): void {
    if (!this.canCreate() || !this.hasRequiredCatalogs()) {
      return;
    }

    this.successMessage.set(null);
    this.cancelDuplicateForm();
    this.editingIncome.set(null);
    this.incomeForm.reset({
      categoryId: this.incomeCategories()[0]?.id ?? 0,
      description: '',
      amount: 0,
      incomeDate: today(),
      participantId: '',
      financialAccountId: ''
    });
    this.showForm.set(true);
  }

  startEditIncome(income: IncomeResponseDto): void {
    if (!this.canMutateIncome(income)) {
      return;
    }

    this.successMessage.set(null);
    this.cancelDuplicateForm();
    this.editingIncome.set(income);
    this.incomeForm.reset({
      categoryId: income.categoryId,
      description: income.description,
      amount: income.amount,
      incomeDate: income.incomeDate,
      participantId: income.participantId.toString(),
      financialAccountId: income.financialAccountId ? String(income.financialAccountId) : ''
    });
    this.showForm.set(true);
  }

  startDuplicateIncome(income: IncomeResponseDto): void {
    if (!this.canDuplicateIncome(income)) {
      return;
    }

    this.successMessage.set(null);
    this.showForm.set(false);
    this.editingIncome.set(null);
    this.duplicatingIncome.set(income);
    this.duplicateIncomeError.set(null);
    this.duplicateIncomeForm.reset({
      incomeDate: nextMonthDate(income.incomeDate),
      amount: income.amount,
      description: income.description
    });
    this.showDuplicateForm.set(true);
  }

  saveDuplicateIncome(): void {
    const source = this.duplicatingIncome();

    if (!source || this.duplicateIncomeForm.invalid || !this.canDuplicateIncome(source)) {
      this.duplicateIncomeForm.markAllAsTouched();
      return;
    }

    const raw = this.duplicateIncomeForm.getRawValue();
    const amount = optionalNumber(raw.amount);

    this.successMessage.set(null);
    this.duplicateIncomeError.set(null);

    this.incomeStore
      .duplicateIncome(this.accountId(), source.id, {
        incomeDate: raw.incomeDate,
        amount,
        description: raw.description.trim() || null
      })
      .pipe(take(1))
      .subscribe({
        next: (income) => {
          this.selectedDetail.set(income);
          this.successMessage.set('Ingreso duplicado correctamente.');
          this.cancelDuplicateForm();
        },
        error: () => undefined
      });
  }

  saveIncome(): void {
    if (this.incomeForm.invalid || !this.canCreate()) {
      this.incomeForm.markAllAsTouched();
      return;
    }

    const raw = this.incomeForm.getRawValue();
    const editing = this.editingIncome();
    const request = {
      categoryId: raw.categoryId,
      description: raw.description,
      amount: raw.amount,
      incomeDate: raw.incomeDate,
      participantId: this.selectedParticipantId(raw.participantId),
      ...(this.lockedDestination() ? {} : { financialAccountId: raw.financialAccountId ? Number(raw.financialAccountId) : null })
    };
    const request$ = editing
      ? this.incomeStore.updateIncome(this.accountId(), editing.id, request)
      : this.incomeStore.createIncome(this.accountId(), request);

    request$.pipe(take(1)).subscribe({
      next: () => {
        this.successMessage.set(editing ? 'Ingreso actualizado.' : 'Ingreso creado.');
        this.cancelForm();
      },
      error: () => undefined
    });
  }

  cancelIncome(income: IncomeResponseDto): void {
    if (!this.canMutateIncome(income)) {
      return;
    }

    const accountId = this.accountId();
    const inFlightKey = `cancelIncome:${income.id}`;

    void confirmGuarded(this.inFlight, inFlightKey, () => this.dialog.confirm({ title: '¿Cancelar este ingreso?', message: income.description, confirmLabel: 'Cancelar ingreso', cancelLabel: 'Volver', destructive: true }), () => this.accountId() === accountId && this.canMutateIncome(income)).then((proceed) => {
      if (!proceed) {
        return;
      }

      this.incomeStore.cancelIncome(accountId, income.id).pipe(take(1), finalize(() => this.inFlight.delete(inFlightKey))).subscribe({
        next: () => this.successMessage.set('Ingreso cancelado.'),
        error: () => undefined
      });
    });
  }

  cancelForm(): void {
    this.showForm.set(false);
    this.editingIncome.set(null);
  }

  cancelDuplicateForm(): void {
    this.showDuplicateForm.set(false);
    this.duplicatingIncome.set(null);
    this.duplicateIncomeError.set(null);
  }

  canDuplicateIncome(income: IncomeResponseDto): boolean {
    return this.canMutateIncome(income);
  }

  canMutateIncome(income: IncomeResponseDto): boolean {
    if (this.accountStore.selectedAccountArchived() || income.status !== 'ACTIVE') {
      return false;
    }

    const account = this.accountStore.selectedAccount();
    const participantId = this.authStore.user()?.participantId;

    return account?.currentUserRole === 'ACCOUNT_ADMIN' || income.participantId === participantId;
  }

  categoryName(categoryId: number): string {
    const category = this.incomeCategories().find((item) => item.id === categoryId);
    return category?.path || category?.name || `Categoría ${categoryId}`;
  }

  participantLabel(member: AccountMemberResponseDto): string {
    return member.displayName ? `${member.displayName} (${member.email})` : member.email;
  }

  friendlyError(code: string, fallback: string): string {
    const messages: Record<string, string> = {
      INCOME_CATEGORY_NOT_FOUND: 'La categoría no existe.',
      INCOME_CATEGORY_INACTIVE: COMMON_ERROR_TEXT.INCOME_CATEGORY_INACTIVE,
      INCOME_CATEGORY_INVALID_TYPE: COMMON_ERROR_TEXT.INCOME_CATEGORY_INVALID_TYPE,
      INCOME_AMOUNT_INVALID: COMMON_ERROR_TEXT.INCOME_AMOUNT_INVALID,
      INCOME_NOT_ACTIVE: 'El ingreso no está activo.',
      INCOME_DUPLICATE_NOT_ALLOWED: 'No se puede duplicar un ingreso cancelado.',
      INCOME_NOT_FOUND: 'No se encontró el ingreso origen.',
      ...INCOME_DESTINATION_MESSAGES,
      INCOME_UPDATE_NOT_ALLOWED: 'No se puede actualizar este ingreso.',
      INCOME_CANCEL_NOT_ALLOWED: 'No se puede cancelar este ingreso.',
      ACCOUNT_NOT_ACTIVE: COMMON_ERROR_TEXT.ACCOUNT_NOT_ACTIVE_INCOME,
      VALIDATION_ERROR: COMMON_ERROR_TEXT.VALIDATION_ERROR_FORM
    };

    return messages[code] ?? serverMessageOrGeneric(code, fallback);
  }

  private loadCategories(): void {
    this.catalogsApi
      .listCategories(this.accountId(), { type: 'INCOME', status: 'ACTIVE', size: 100, sort: 'name,asc' })
      .pipe(take(1))
      .subscribe({
        next: (page) => this.incomeCategories.set(page.content),
        error: () => this.incomeCategories.set([])
      });
  }

  /** Opciones de destino: las que el usuario puede usar (ADMIN: todas las líquidas activas; MEMBER: solo las propias), según el store de liquidez. */
  readonly destinationOptions = computed(() => this.liquidityStore.incomeDestinationAccounts());

  /** Destino actual del ingreso en edición que el usuario no puede elegir (otro titular, hogar o inactiva): solo lectura y no se reenvía. */
  readonly lockedDestination = computed(() => {
    const currentId = this.editingIncome()?.financialAccountId;

    if (!currentId || this.destinationOptions().some((option) => option.id === currentId)) {
      return null;
    }

    return { id: currentId, name: this.liquidityStore.accountById(currentId)?.name ?? `Cuenta financiera #${currentId}` };
  });

  private loadDestinationAccounts(): void {
    this.liquidityStore.loadFinancialAccounts(this.accountId()).pipe(take(1)).subscribe({ error: () => undefined });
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

  private patchFilterForm(filters: IncomeFilters): void {
    this.filterForm.patchValue({
      search: filters.search ?? '',
      year: filters.year?.toString() ?? '',
      month: filters.month?.toString() ?? '',
      from: filters.from ?? '',
      to: filters.to ?? '',
      categoryIds: filters.categoryIds ?? []
    });
    this.periodType.set(filters.periodType ?? 'CALENDAR_MONTH');
    this.cycleStartDay.set(filters.cycleStartDay ?? 15);
    this.syncYearMonth();
  }

  private loadPage(page: number): void {
    this.incomeStore.loadIncomes(this.accountId(), { page }).pipe(take(1)).subscribe({ error: () => undefined });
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
}

function today(): string {
  return localIsoDate(new Date());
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

function optionalNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  return Number(value);
}

function visibleFilterRequest(filters: IncomeFilters): Partial<IncomeFilters> {
  return {
    year: filters.year,
    month: filters.month,
    ...(filters.periodType ? { periodType: filters.periodType, cycleStartDay: filters.cycleStartDay } : {}),
    search: filters.search,
    from: filters.from,
    to: filters.to,
    categoryIds: filters.categoryIds,
    page: 0,
    sort: filters.sort
  };
}
