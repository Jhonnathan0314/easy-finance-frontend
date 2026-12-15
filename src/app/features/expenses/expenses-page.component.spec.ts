import { DialogService } from '../../shared/dialog/dialog.service';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { ExpensesStore } from '../../core/expenses/expenses.store';
import { AccountStore } from '../../core/state/account.store';
import { AccountMemberResponseDto, ExpenseResponseDto } from '../../shared/models';
import { ExpensesPageComponent } from './expenses-page.component';

describe('ExpensesPageComponent', () => {
  const category = { id: 1, accountId: 1, name: 'Food', description: null, type: 'EXPENSE', status: 'ACTIVE', createdAt: '', updatedAt: '' };
  const method = { id: 2, accountId: 1, name: 'Cash', description: null, type: 'CASH', status: 'ACTIVE', createdAt: '', updatedAt: '' };
  const member: AccountMemberResponseDto = {
    participantId: 7,
    email: 'owner@example.com',
    displayName: 'Owner',
    role: 'ACCOUNT_ADMIN',
    status: 'ACTIVE',
    joinedAt: ''
  };
  const otherMember: AccountMemberResponseDto = {
    participantId: 9,
    email: 'member@example.com',
    displayName: 'Member',
    role: 'ACCOUNT_MEMBER',
    status: 'ACTIVE',
    joinedAt: ''
  };
  const ownExpense: ExpenseResponseDto = {
    id: 1,
    accountId: 1,
    categoryId: 1,
    paymentMethodId: 2,
    participantId: 7,
    description: 'Lunch',
    amount: 10000,
    currency: 'COP',
    expenseDate: '2026-05-12',
    paymentState: 'PAID',
    status: 'ACTIVE',
    expenseType: 'SIMPLE',
    createdAt: '',
    updatedAt: ''
  };

  function configure(
    options: {
      role?: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER';
      archived?: boolean;
      expenses?: ExpenseResponseDto[];
      catalogs?: boolean;
      categories?: boolean;
      paymentMethods?: boolean;
      userParticipantId?: number;
      error?: { code: string; message: string };
      saving?: boolean;
      persistedFilters?: unknown;
      pagination?: { page: number; size: number; totalElements: number; totalPages: number };
      members?: AccountMemberResponseDto[];
    } = {}
  ) {
    const role = options.role ?? 'ACCOUNT_ADMIN';
    const archived = options.archived ?? false;
    const expenses = options.expenses ?? [ownExpense];
    const hasCategories = options.categories ?? options.catalogs ?? true;
    const hasPaymentMethods = options.paymentMethods ?? options.catalogs ?? true;
    const account = {
      id: 1,
      name: 'Casa',
      description: null,
      status: archived ? 'ARCHIVED' : 'ACTIVE',
      currentUserRole: role,
      createdAt: '',
      updatedAt: ''
    };
    const defaultFilters = {
      from: null,
      to: null,
      search: null,
      categoryIds: null,
      paymentMethodIds: null,
      participantId: null,
      paymentState: null,
      expenseType: null,
      recordState: 'ACTIVE',
      page: 0,
      size: 20,
      sort: 'expenseDate,desc'
    };
    const initialFilters = options.persistedFilters ?? defaultFilters;

    TestBed.configureTestingModule({
      imports: [ExpensesPageComponent],
      providers: [
        provideRouter([]),
        { provide: AuthStore, useValue: { user: signal({ participantId: options.userParticipantId ?? 7 }) } },
        {
          provide: AccountsApiService,
          useValue: {
            listMembers: jasmine.createSpy('listMembers').and.returnValue(of(options.members ?? [member, otherMember]))
          }
        },
        {
          provide: AccountStore,
          useValue: {
            selectedAccountId: signal(1),
            selectedAccount: signal(account),
            selectedAccountArchived: signal(archived)
          }
        },
        {
          provide: CatalogsApiService,
          useValue: {
            listCategories: jasmine.createSpy('listCategories').and.returnValue(
              of({ content: hasCategories ? [category] : [], page: 0, size: 20, totalElements: hasCategories ? 1 : 0, totalPages: 1 })
            ),
            listPaymentMethods: jasmine.createSpy('listPaymentMethods').and.returnValue(
              of({ content: hasPaymentMethods ? [method] : [], page: 0, size: 20, totalElements: hasPaymentMethods ? 1 : 0, totalPages: 1 })
            )
          }
        },
        {
          provide: ExpensesStore,
          useValue: {
            expenses: signal(expenses),
            selectedExpense: signal(null),
            isLoading: signal(false),
            isSaving: signal(options.saving ?? false),
            error: signal(options.error ?? null),
            filters: signal(initialFilters),
            pagination: signal(options.pagination ?? { page: 0, size: 20, totalElements: expenses.length, totalPages: expenses.length ? 1 : 0 }),
            loadExpenses: jasmine.createSpy('loadExpenses').and.returnValue(of(expenses)),
            loadPersistedFilters: jasmine.createSpy('loadPersistedFilters').and.returnValue(initialFilters),
            clearPersistedFilters: jasmine.createSpy('clearPersistedFilters').and.returnValue(defaultFilters),
            createSimpleExpense: jasmine.createSpy('createSimpleExpense').and.returnValue(of(expenses)),
            updateExpense: jasmine.createSpy('updateExpense').and.returnValue(of(expenses)),
            duplicateExpense: jasmine.createSpy('duplicateExpense').and.returnValue(of({ ...ownExpense, id: 2, expenseDate: '2026-06-12' })),
            cancelExpense: jasmine.createSpy('cancelExpense').and.returnValue(of([])),
            createInstallmentExpense: jasmine.createSpy('createInstallmentExpense').and.returnValue(of(expenses))
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(ExpensesPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => TestBed.resetTestingModule());

  function findButton(fixture: ComponentFixture<ExpensesPageComponent>, label: string): HTMLButtonElement | undefined {
    const root = fixture.nativeElement as HTMLElement;

    return Array.from(root.querySelectorAll('button')).find((button) => button.textContent?.includes(label));
  }

  it('validates required fields and minimum amount for simple expenses', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startCreateSimple();
    component.simpleForm.patchValue({ categoryId: 0, paymentMethodId: 0, description: '', amount: 0 });

    expect(component.simpleForm.valid).toBeFalse();
    expect(component.simpleForm.controls.amount.hasError('min')).toBeTrue();
  });

  it('allows installment total equal to count times amount', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startCreateInstallment();
    component.installmentForm.patchValue({ totalAmount: 100, installmentCount: 2, installmentAmount: 50 });

    expect(component.installmentForm.hasError('installmentFinancedTotalTooLow')).toBeFalse();
  });

  it('allows installment total greater than original amount as financing cost', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startCreateInstallment();
    component.installmentForm.patchValue({ totalAmount: 100, installmentCount: 3, installmentAmount: 40 });

    expect(component.installmentForm.hasError('installmentFinancedTotalTooLow')).toBeFalse();
    expect(component.installmentFinancedTotal()).toBe(120);
    expect(component.installmentFinancingDifference()).toBe(20);
  });

  it('shows financing cost hint when installment total is greater than original amount', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startCreateInstallment();
    component.installmentForm.patchValue({ totalAmount: 100, installmentCount: 3, installmentAmount: 40 });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('La diferencia corresponde a intereses o costos financieros');
    expect(fixture.nativeElement.textContent).toContain('Total financiado/programado');
    expect(fixture.nativeElement.textContent).toContain('El valor original queda en el gasto');
  });

  it('rejects installment total lower than original amount', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startCreateInstallment();
    component.installmentForm.patchValue({ totalAmount: 100, installmentCount: 3, installmentAmount: 20 });

    expect(component.installmentForm.hasError('installmentFinancedTotalTooLow')).toBeTrue();
  });

  it('shows a clear error when installment total is lower than original amount', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startCreateInstallment();
    component.installmentForm.patchValue({ totalAmount: 100, installmentCount: 3, installmentAmount: 20 });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('El total financiado no puede ser menor al valor original del gasto.');
  });

  it('sends the same installment request shape when financing cost exists', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const expensesStore = TestBed.inject(ExpensesStore);

    component.startCreateInstallment();
    component.installmentForm.patchValue({
      categoryId: 1,
      paymentMethodId: 2,
      description: 'Laptop',
      totalAmount: 100,
      expenseDate: '2026-05-12',
      installmentCount: 3,
      installmentAmount: 40,
      firstInstallmentDate: '2026-06-12',
      debtName: 'Laptop financiada',
      notes: 'Con intereses'
    });
    component.saveInstallmentExpense();

    expect(expensesStore.createInstallmentExpense).toHaveBeenCalledWith(1, {
      categoryId: 1,
      paymentMethodId: 2,
      description: 'Laptop',
      totalAmount: 100,
      expenseDate: '2026-05-12',
      installmentCount: 3,
      installmentAmount: 40,
      firstInstallmentDate: '2026-06-12',
      debtName: 'Laptop financiada',
      notes: 'Con intereses',
      participantId: 7
    });
  });

  it('hides edit and cancel for member viewing another participant expense', () => {
    const fixture = configure({ role: 'ACCOUNT_MEMBER', expenses: [{ ...ownExpense, participantId: 99 }] });

    expect(fixture.nativeElement.textContent).not.toContain('Editar');
    expect(fixture.nativeElement.textContent).not.toContain('Duplicar');
    expect(fixture.nativeElement.textContent).not.toContain('Cancelar');
  });

  it('blocks write actions for archived accounts', () => {
    const fixture = configure({ archived: true });

    expect(fixture.nativeElement.textContent).toContain('La cuenta está archivada');
    expect(fixture.nativeElement.textContent).not.toContain('Gasto simple');
    expect(fixture.nativeElement.textContent).not.toContain('Duplicar');
  });

  it('does not render redundant detail actions because cards already show the expense data', () => {
    const fixture = configure();
    const text = fixture.nativeElement.textContent;

    expect(text).toContain('Lunch');
    expect(text).toContain('12/05/2026');
    expect(text).toContain('Food');
    expect(text).toContain('Cash');
    expect(text).toContain('Pagado');
    expect(text).toContain('Simple');
    expect(text).not.toMatch(/\bActivo\b/);
    expect(findButton(fixture, 'Detalle')).toBeUndefined();
  });

  it('disables simple expense creation when categories are missing', () => {
    const fixture = configure({ categories: false });
    const button = findButton(fixture, 'Gasto simple');

    expect(button).toBeTruthy();
    expect(button?.disabled).toBeTrue();
  });

  it('disables simple expense creation when payment methods are missing', () => {
    const fixture = configure({ paymentMethods: false });
    const button = findButton(fixture, 'Gasto simple');

    expect(button).toBeTruthy();
    expect(button?.disabled).toBeTrue();
  });

  it('loads persisted filters on init', () => {
    const fixture = configure({
      persistedFilters: {
        from: '2026-05-01',
        to: '2026-05-31',
        search: 'lunch',
        categoryIds: [1],
        paymentMethodIds: [2],
        participantId: null,
        paymentState: 'PAID',
        status: 'CANCELLED',
        expenseType: 'INSTALLMENT',
        page: 0,
        size: 20,
        sort: 'expenseDate,desc'
      }
    });
    const raw = fixture.componentInstance.filterForm.getRawValue();

    expect(raw.from).toBe('2026-05-01');
    expect(raw.to).toBe('2026-05-31');
    expect(raw.search).toBe('lunch');
    expect(raw.categoryIds).toEqual([1]);
    expect(raw.paymentMethodIds).toEqual([2]);
    expect(raw.paymentState).toBe('PAID');
    expect(raw.expenseType).toBe('INSTALLMENT');
  });

  it('lets admin assign an active participant when creating a simple expense', () => {
    const fixture = configure({ role: 'ACCOUNT_ADMIN' });
    const component = fixture.componentInstance;
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    component.startCreateSimple();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Participante');
    expect(fixture.nativeElement.textContent).toContain('Member (member@example.com)');

    component.simpleForm.patchValue({
      categoryId: 1,
      paymentMethodId: 2,
      description: 'Mercado',
      amount: 85000,
      expenseDate: '2026-05-12',
      paymentState: 'PAID',
      participantId: '9'
    });
    component.saveSimpleExpense();

    expect(store.createSimpleExpense).toHaveBeenCalledWith(1, jasmine.objectContaining({ participantId: 9 }));
  });

  it('limits member participant assignment to themselves', () => {
    const fixture = configure({ role: 'ACCOUNT_MEMBER', userParticipantId: 7 });
    const component = fixture.componentInstance;

    expect(component.assignableParticipants().map((item) => item.participantId)).toEqual([7]);
  });

  it('prefills participant when editing a simple expense', () => {
    const fixture = configure({ role: 'ACCOUNT_ADMIN' });
    const component = fixture.componentInstance;

    component.startEditSimple({ ...ownExpense, participantId: 9 });

    expect(component.simpleForm.getRawValue().participantId).toBe('9');
  });

  it('sends participant to installment expense so derived debt inherits it', () => {
    const fixture = configure({ role: 'ACCOUNT_ADMIN' });
    const component = fixture.componentInstance;
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    component.startCreateInstallment();
    component.installmentForm.patchValue({
      categoryId: 1,
      paymentMethodId: 2,
      description: 'Laptop',
      totalAmount: 100,
      expenseDate: '2026-05-12',
      installmentCount: 3,
      installmentAmount: 40,
      firstInstallmentDate: '2026-06-12',
      participantId: '9'
    });
    component.saveInstallmentExpense();

    expect(store.createInstallmentExpense).toHaveBeenCalledWith(1, jasmine.objectContaining({ participantId: 9 }));
  });

  it('shows expense errors from the store', () => {
    const fixture = configure({
      error: {
        code: 'EXPENSE_AMOUNT_INVALID',
        message: 'amount invalid'
      }
    });

    expect(fixture.nativeElement.textContent).toContain('El monto debe ser mayor que cero.');
  });

  it('shows duplicate action for admin and owner', () => {
    const adminFixture = configure({ role: 'ACCOUNT_ADMIN', userParticipantId: 99 });

    expect(adminFixture.nativeElement.textContent).toContain('Duplicar');

    TestBed.resetTestingModule();

    const ownerFixture = configure({ role: 'ACCOUNT_MEMBER', userParticipantId: 7 });

    expect(ownerFixture.nativeElement.textContent).toContain('Duplicar');
  });

  it('does not allow create when required catalogs are missing', () => {
    const fixture = configure({ catalogs: false });

    expect(fixture.componentInstance.hasRequiredCatalogs()).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Necesitas al menos una categoría');
  });

  it('clears persisted filters and reloads defaults', () => {
    const fixture = configure();
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    fixture.componentInstance.filterForm.patchValue({ search: 'lunch', from: '2026-05-01', expenseType: 'INSTALLMENT' });
    fixture.componentInstance.clearFilters();

    expect(store.clearPersistedFilters).toHaveBeenCalledWith(1);
    expect(store.loadExpenses).toHaveBeenCalledWith(1, jasmine.objectContaining({ recordState: 'ACTIVE' }));
    expect(fixture.componentInstance.filterForm.getRawValue().expenseType).toBe('');
    expect(fixture.componentInstance.filterForm.getRawValue().search).toBe('');
    expect(fixture.componentInstance.filterForm.getRawValue().from).toBe('');
  });

  it('applies filters from the first page', () => {
    const fixture = configure({ pagination: { page: 2, size: 20, totalElements: 60, totalPages: 3 } });
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    store.loadExpenses.calls.reset();
    fixture.componentInstance.filterForm.patchValue({ search: '  lunch  ', from: '2026-05-01', expenseType: 'INSTALLMENT' });
    fixture.componentInstance.applyFilters();

    expect(store.loadExpenses).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({ search: 'lunch', from: '2026-05-01', expenseType: 'INSTALLMENT', recordState: 'ACTIVE', page: 0 }),
      { persist: true }
    );
  });

  it('renders description search input in filters', () => {
    const fixture = configure();
    const searchInput = fixture.nativeElement.querySelector('input[formcontrolname="search"]') as HTMLInputElement | null;

    expect(fixture.nativeElement.textContent).toContain('Buscar descripción');
    expect(searchInput?.placeholder).toBe('Buscar gasto por descripción');
  });

  it('shows expense type filter instead of status filter', () => {
    const fixture = configure();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Tipo de gasto');
    expect(root.querySelector('[formcontrolname="expenseType"]')).not.toBeNull();
    expect(root.querySelector('[formcontrolname="status"]')).toBeNull();
  });

  it('applies expense type filter while keeping active status internally', () => {
    const fixture = configure();
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    store.loadExpenses.calls.reset();
    fixture.componentInstance.filterForm.patchValue({ expenseType: 'SIMPLE' });
    fixture.componentInstance.applyFilters();

    expect(store.loadExpenses).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({ expenseType: 'SIMPLE', recordState: 'ACTIVE', page: 0 }),
      { persist: true }
    );
  });

  it('clears blank search when applying filters', () => {
    const fixture = configure();
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    store.loadExpenses.calls.reset();
    fixture.componentInstance.filterForm.patchValue({ search: '   ' });
    fixture.componentInstance.applyFilters();

    expect(store.loadExpenses).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({ search: null, page: 0 }),
      { persist: true }
    );
  });

  it('renders pagination metadata and disables previous on first page', () => {
    const fixture = configure({ pagination: { page: 0, size: 20, totalElements: 45, totalPages: 3 } });

    expect(fixture.nativeElement.textContent).toContain('Página 1 de 3');
    expect(fixture.nativeElement.textContent).toContain('45 registros');
    expect(findButton(fixture, 'Anterior')?.disabled).toBeTrue();
    expect(findButton(fixture, 'Siguiente')?.disabled).toBeFalse();
  });

  it('renders pagination controls above and below the expense list', () => {
    const fixture = configure({ pagination: { page: 1, size: 20, totalElements: 45, totalPages: 3 } });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('nav[aria-label="Paginacion superior de gastos"]')).toBeTruthy();
    expect(root.querySelector('nav[aria-label="Paginacion inferior de gastos"]')).toBeTruthy();
    expect(root.querySelectorAll('.pagination-actions').length).toBe(2);
    expect(root.textContent).toContain('Tamaño página');
  });

  it('renders page size selector with the current size selected', () => {
    const fixture = configure({ pagination: { page: 0, size: 50, totalElements: 75, totalPages: 2 } });
    const sizeSelect = fixture.nativeElement.querySelector(
      'nav[aria-label="Paginacion superior de gastos"] select'
    ) as HTMLSelectElement | null;

    expect(Array.from(sizeSelect?.options ?? []).map((option) => option.value)).toEqual(['10', '20', '50', '100']);
    expect(sizeSelect?.value).toBe('50');
  });

  it('changes page size from the first page while keeping current filters in the store', () => {
    const fixture = configure({
      pagination: { page: 2, size: 20, totalElements: 80, totalPages: 4 },
      persistedFilters: {
        from: '2026-05-01',
        to: '2026-05-31',
        search: 'lunch',
        categoryId: 1,
        paymentMethodId: 2,
        participantId: null,
        paymentState: 'PAID',
        recordState: 'ACTIVE',
        page: 2,
        size: 20,
        sort: 'expenseDate,asc'
      }
    });
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    store.loadExpenses.calls.reset();
    fixture.componentInstance.changePageSize('50');

    expect(store.loadExpenses).toHaveBeenCalledWith(1, { size: 50, page: 0 });
  });

  it('keeps page size when applying filters and resets it when clearing filters', () => {
    const fixture = configure({ pagination: { page: 2, size: 50, totalElements: 80, totalPages: 2 } });
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    store.loadExpenses.calls.reset();
    fixture.componentInstance.applyFilters();

    expect(store.loadExpenses).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({ page: 0 }),
      { persist: true }
    );
    expect(store.loadExpenses.calls.mostRecent().args[1]).not.toEqual(jasmine.objectContaining({ size: 20 }));

    store.loadExpenses.calls.reset();
    fixture.componentInstance.clearFilters();

    expect(store.loadExpenses).toHaveBeenCalledWith(1, jasmine.objectContaining({ page: 0, size: 20 }));
  });

  it('loads previous and next pages while keeping current filters in the store', () => {
    const fixture = configure({ pagination: { page: 1, size: 20, totalElements: 45, totalPages: 3 } });
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    store.loadExpenses.calls.reset();
    fixture.componentInstance.goToPreviousPage();

    expect(store.loadExpenses).toHaveBeenCalledWith(1, { page: 0 });

    store.loadExpenses.calls.reset();
    fixture.componentInstance.goToNextPage();

    expect(store.loadExpenses).toHaveBeenCalledWith(1, { page: 2 });
  });

  it('bottom pagination buttons load pages too', () => {
    const fixture = configure({ pagination: { page: 1, size: 20, totalElements: 45, totalPages: 3 } });
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;
    const bottomButtons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('nav[aria-label="Paginacion inferior de gastos"] button')
    ) as HTMLButtonElement[];

    store.loadExpenses.calls.reset();
    bottomButtons.find((button) => button.textContent?.includes('Anterior'))?.click();

    expect(store.loadExpenses).toHaveBeenCalledWith(1, { page: 0 });

    store.loadExpenses.calls.reset();
    bottomButtons.find((button) => button.textContent?.includes('Siguiente'))?.click();

    expect(store.loadExpenses).toHaveBeenCalledWith(1, { page: 2 });
  });

  it('renders date sort controls with the active order selected', () => {
    const fixture = configure();
    const activeSortButton = fixture.nativeElement.querySelector('.sort-actions button.active') as HTMLButtonElement | null;

    expect(fixture.nativeElement.textContent).toContain('Ordenar por fecha');
    expect(fixture.nativeElement.textContent).toContain('Fecha ascendente');
    expect(fixture.nativeElement.textContent).toContain('Fecha descendente');
    expect(activeSortButton?.textContent).toContain('Fecha descendente');
    expect(activeSortButton?.getAttribute('aria-pressed')).toBe('true');
  });

  it('changes date sort from the first page while preserving current filters in the store', () => {
    const fixture = configure({
      pagination: { page: 2, size: 20, totalElements: 60, totalPages: 3 },
      persistedFilters: {
        from: '2026-05-01',
        to: null,
        search: 'lunch',
        categoryId: 1,
        paymentMethodId: null,
        participantId: null,
        paymentState: null,
        recordState: 'ACTIVE',
        page: 2,
        size: 20,
        sort: 'expenseDate,desc'
      }
    });
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    store.loadExpenses.calls.reset();
    fixture.componentInstance.changeDateSort('expenseDate,asc');

    expect(store.loadExpenses).toHaveBeenCalledWith(1, { sort: 'expenseDate,asc', page: 0 }, { persist: true });
  });

  it('disables next on the last page', () => {
    const fixture = configure({ pagination: { page: 2, size: 20, totalElements: 45, totalPages: 3 } });

    expect(findButton(fixture, 'Anterior')?.disabled).toBeFalse();
    expect(findButton(fixture, 'Siguiente')?.disabled).toBeTrue();
  });

  it('does not show update or cancel actions for installment expenses', () => {
    const fixture = configure({ expenses: [{ ...ownExpense, expenseType: 'INSTALLMENT' }] });

    expect(fixture.nativeElement.textContent).not.toContain('Editar');
    expect(fixture.nativeElement.textContent).not.toContain('Duplicar');
    expect(fixture.nativeElement.textContent).not.toContain('Cancelar');
  });

  it('does not show duplicate for cancelled expenses', () => {
    const fixture = configure({ expenses: [{ ...ownExpense, status: 'CANCELLED' }] });

    expect(fixture.nativeElement.textContent).not.toContain('Duplicar');
  });

  it('prefills duplicate form with next month data', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startDuplicateExpense(ownExpense);

    expect(component.duplicateExpenseForm.getRawValue()).toEqual({
      expenseDate: '2026-06-12',
      amount: 10000,
      description: 'Lunch',
      paymentState: 'PAID'
    });
  });

  it('validates duplicate amount when provided', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startDuplicateExpense(ownExpense);
    component.duplicateExpenseForm.patchValue({ amount: -1 });

    expect(component.duplicateExpenseForm.valid).toBeFalse();
    expect(component.duplicateExpenseForm.controls.amount.hasError('min')).toBeTrue();
  });

  it('duplicates expense through the store', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    component.startDuplicateExpense(ownExpense);
    component.duplicateExpenseForm.patchValue({
      expenseDate: '2026-06-15',
      amount: 85000,
      description: 'Mercado junio',
      paymentState: 'PAID'
    });
    component.saveDuplicateExpense();

    expect(store.duplicateExpense).toHaveBeenCalledWith(1, 1, {
      expenseDate: '2026-06-15',
      amount: 85000,
      description: 'Mercado junio',
      paymentState: 'PAID'
    });
    expect(component.successMessage()).toBe('Gasto duplicado correctamente.');
    expect(component.selectedDetail()?.id).toBe(2);
  });

  it('shows duplicate not allowed error', () => {
    const fixture = configure({
      error: {
        code: 'EXPENSE_DUPLICATE_NOT_ALLOWED',
        message: 'not allowed'
      }
    });

    expect(fixture.nativeElement.textContent).toContain('Solo se pueden duplicar gastos simples activos.');
  });

  it('asks for confirmation before cancelling', async () => {
    const fixture = configure();
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    fixture.componentInstance.cancelExpense(ownExpense);

    await new Promise((resolve) => setTimeout(resolve));
    expect(TestBed.inject(DialogService).confirm).toHaveBeenCalled();
    expect(store.cancelExpense).toHaveBeenCalledWith(1, 1);
  });

  it('does not cancel when the confirmation dialog is dismissed', async () => {
    const fixture = configure();
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(false);
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

    fixture.componentInstance.cancelExpense(ownExpense);

    await new Promise((resolve) => setTimeout(resolve));
    expect(store.cancelExpense).not.toHaveBeenCalled();
  });

  it('sends a single cancel request while the first one is still in flight', async () => {
    const fixture = configure();
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;
    store.cancelExpense.and.returnValue(new Subject<never>());

    fixture.componentInstance.cancelExpense(ownExpense);
    fixture.componentInstance.cancelExpense(ownExpense);

    await new Promise((resolve) => setTimeout(resolve));
    expect(store.cancelExpense).toHaveBeenCalledTimes(1);
  });

  describe('debt payment origin', () => {
    const debtPaymentExpense: ExpenseResponseDto = {
      ...ownExpense,
      id: 3,
      description: 'Pago tarjeta',
      sourceType: 'DEBT_PAYMENT',
      sourceDebtPaymentId: 50,
      sourceDebtId: 30
    };

    it('shows the debt payment badge only for DEBT_PAYMENT expenses', () => {
      const fixture = configure({ expenses: [debtPaymentExpense] });

      expect(fixture.nativeElement.querySelector('.badge-debt-payment')).not.toBeNull();
    });

    it('does not show the debt payment badge for a MANUAL expense', () => {
      const fixture = configure({ expenses: [{ ...ownExpense, sourceType: 'MANUAL' }] });
      expect(fixture.nativeElement.querySelector('.badge-debt-payment')).toBeNull();
    });

    it('does not show the debt payment badge for an IMPORT expense', () => {
      const fixture = configure({ expenses: [{ ...ownExpense, sourceType: 'IMPORT' }] });
      expect(fixture.nativeElement.querySelector('.badge-debt-payment')).toBeNull();
    });

    it('does not show the debt payment badge when sourceType is null', () => {
      const fixture = configure({ expenses: [{ ...ownExpense, sourceType: null }] });
      expect(fixture.nativeElement.querySelector('.badge-debt-payment')).toBeNull();
    });

    it('does not show the debt payment badge when sourceType is missing', () => {
      const fixture = configure({ expenses: [ownExpense] });
      expect(fixture.nativeElement.querySelector('.badge-debt-payment')).toBeNull();
    });

    it('does not show the debt payment badge for an unknown future sourceType', () => {
      const fixture = configure({ expenses: [{ ...ownExpense, sourceType: 'SOME_FUTURE_TYPE' }] });
      expect(fixture.nativeElement.querySelector('.badge-debt-payment')).toBeNull();
    });

    it('hides edit and cancel for debt payment expenses but keeps duplicate available', () => {
      const fixture = configure({ expenses: [debtPaymentExpense] });

      expect(fixture.nativeElement.textContent).not.toContain('Editar');
      expect(fixture.nativeElement.textContent).not.toContain('Cancelar');
      expect(findButton(fixture, 'Duplicar')).toBeTruthy();
    });

    it('treats an expense with null/unknown sourceType as a normal expense (edit/cancel/duplicate allowed, no badge)', () => {
      const unknownSource = configure({ expenses: [{ ...ownExpense, sourceType: 'SOME_FUTURE_TYPE' }] });

      expect(findButton(unknownSource, 'Editar')).toBeTruthy();
      expect(findButton(unknownSource, 'Cancelar')).toBeTruthy();
      expect(findButton(unknownSource, 'Duplicar')).toBeTruthy();
    });

    it('blocks a direct startEditSimple call on a debt payment expense with a clear message', () => {
      const fixture = configure();
      const component = fixture.componentInstance;

      component.startEditSimple(debtPaymentExpense);

      expect(component.showForm()).toBeFalse();
      expect(component.blockedActionMessage()).toBe(
        'Este gasto fue generado por un pago de deuda y debe gestionarse desde la deuda asociada.'
      );
    });

    it('blocks a direct cancelExpense call on a debt payment expense with a clear message', async () => {
      const fixture = configure();
      spyOn(TestBed.inject(DialogService), 'confirm');
      const component = fixture.componentInstance;
      const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

      component.cancelExpense(debtPaymentExpense);

      await new Promise((resolve) => setTimeout(resolve));
      expect(TestBed.inject(DialogService).confirm).not.toHaveBeenCalled();
      expect(store.cancelExpense).not.toHaveBeenCalled();
      expect(component.blockedActionMessage()).toBe(
        'Este gasto fue generado por un pago de deuda y debe gestionarse desde la deuda asociada.'
      );
    });

    it('duplicates a debt payment expense through the store like any other duplicable expense', () => {
      const fixture = configure({ expenses: [debtPaymentExpense] });
      const component = fixture.componentInstance;
      const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

      component.startDuplicateExpense(debtPaymentExpense);
      component.saveDuplicateExpense();

      expect(store.duplicateExpense).toHaveBeenCalledWith(1, 3, jasmine.any(Object));
    });

    it('shows a friendly message for the backend debt-payment update rejection', () => {
      const fixture = configure({
        error: { code: 'EXPENSE_DEBT_PAYMENT_UPDATE_NOT_ALLOWED', message: 'not allowed' }
      });
      expect(fixture.nativeElement.textContent).toContain(
        'Este gasto fue generado por un pago de deuda y debe gestionarse desde la deuda asociada.'
      );
    });

    it('shows a friendly message for the backend debt-payment cancel rejection', () => {
      const fixture = configure({
        error: { code: 'EXPENSE_DEBT_PAYMENT_CANCEL_NOT_ALLOWED', message: 'not allowed' }
      });
      expect(fixture.nativeElement.textContent).toContain(
        'Este gasto fue generado por un pago de deuda y debe gestionarse desde la deuda asociada.'
      );
    });

    it('shows the "go to debt" action when sourceDebtId is resolvable', () => {
      const fixture = configure({ expenses: [debtPaymentExpense] });
      expect(findButton(fixture, 'Ir a deuda')).toBeTruthy();
    });

    it('hides the "go to debt" action when sourceDebtId is missing', () => {
      const fixture = configure({ expenses: [{ ...debtPaymentExpense, sourceDebtId: null }] });
      expect(findButton(fixture, 'Ir a deuda')).toBeUndefined();
    });

    it('navigates to the Debts page with the openDebtId query param', () => {
      const fixture = configure({ expenses: [debtPaymentExpense] });
      const router = TestBed.inject(Router);
      spyOn(router, 'navigate').and.resolveTo(true);

      fixture.componentInstance.goToRelatedDebt(debtPaymentExpense);

      expect(router.navigate).toHaveBeenCalledWith(['/app/accounts', 1, 'debts'], { queryParams: { openDebtId: 30 } });
    });

    it('maps the origin filter select to the debtPaymentOrigin flag when applying filters', () => {
      const fixture = configure();
      const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;
      const component = fixture.componentInstance;

      store.loadExpenses.calls.reset();
      component.filterForm.patchValue({ origin: 'DEBT_PAYMENT' });
      component.applyFilters();
      expect(store.loadExpenses).toHaveBeenCalledWith(1, jasmine.objectContaining({ debtPaymentOrigin: true }), { persist: true });

      store.loadExpenses.calls.reset();
      component.filterForm.patchValue({ origin: 'NOT_DEBT_PAYMENT' });
      component.applyFilters();
      expect(store.loadExpenses).toHaveBeenCalledWith(1, jasmine.objectContaining({ debtPaymentOrigin: false }), { persist: true });

      store.loadExpenses.calls.reset();
      component.filterForm.patchValue({ origin: '' });
      component.applyFilters();
      expect(store.loadExpenses).toHaveBeenCalledWith(1, jasmine.objectContaining({ debtPaymentOrigin: null }), { persist: true });
    });

    it('restores the origin filter select from persisted debtPaymentOrigin', () => {
      const fixture = configure({
        persistedFilters: {
          from: null,
          to: null,
          search: null,
          categoryIds: null,
          paymentMethodIds: null,
          participantId: null,
          paymentState: null,
          recordState: 'ACTIVE',
          expenseType: null,
          debtPaymentOrigin: true,
          page: 0,
          size: 20,
          sort: 'expenseDate,desc'
        }
      });

      expect(fixture.componentInstance.filterForm.getRawValue().origin).toBe('DEBT_PAYMENT');
    });
  });

  describe('EF-03 reconciled expenses', () => {
    const reconciled: ExpenseResponseDto = { ...ownExpense, id: 9, reconciledDebtPaymentId: 5, reconciliationDifferenceTreatment: 'PAYMENT_ONLY' };

    function buttons(fixture: ComponentFixture<ExpensesPageComponent>): HTMLButtonElement[] {
      return Array.from(fixture.nativeElement.querySelectorAll('.expense-card .actions button')) as HTMLButtonElement[];
    }

    it('shows the reconciled badge and blocks cancel and duplicate with a tooltip', () => {
      const fixture = configure({ expenses: [reconciled] });
      const find = (label: string) => buttons(fixture).find((button) => button.textContent?.trim() === label);

      expect(fixture.nativeElement.textContent).toContain('Conciliado con pago #5');
      expect(find('Cancelar')?.disabled).toBeTrue();
      expect(find('Cancelar')?.getAttribute('title')).toContain('desvincule primero');
      expect(find('Duplicar')?.disabled).toBeTrue();
      expect(find('Editar descripción')?.disabled).toBeFalse();
    });

    it('does not show the badge or change actions for normal expenses', () => {
      const fixture = configure({ expenses: [ownExpense] });

      expect(fixture.nativeElement.textContent).not.toContain('Conciliado con pago');
      expect(buttons(fixture).some((button) => button.textContent?.trim() === 'Editar')).toBeTrue();
      expect(buttons(fixture).find((button) => button.textContent?.trim() === 'Cancelar')?.disabled).toBeFalse();
    });

    it('only lets the description be edited and keeps the financial values', () => {
      const fixture = configure({ expenses: [reconciled] });
      const component = fixture.componentInstance;
      const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

      component.startEditSimple(reconciled);

      const controls = component.simpleForm.controls;
      expect(controls.amount.disabled).toBeTrue();
      expect(controls.expenseDate.disabled).toBeTrue();
      expect(controls.categoryId.disabled).toBeTrue();
      expect(controls.paymentMethodId.disabled).toBeTrue();
      expect(controls.paymentState.disabled).toBeTrue();
      expect(controls.participantId.disabled).toBeTrue();
      expect(controls.description.enabled).toBeTrue();

      controls.description.setValue('Cuota hipoteca (nota)');
      component.saveSimpleExpense();

      expect(store.updateExpense).toHaveBeenCalledWith(1, 9, jasmine.objectContaining({ amount: 10000, expenseDate: '2026-05-12', description: 'Cuota hipoteca (nota)' }));
      component.cancelForm();
      expect(controls.amount.enabled).toBeTrue();
    });

    it('refuses to cancel or duplicate a reconciled expense and explains why', () => {
      const fixture = configure({ expenses: [reconciled] });
      const component = fixture.componentInstance;
      const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;

      component.cancelExpense(reconciled);
      expect(component.blockedActionMessage()).toContain('Desvincule la conciliación antes de cancelarlo');
      expect(store.cancelExpense).not.toHaveBeenCalled();

      component.startDuplicateExpense(reconciled);
      expect(component.blockedActionMessage()).toContain('no se puede duplicar');
      expect(component.duplicatingExpense()).toBeNull();
    });

    it('maps the backend reconciliation errors', () => {
      const component = configure().componentInstance;

      expect(component.friendlyError('EXPENSE_RECONCILED_FINANCIAL_EDIT_NOT_ALLOWED', 'x')).toContain('Desvincule');
      expect(component.friendlyError('EXPENSE_RECONCILED_CANCEL_NOT_ALLOWED', 'x')).toContain('Desvincule');
      expect(component.friendlyError('EXPENSE_RECONCILED_DUPLICATE_NOT_ALLOWED', 'x')).toContain('Desvincule');
    });

    it('EF-10: translates the 409 RECORD_REFERENCED_BY_FUND without changing other messages', () => {
      const component = configure().componentInstance;

      expect(component.friendlyError('RECORD_REFERENCED_BY_FUND', 'English')).toContain('utilización');
      expect(component.friendlyError('EXPENSE_NOT_FOUND', 'x')).toBe('No se encontró el gasto origen.');
    });
  });

  describe('EF-04 installment financial state', () => {
    const installment = (id: number, financialState: ExpenseResponseDto['financialState'], debt: ExpenseResponseDto['installmentDebt'], extra: Partial<ExpenseResponseDto> = {}): ExpenseResponseDto => ({
      ...ownExpense,
      id,
      description: `Compra a cuotas ${id}`,
      amount: 1200000,
      expenseType: 'INSTALLMENT',
      paymentState: 'PENDING',
      financialState,
      installmentDebt: debt,
      ...extra
    });
    const debtInfo = (pending: number, amortized: number, extra: Partial<NonNullable<ExpenseResponseDto['installmentDebt']>> = {}) => ({
      debtId: 55, debtState: 'ACTIVE' as const, originalCapital: 1000000, amortizedCapital: amortized, pendingCapital: pending, interestPaid: 0, consistent: true, ...extra
    });
    const card = (fixture: ComponentFixture<ExpensesPageComponent>, index = 0) => fixture.nativeElement.querySelectorAll('.expense-card')[index] as HTMLElement;
    const badge = (fixture: ComponentFixture<ExpensesPageComponent>, index = 0) => card(fixture, index).querySelector('.badges span') as HTMLElement;

    it('shows the derived state instead of the historic payment state for each state, with label, color class and capital line', () => {
      const cases: Array<[ExpenseResponseDto['financialState'], string, string, string]> = [
        ['PENDING', 'Pendiente', '', 'Capital pendiente $ 1.000.000 de $ 1.000.000 · 0% amortizado'],
        ['PARTIALLY_PAID', 'Parcialmente pagada', 'badge-debt-payment', 'Capital pendiente $ 600.000 de $ 1.000.000 · 40% amortizado'],
        ['SETTLED', 'Liquidada', 'badge-state-settled', 'Capital pendiente $ 0 de $ 1.000.000 · 100% amortizado'],
        ['NO_ACTIVE_OBLIGATION', 'Sin obligación vigente', 'badge-state-none', ''],
        ['REQUIRES_REVIEW', 'Requiere revisión', 'badge-state-review', '']
      ];
      const expenses = cases.map(([state], index) => {
        const info = state === 'PENDING' ? debtInfo(1000000, 0) : state === 'PARTIALLY_PAID' ? debtInfo(600000, 400000) : state === 'SETTLED' ? debtInfo(0, 1000000, { debtState: 'PAID' })
          : state === 'NO_ACTIVE_OBLIGATION' ? debtInfo(0, 400000, { debtState: 'CANCELLED', consistent: false }) : null;
        return installment(100 + index, state, info);
      });
      const fixture = configure({ expenses });

      cases.forEach(([state, label, cssClass, capital], index) => {
        const first = badge(fixture, index);
        expect(first.textContent?.trim()).withContext(String(state)).toBe(label);
        if (cssClass) {
          expect(first.classList.contains(cssClass)).withContext(String(state)).toBeTrue();
        }
        const text = card(fixture, index).querySelector('.installment-state')?.textContent?.replace(/\s+/g, ' ') ?? '';
        if (capital) {
          expect(text).withContext(String(state)).toContain(capital);
        } else {
          expect(text).withContext(String(state)).not.toContain('Capital pendiente');
        }
      });
    });

    it('shows liquidated and cancelled purchases clearly', () => {
      const fixture = configure({
        expenses: [
          installment(1, 'SETTLED', debtInfo(0, 1000000, { debtState: 'PAID' })),
          installment(2, 'NO_ACTIVE_OBLIGATION', debtInfo(0, 0, { debtState: 'CANCELLED' }), { status: 'CANCELLED' })
        ]
      });

      expect(card(fixture, 0).textContent).toContain('La deuda de esta compra está liquidada.');
      expect(card(fixture, 1).textContent).toContain('Deuda cancelada: no hay obligación vigente.');
      expect(card(fixture, 1).classList.contains('cancelled')).toBeTrue();
      expect(card(fixture, 1).querySelector('.badge-state-none')).toBeTruthy();
      expect(card(fixture, 0).classList.contains('cancelled')).toBeFalse();
    });

    it('hides the capital line and percentage when data is inconsistent or the original capital is not positive', () => {
      const fixture = configure({
        expenses: [
          installment(1, 'PARTIALLY_PAID', debtInfo(600000, 400000, { consistent: false })),
          installment(2, 'PENDING', debtInfo(0, 0, { originalCapital: 0 }))
        ]
      });

      expect(card(fixture, 0).textContent).not.toContain('Capital pendiente');
      expect(card(fixture, 0).textContent).not.toContain('amortizado');
      expect(card(fixture, 1).textContent).not.toContain('Capital pendiente');
    });

    it('warns in everyday language when the purchase requires review, without invented values', () => {
      const fixture = configure({ expenses: [installment(1, 'REQUIRES_REVIEW', null)] });
      const warning = card(fixture).querySelector('.review-warning') as HTMLElement;

      expect(warning.textContent).toContain('Los datos de esta compra y su deuda no coinciden; revísalos antes de confiar en este estado.');
      expect(card(fixture).textContent).not.toContain('Capital pendiente');
      expect(findButton(fixture, 'Ir a deuda')).toBeUndefined();
    });

    it('keeps the historic payment-state badge when the backend sends no financialState (older backend)', () => {
      const fixture = configure({ expenses: [installment(1, undefined, undefined)] });

      expect(badge(fixture).textContent?.trim()).toBe('Pendiente');
      expect(card(fixture).querySelector('.installment-state')).toBeNull();
      expect(card(fixture).textContent).not.toContain('Capital pendiente');
    });

    it('leaves simple expenses unchanged', () => {
      const fixture = configure({ expenses: [ownExpense] });

      expect(badge(fixture).textContent?.trim()).toBe('Pagado');
      expect(card(fixture).querySelector('.installment-state')).toBeNull();
      expect(findButton(fixture, 'Ir a deuda')).toBeUndefined();
    });

    it('links to the installment debt with the existing debts route and openDebtId', () => {
      const fixture = configure({ expenses: [installment(1, 'PARTIALLY_PAID', debtInfo(600000, 400000))] });
      const router = TestBed.inject(Router);
      spyOn(router, 'navigate').and.resolveTo(true);

      findButton(fixture, 'Ir a deuda')!.click();

      expect(router.navigate).toHaveBeenCalledWith(['/app/accounts', 1, 'debts'], { queryParams: { openDebtId: 55 } });
    });

    it('offers no action to edit the derived state', () => {
      const fixture = configure({ expenses: [installment(1, 'PENDING', debtInfo(1000000, 0))] });
      // EF-10: la consulta de cobertura por fondos es de solo lectura y no es una acción sobre el estado derivado.
      const labels = Array.from(card(fixture).querySelectorAll('button')).map((b) => b.textContent?.trim()).filter((label) => label !== 'Ver cobertura por fondos');

      expect(labels).toEqual(['Ir a deuda']);
      expect(card(fixture).querySelector('select, input')).toBeNull();
    });

    it('cancelled obligation: never shows "Capital pendiente" as a live obligation; shows the historic balance and amortized capital', () => {
      const fixture = configure({
        expenses: [
          installment(1, 'NO_ACTIVE_OBLIGATION', debtInfo(700000, 300000, { debtState: 'CANCELLED' }), { status: 'CANCELLED' }),
          installment(2, 'NO_ACTIVE_OBLIGATION', debtInfo(700000, 0, { debtState: 'CANCELLED' }), { status: 'CANCELLED' }),
          installment(3, 'NO_ACTIVE_OBLIGATION', null, { status: 'CANCELLED' })
        ]
      });
      const text = (i: number) => (card(fixture, i).querySelector('.installment-state')?.textContent ?? '').replace(/\s+/g, ' ');

      expect(text(0)).toContain('Deuda cancelada: no hay obligación vigente.');
      expect(text(0)).toContain('Saldo histórico registrado: $ 700.000 (no es un monto por pagar).');
      expect(text(0)).toContain('Capital amortizado antes de cancelar: $ 300.000.');
      expect(text(0)).not.toContain('Capital pendiente');
      expect(text(0)).not.toContain('% amortizado');
      expect(text(1)).toContain('Saldo histórico registrado: $ 700.000');
      expect(text(1)).not.toContain('Capital amortizado antes de cancelar');
      expect(text(2)).toContain('Deuda cancelada: no hay obligación vigente.');
      expect(text(2)).not.toContain('Saldo histórico');
      expect(card(fixture, 0).classList.contains('cancelled')).toBeTrue();
      expect(Array.from(card(fixture, 0).querySelectorAll('button')).map((b) => b.textContent?.trim())).toEqual(['Ir a deuda']);
    });

    it('«Ver total» states its scope: the total of the current page, not of all filtered results', () => {
      const fixture = configure({
        expenses: [installment(1, 'PENDING', debtInfo(1000000, 0)), installment(2, 'NO_ACTIVE_OBLIGATION', debtInfo(1, 0, { debtState: 'CANCELLED' }), { status: 'CANCELLED' })],
        pagination: { page: 0, size: 2, totalElements: 9, totalPages: 5 }
      });
      const button = findButton(fixture, 'Ver total de esta página')!;

      expect(button).toBeTruthy();
      expect(button.title).toContain('no de todos los resultados filtrados');
      button.click();
      fixture.detectChanges();
      const modal = (fixture.nativeElement as HTMLElement).querySelector('.modal-panel') as HTMLElement;

      expect(modal.querySelector('h2')?.textContent).toBe('Total de esta página');
      expect(modal.textContent).toContain('Suma de los 2 gastos visibles en esta página (no de todos los resultados filtrados).');
      expect(modal.textContent).toContain('Incluye 1 gasto(s) cancelado(s) de esta página.');
      expect(modal.querySelector('.modal-total')?.textContent?.trim()).toBe('$\u00a02.400.000');
    });

    describe('independent filters (record state vs financial state)', () => {
      const labelsOf = (fixture: ComponentFixture<ExpensesPageComponent>, control: string) =>
        Array.from((fixture.nativeElement as HTMLElement).querySelectorAll(`select[formControlName=${control}] option`)).map((o) => o.textContent?.trim());
      const lastArgs = (fixture: ComponentFixture<ExpensesPageComponent>) => (TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>).loadExpenses.calls.mostRecent().args;
      const note = (fixture: ComponentFixture<ExpensesPageComponent>) => (fixture.nativeElement as HTMLElement).querySelector('.filter-note');
      const basePersisted = { from: null, to: null, search: null, categoryIds: null, paymentMethodIds: null, paymentState: null, financialStates: null, expenseType: null, recordState: 'ACTIVE', debtPaymentOrigin: null, page: 0, size: 20, sort: 'expenseDate,desc' };

      it('labels the filters; financial state is a multi-select with the 5 states and record state a select Activos/Cancelados/Todos', () => {
        const fixture = configure({ expenses: [] });
        const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

        expect(text).toContain('Estado de pago registrado');
        expect(text).toContain('Estado de la compra a cuotas');
        expect(text).toContain('Estado del registro');
        expect(labelsOf(fixture, 'recordState')).toEqual(['Activos', 'Cancelados', 'Todos']);
        expect(fixture.componentInstance.financialStateOptions.map((o) => o.label)).toEqual(['Pendiente', 'Parcialmente pagada', 'Liquidada', 'Sin obligación vigente', 'Requiere revisión']);
        expect((fixture.nativeElement as HTMLElement).querySelector('ef-multi-select-dropdown[placeholder="Todos"]')).toBeTruthy();
      });

      it('default: record state Activos and no financial state; selecting a financial state never changes the record state', () => {
        const fixture = configure({ expenses: [] });
        const form = fixture.componentInstance.filterForm;

        expect(form.controls.recordState.value).toBe('ACTIVE');
        expect(form.controls.financialStateIds.value).toEqual([]);
        form.controls.financialStateIds.setValue([4]);
        fixture.componentInstance.applyFilters();

        expect(lastArgs(fixture)[1]).toEqual(jasmine.objectContaining({ financialStates: ['NO_ACTIVE_OBLIGATION'], recordState: 'ACTIVE', page: 0 }));
        expect(form.controls.recordState.value).toBe('ACTIVE');
      });

      it('sends multiple financial states (SETTLED+NO_ACTIVE_OBLIGATION, PENDING+SETTLED) in the order of the options', () => {
        const fixture = configure({ expenses: [] });
        const form = fixture.componentInstance.filterForm;

        form.controls.financialStateIds.setValue([4, 3]);
        fixture.componentInstance.applyFilters();
        expect((lastArgs(fixture)[1] as { financialStates: string[] }).financialStates).toEqual(['NO_ACTIVE_OBLIGATION', 'SETTLED']);

        form.controls.financialStateIds.setValue([1, 3]);
        fixture.componentInstance.applyFilters();
        expect((lastArgs(fixture)[1] as { financialStates: string[] }).financialStates).toEqual(['PENDING', 'SETTLED']);
      });

      it('combines financial states with each record state without altering either', () => {
        const fixture = configure({ expenses: [] });
        const form = fixture.componentInstance.filterForm;

        for (const recordState of ['ACTIVE', 'CANCELLED', 'ALL'] as const) {
          form.patchValue({ financialStateIds: [3, 4], recordState });
          fixture.componentInstance.applyFilters();

          expect(lastArgs(fixture)[1]).toEqual(jasmine.objectContaining({ financialStates: ['SETTLED', 'NO_ACTIVE_OBLIGATION'], recordState }));
          expect(form.controls.financialStateIds.value).toEqual([3, 4]);
          expect(form.controls.recordState.value).toBe(recordState);
        }
      });

      const noteCase = (financialStates: string[], recordState: string) =>
        note(configure({ expenses: [], persistedFilters: { ...basePersisted, financialStates, recordState } }));

      it('shows the note with NO_ACTIVE_OBLIGATION applied and record state Activos, without changing any filter', () => {
        const fixture = configure({ expenses: [], persistedFilters: { ...basePersisted, financialStates: ['NO_ACTIVE_OBLIGATION', 'SETTLED'], recordState: 'ACTIVE' } });

        expect(note(fixture)?.textContent).toContain('Las compras cuyo gasto está cancelado solo aparecen si el estado del registro es Cancelados o Todos');
        expect(fixture.componentInstance.filterForm.controls.recordState.value).toBe('ACTIVE');
        expect(fixture.componentInstance.filterForm.controls.financialStateIds.value).toEqual([4, 3]);
      });

      it('hides the note when the record state is Cancelados', () => {
        expect(noteCase(['NO_ACTIVE_OBLIGATION'], 'CANCELLED')).toBeNull();
      });

      it('hides the note when the record state is Todos', () => {
        expect(noteCase(['NO_ACTIVE_OBLIGATION'], 'ALL')).toBeNull();
      });

      it('hides the note when NO_ACTIVE_OBLIGATION is not selected', () => {
        expect(noteCase(['SETTLED'], 'ACTIVE')).toBeNull();
      });

      it('restores persisted record state and financial states into the form', () => {
        const fixture = configure({ persistedFilters: { ...basePersisted, financialStates: ['REQUIRES_REVIEW', 'PENDING'], recordState: 'ALL' } });

        expect(fixture.componentInstance.filterForm.controls.financialStateIds.value).toEqual([5, 1]);
        expect(fixture.componentInstance.filterForm.controls.recordState.value).toBe('ALL');
      });

      it('«Limpiar filtros» resets everything (record state Activos, no financial states) and reloads with the historic behaviour', () => {
        const fixture = configure({ expenses: [] });
        const store = TestBed.inject(ExpensesStore) as jasmine.SpyObj<ExpensesStore>;
        const form = fixture.componentInstance.filterForm;
        form.patchValue({ financialStateIds: [3], recordState: 'ALL', search: 'x' });
        store.clearPersistedFilters.and.returnValue({ ...basePersisted } as never);

        fixture.componentInstance.clearFilters();

        expect(store.clearPersistedFilters).toHaveBeenCalledWith(1);
        expect(form.controls.recordState.value).toBe('ACTIVE');
        expect(form.controls.financialStateIds.value).toEqual([]);
        expect(form.controls.search.value).toBe('');
        expect(store.loadExpenses.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ recordState: 'ACTIVE', financialStates: null }));
      });

      it('removing the filters (empty selection, Activos) sends the historic query again', () => {
        const fixture = configure({ expenses: [] });
        const form = fixture.componentInstance.filterForm;
        form.patchValue({ financialStateIds: [2], recordState: 'CANCELLED' });
        fixture.componentInstance.applyFilters();
        form.patchValue({ financialStateIds: [], recordState: 'ACTIVE' });
        fixture.componentInstance.applyFilters();

        expect(lastArgs(fixture)[1]).toEqual(jasmine.objectContaining({ financialStates: null, recordState: 'ACTIVE' }));
      });

      it('changing page size or page keeps the active filters (the store merges them; the page only sends size/page)', () => {
        const fixture = configure({ expenses: [], pagination: { page: 0, size: 10, totalElements: 30, totalPages: 3 } });
        fixture.componentInstance.changePageSize('20');

        expect(lastArgs(fixture)[1]).toEqual({ size: 20, page: 0 });
        fixture.componentInstance.goToNextPage();
        expect(lastArgs(fixture)[1]).toEqual(jasmine.objectContaining({ page: 1 }));
        expect(Object.keys(lastArgs(fixture)[1] as object)).not.toContain('financialStates');
      });
    });

    it('shows REQUIRES_REVIEW responses (synthetic) without inventing values', () => {
      const fixture = configure({ expenses: [installment(1, 'REQUIRES_REVIEW', debtInfo(1, 2, { consistent: false })), installment(2, 'REQUIRES_REVIEW', null)] });

      expect(card(fixture, 0).querySelector('.review-warning')).toBeTruthy();
      expect(card(fixture, 0).textContent).not.toContain('Capital pendiente');
      expect(card(fixture, 1).querySelector('.review-warning')).toBeTruthy();
    });
  });
});
