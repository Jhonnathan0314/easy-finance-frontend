import { DialogService } from '../../shared/dialog/dialog.service';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { LiquidityApiService } from '../../core/liquidity/liquidity-api.service';
import { FinancialAccountView } from '../../core/liquidity/liquidity.models';
import { IncomeFilters, IncomeStore } from '../../core/income/income.store';
import { AccountStore } from '../../core/state/account.store';
import { AccountMemberResponseDto, AccountResponseDto, CategoryResponseDto, IncomeResponseDto } from '../../shared/models';
import { IncomePageComponent } from './income-page.component';

describe('IncomePageComponent', () => {
  const category: CategoryResponseDto = {
    id: 1,
    accountId: 1,
    name: 'Salary',
    description: null,
    type: 'INCOME',
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: ''
  };
  const income: IncomeResponseDto = {
    id: 1,
    accountId: 1,
    categoryId: 1,
    participantId: 7,
    description: 'Salary May',
    amount: 3000000,
    currency: 'COP',
    incomeDate: '2026-05-12',
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: ''
  };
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
  const defaultFilters: IncomeFilters = {
    year: null,
    month: null,
    from: null,
    to: null,
    search: null,
    categoryIds: null,
    participantId: null,
    status: 'ACTIVE' as const,
    page: 0,
    size: 20,
    sort: 'incomeDate,desc'
  };

  function configure(
    options: {
      role?: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER';
      archived?: boolean;
      incomes?: IncomeResponseDto[];
      categories?: boolean;
      userParticipantId?: number;
      error?: { code: string; message: string };
      persistedFilters?: IncomeFilters;
      pagination?: { page: number; size: number; totalElements: number; totalPages: number };
      members?: AccountMemberResponseDto[];
      destinations?: FinancialAccountView[];
    } = {}
  ): ComponentFixture<IncomePageComponent> {
    const account: AccountResponseDto = {
      id: 1,
      name: 'Casa',
      description: null,
      status: options.archived ? 'ARCHIVED' : 'ACTIVE',
      currentUserRole: options.role ?? 'ACCOUNT_ADMIN',
      createdAt: '',
      updatedAt: ''
    };
    const incomes = options.incomes ?? [income];
    const hasCategories = options.categories ?? true;

    TestBed.configureTestingModule({
      imports: [IncomePageComponent],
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
            selectedAccountArchived: signal(options.archived ?? false)
          }
        },
        {
          provide: LiquidityApiService,
          useValue: { listFinancialAccounts: jasmine.createSpy('listFinancialAccounts').and.returnValue(of(options.destinations ?? [])) }
        },
        {
          provide: CatalogsApiService,
          useValue: {
            listCategories: jasmine.createSpy('listCategories').and.returnValue(
              of({ content: hasCategories ? [category] : [], page: 0, size: 20, totalElements: hasCategories ? 1 : 0, totalPages: 1 })
            )
          }
        },
        {
          provide: IncomeStore,
          useValue: {
            incomes: signal(incomes),
            selectedIncome: signal(null),
            isLoading: signal(false),
            isSaving: signal(false),
            error: signal(options.error ?? null),
            filters: signal(options.persistedFilters ?? defaultFilters),
            pagination: signal(options.pagination ?? { page: 0, size: 20, totalElements: incomes.length, totalPages: incomes.length ? 1 : 0 }),
            loadPersistedFilters: jasmine.createSpy('loadPersistedFilters').and.returnValue(options.persistedFilters ?? defaultFilters),
            clearPersistedFilters: jasmine.createSpy('clearPersistedFilters').and.returnValue(defaultFilters),
            loadIncomes: jasmine.createSpy('loadIncomes').and.returnValue(of(incomes)),
            createIncome: jasmine.createSpy('createIncome').and.returnValue(of(incomes)),
            updateIncome: jasmine.createSpy('updateIncome').and.returnValue(of(incomes)),
            duplicateIncome: jasmine.createSpy('duplicateIncome').and.returnValue(of({ ...income, id: 2, incomeDate: '2026-06-12' })),
            cancelIncome: jasmine.createSpy('cancelIncome').and.returnValue(of([])),
            getIncome: jasmine.createSpy('getIncome').and.returnValue(of(income))
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(IncomePageComponent);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('validates required fields and minimum amount', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startCreateIncome();
    component.incomeForm.patchValue({ categoryId: 0, description: '', amount: 0, incomeDate: '' });

    expect(component.incomeForm.valid).toBeFalse();
    expect(component.incomeForm.controls.categoryId.hasError('min')).toBeTrue();
    expect(component.incomeForm.controls.description.hasError('required')).toBeTrue();
    expect(component.incomeForm.controls.amount.hasError('min')).toBeTrue();
  });

  it('hides edit and cancel for member viewing another participant income', () => {
    const fixture = configure({ role: 'ACCOUNT_MEMBER', incomes: [{ ...income, participantId: 99 }] });

    expect(fixture.nativeElement.textContent).not.toContain('Editar');
    expect(fixture.nativeElement.textContent).not.toContain('Duplicar');
    expect(fixture.nativeElement.textContent).not.toContain('Cancelar');
  });

  it('does not render redundant detail action because cards already show the income data', () => {
    const fixture = configure();
    const text = fixture.nativeElement.textContent;

    expect(text).toContain('Salary May');
    expect(text).toContain('12/05/2026');
    expect(text).toContain('Salary');
    expect(text).toContain('Participante 7');
    expect(text).not.toContain('Detalle');
  });

  it('does not render status badge/text in income cards', () => {
    const fixture = configure();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.income-card .badges')).toBeNull();
    expect(root.textContent).not.toContain('Activo');
    expect(root.textContent).not.toContain('Cancelado');
  });

  it('does not render status badge/text in income detail panel', () => {
    const fixture = configure();
    fixture.componentInstance.selectedDetail.set(income);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const detail = root.querySelector('.detail-panel') as HTMLElement;

    expect(detail.querySelector('.badges')).toBeNull();
    expect(detail.textContent).not.toContain('Activo');
    expect(detail.textContent).not.toContain('Cancelado');
  });

  it('blocks write actions for archived accounts', () => {
    const fixture = configure({ archived: true });

    expect(fixture.nativeElement.textContent).toContain('La cuenta está archivada');
    expect(fixture.nativeElement.textContent).not.toContain('Crear ingreso');
    expect(fixture.nativeElement.textContent).not.toContain('Duplicar');
  });

  it('shows duplicate action for admin and owner', () => {
    const adminFixture = configure({ role: 'ACCOUNT_ADMIN', userParticipantId: 99 });

    expect(adminFixture.nativeElement.textContent).toContain('Duplicar');

    TestBed.resetTestingModule();

    const ownerFixture = configure({ role: 'ACCOUNT_MEMBER', userParticipantId: 7 });

    expect(ownerFixture.nativeElement.textContent).toContain('Duplicar');
  });

  it('does not allow create when income categories are missing', () => {
    const fixture = configure({ categories: false });

    expect(fixture.componentInstance.hasRequiredCatalogs()).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Necesitas al menos una categoría de ingreso activa');
  });

  it('creates income through the store', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    component.startCreateIncome();
    component.incomeForm.patchValue({ categoryId: 1, description: 'Bonus', amount: 100000, incomeDate: '2026-05-12' });
    component.saveIncome();

    expect(store.createIncome).toHaveBeenCalledWith(1, {
      categoryId: 1,
      description: 'Bonus',
      amount: 100000,
      incomeDate: '2026-05-12',
      participantId: 7,
      financialAccountId: null
    });
  });

  describe('destination account (EF-08)', () => {
    const liquid = (id: number, name: string, accountClass: 'LIQUID' | 'LIABILITY' = 'LIQUID', ownerParticipantId: number | null = 7, status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE'): FinancialAccountView => ({
      id, accountId: 1, name, kind: accountClass === 'LIQUID' ? 'BANK_ACCOUNT' : 'CREDIT_CARD', accountClass, ownerParticipantId, status, createdAt: '', updatedAt: ''
    });
    const select = (fixture: ComponentFixture<IncomePageComponent>) => fixture.nativeElement.querySelector('[data-testid="income-destination"]') as HTMLSelectElement | null;

    it('hides the selector when there are no liquid accounts (module not configured)', () => {
      const fixture = configure({ destinations: [] });
      fixture.componentInstance.startCreateIncome();
      fixture.detectChanges();
      expect(select(fixture)).toBeNull();
    });

    it('requests the accounts through the liquidity store and offers only ACTIVE liquid ones (never cards)', () => {
      const fixture = configure({ destinations: [liquid(11, 'Bancolombia'), liquid(13, 'Visa', 'LIABILITY'), liquid(14, 'Vieja', 'LIQUID', 7, 'INACTIVE')] });
      const api = TestBed.inject(LiquidityApiService) as jasmine.SpyObj<LiquidityApiService>;
      fixture.componentInstance.startCreateIncome();
      fixture.detectChanges();
      expect(api.listFinancialAccounts).toHaveBeenCalledWith(1);
      const labels = Array.from(select(fixture)!.options).map((o) => o.textContent?.trim());
      expect(labels).toEqual(['Sin cuenta asignada', 'Bancolombia']);
      expect(fixture.nativeElement.querySelector('[data-testid="income-destination-hint"]').textContent).toContain('no se reinterpretan');
    });

    it('sends the chosen financialAccountId when creating and null when left empty', () => {
      const fixture = configure({ destinations: [liquid(11, 'Bancolombia')] });
      const component = fixture.componentInstance;
      const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;
      component.startCreateIncome();
      component.incomeForm.patchValue({ categoryId: 1, description: 'Bonus', amount: 100000, incomeDate: '2026-12-20', financialAccountId: '11' });
      component.saveIncome();
      expect(store.createIncome).toHaveBeenCalledWith(1, jasmine.objectContaining({ financialAccountId: 11 }));
    });

    const mixed = () => [liquid(11, 'Mía', 'LIQUID', 9), liquid(12, 'Hogar', 'LIQUID', null), liquid(13, 'De otro', 'LIQUID', 7)];
    const labels = (fixture: ComponentFixture<IncomePageComponent>) => Array.from(select(fixture)!.options).map((o) => o.textContent?.trim());

    it('ADMIN sees every active liquid account (own, shared and other owners)', () => {
      const fixture = configure({ role: 'ACCOUNT_ADMIN', destinations: mixed() });
      fixture.componentInstance.startCreateIncome();
      fixture.detectChanges();
      expect(labels(fixture)).toEqual(['Sin cuenta asignada', 'Mía', 'Hogar', 'De otro']);
    });

    it('MEMBER sees only liquid accounts owned by their own participant (no household, no other owners)', () => {
      const fixture = configure({ role: 'ACCOUNT_MEMBER', userParticipantId: 9, destinations: mixed() });
      fixture.componentInstance.startCreateIncome();
      fixture.detectChanges();
      expect(labels(fixture)).toEqual(['Sin cuenta asignada', 'Mía']);
    });

    it('MEMBER with no permitted accounts gets no selector', () => {
      const fixture = configure({ role: 'ACCOUNT_MEMBER', userParticipantId: 9, destinations: [liquid(12, 'Hogar', 'LIQUID', null), liquid(13, 'De otro', 'LIQUID', 7)] });
      fixture.componentInstance.startCreateIncome();
      fixture.detectChanges();
      expect(select(fixture)).toBeNull();
    });

    it('editing keeps an allowed destination and sends it', () => {
      const fixture = configure({ role: 'ACCOUNT_ADMIN', destinations: [liquid(11, 'Bancolombia')] });
      const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;
      fixture.componentInstance.startEditIncome({ ...income, financialAccountId: 11 });
      fixture.detectChanges();
      expect(fixture.componentInstance.incomeForm.getRawValue().financialAccountId).toBe('11');
      fixture.componentInstance.saveIncome();
      expect(store.updateIncome).toHaveBeenCalledWith(1, 1, jasmine.objectContaining({ financialAccountId: 11 }));
    });

    it('MEMBER editing an income whose destination is not allowed sees it read-only and it is NOT resent', () => {
      const fixture = configure({ role: 'ACCOUNT_MEMBER', userParticipantId: 9, incomes: [{ ...income, participantId: 9 }], destinations: mixed() });
      const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;
      fixture.componentInstance.startEditIncome({ ...income, participantId: 9, financialAccountId: 13 });
      fixture.detectChanges();
      expect(select(fixture)).toBeNull();
      const locked = fixture.nativeElement.querySelector('[data-testid="income-destination-locked"]') as HTMLElement;
      expect(locked.textContent).toContain('De otro');
      expect(locked.textContent).toContain('Solo lectura');
      fixture.componentInstance.saveIncome();
      const request = store.updateIncome.calls.mostRecent().args[2] as unknown as Record<string, unknown>;
      expect('financialAccountId' in request).toBeFalse();
    });

    it('translates INCOME_DESTINATION_* errors', () => {
      const fixture = configure();
      const text = fixture.componentInstance.friendlyError('INCOME_DESTINATION_BEFORE_OPENING', 'English');
      expect(text).toContain('posterior al saldo de apertura');
      expect(fixture.componentInstance.friendlyError('INCOME_DESTINATION_NOT_LIQUID', 'English')).toContain('efectivo, banco o billetera');
      expect(fixture.componentInstance.friendlyError('INCOME_DESTINATION_NOT_ALLOWED', 'English')).toContain('de las que eres titular');
    });
  });

  it('lets admin assign an active participant when creating income', () => {
    const fixture = configure({ role: 'ACCOUNT_ADMIN' });
    const component = fixture.componentInstance;
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    component.startCreateIncome();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Participante');
    expect(fixture.nativeElement.textContent).toContain('Member (member@example.com)');

    component.incomeForm.patchValue({
      categoryId: 1,
      description: 'Bonus',
      amount: 100000,
      incomeDate: '2026-05-12',
      participantId: '9'
    });
    component.saveIncome();

    expect(store.createIncome).toHaveBeenCalledWith(1, jasmine.objectContaining({ participantId: 9 }));
  });

  it('limits member participant assignment to themselves', () => {
    const fixture = configure({ role: 'ACCOUNT_MEMBER', userParticipantId: 7 });
    const component = fixture.componentInstance;

    expect(component.assignableParticipants().map((item) => item.participantId)).toEqual([7]);
  });

  it('prefills participant when editing income', () => {
    const fixture = configure({ role: 'ACCOUNT_ADMIN' });
    const component = fixture.componentInstance;

    component.startEditIncome({ ...income, participantId: 9 });

    expect(component.incomeForm.getRawValue().participantId).toBe('9');
  });

  it('loads persisted filters on init', () => {
    const fixture = configure({
      persistedFilters: {
        ...defaultFilters,
        from: '2026-05-01',
        to: '2026-05-31',
        search: 'salary',
        year: 2026,
        month: 5,
        categoryIds: [1],
        participantId: 7,
        status: 'CANCELLED'
      }
    });
    const component = fixture.componentInstance;
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    expect(store.loadPersistedFilters).toHaveBeenCalledWith(1);
    expect(component.filterForm.getRawValue()).toEqual({
      search: 'salary',
      year: '2026',
      month: '5',
      from: '2026-05-01',
      to: '2026-05-31',
      categoryIds: [1]
    });
  });

  it('persists filters when applying and clears storage on reset', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    store.loadIncomes.calls.reset();
    component.filterForm.patchValue({
      search: '  salary  ',
      year: '2026',
      month: '5',
      from: '2026-05-01',
      to: '2026-05-31',
      categoryIds: [1]
    });
    component.applyFilters();

    expect(store.loadIncomes).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({ search: 'salary', year: 2026, month: 5, from: '2026-05-01', categoryIds: [1], page: 0 }),
      { persist: true }
    );
    const appliedFilters = store.loadIncomes.calls.mostRecent().args[1] as Record<string, unknown>;
    expect('participantId' in appliedFilters).toBeFalse();
    expect('status' in appliedFilters).toBeFalse();

    store.loadIncomes.calls.reset();
    component.clearFilters();

    expect(store.clearPersistedFilters).toHaveBeenCalledWith(1);
    expect(component.filterForm.getRawValue()).toEqual({
      search: '',
      year: '',
      month: '',
      from: '',
      to: '',
      categoryIds: []
    });
    expect(store.loadIncomes).toHaveBeenCalledWith(1, {
      year: null,
      month: null,
      search: null,
      from: null,
      to: null,
      categoryIds: null,
      page: 0,
      sort: 'incomeDate,desc'
    });
  });

  it('does not render confusing participant or status filter controls', () => {
    const fixture = configure();
    const filters = fixture.nativeElement.querySelector('.filters') as HTMLElement;

    expect(filters.textContent).not.toContain('Participante');
    expect(filters.textContent).not.toContain('Status');
    expect(filters.querySelector('input[formcontrolname="participantId"]')).toBeNull();
    expect(filters.querySelector('select[formcontrolname="status"]')).toBeNull();
  });

  it('renders description search input in filters', () => {
    const fixture = configure();
    const searchInput = fixture.nativeElement.querySelector('input[formcontrolname="search"]') as HTMLInputElement | null;
    // EF-07: año y mes los aporta el selector de período compartido.
    const yearSelect = fixture.nativeElement.querySelector('ef-period-selector select[id$="-year"]') as HTMLSelectElement | null;
    const monthSelect = fixture.nativeElement.querySelector('ef-period-selector select[id$="-month"]') as HTMLSelectElement | null;

    expect(fixture.nativeElement.textContent).toContain('Buscar descripción');
    expect(searchInput?.placeholder).toBe('Buscar ingreso por descripción');
    expect(yearSelect).not.toBeNull();
    expect(monthSelect).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Año');
    expect(fixture.nativeElement.textContent).toContain('Mes');
  });

  it('clears blank search when applying filters', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    store.loadIncomes.calls.reset();
    component.filterForm.patchValue({ search: '   ' });
    component.applyFilters();

    expect(store.loadIncomes).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({ search: null, page: 0 }),
      { persist: true }
    );
  });

  it('filters incomes by year only', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    store.loadIncomes.calls.reset();
    component.filterForm.patchValue({ year: '2026', month: '', search: '', from: '', to: '', categoryIds: [] });
    component.applyFilters();

    expect(component.filterValidationMessage()).toBeNull();
    expect(store.loadIncomes).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({ year: 2026, month: null, page: 0 }),
      { persist: true }
    );
  });

  it('filters incomes by year and month', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    store.loadIncomes.calls.reset();
    component.filterForm.patchValue({ year: '2026', month: '5' });
    component.applyFilters();

    expect(component.filterValidationMessage()).toBeNull();
    expect(store.loadIncomes).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({ year: 2026, month: 5, page: 0 }),
      { persist: true }
    );
  });

  it('requires year when filtering by month', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    store.loadIncomes.calls.reset();
    component.filterForm.patchValue({ year: '', month: '5' });
    component.applyFilters();
    fixture.detectChanges();

    expect(store.loadIncomes).not.toHaveBeenCalled();
    expect(component.filterValidationMessage()).toBe('Selecciona un año para poder filtrar por mes.');
    expect(fixture.nativeElement.textContent).toContain('Selecciona un año para poder filtrar por mes.');
  });

  it('renders pagination metadata and disables previous on first page', () => {
    const fixture = configure({ pagination: { page: 0, size: 20, totalElements: 45, totalPages: 3 } });
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    const previous = buttons.find((button) => button.textContent?.includes('Anterior'));
    const next = buttons.find((button) => button.textContent?.includes('Siguiente'));

    expect(fixture.nativeElement.textContent).toContain('Página 1 de 3');
    expect(fixture.nativeElement.textContent).toContain('45 registros');
    expect(previous?.disabled).toBeTrue();
    expect(next?.disabled).toBeFalse();
  });

  it('renders pagination controls above and below the income list', () => {
    const fixture = configure({ pagination: { page: 1, size: 20, totalElements: 45, totalPages: 3 } });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('nav[aria-label="Paginacion superior de ingresos"]')).toBeTruthy();
    expect(root.querySelector('nav[aria-label="Paginacion inferior de ingresos"]')).toBeTruthy();
    expect(root.querySelectorAll('.pagination-actions').length).toBe(2);
    expect(root.textContent).toContain('Tamaño página');
  });

  it('renders page size selector with the current size selected', () => {
    const fixture = configure({ pagination: { page: 0, size: 50, totalElements: 75, totalPages: 2 } });
    const sizeSelect = fixture.nativeElement.querySelector(
      'nav[aria-label="Paginacion superior de ingresos"] select'
    ) as HTMLSelectElement | null;

    expect(Array.from(sizeSelect?.options ?? []).map((option) => option.value)).toEqual(['10', '20', '50', '100']);
    expect(sizeSelect?.value).toBe('50');
  });

  it('changes page size from the first page while keeping current filters in the store', () => {
    const fixture = configure({
      pagination: { page: 2, size: 20, totalElements: 80, totalPages: 4 },
      persistedFilters: {
        ...defaultFilters,
        from: '2026-05-01',
        to: '2026-05-31',
        search: 'salary',
        categoryIds: [1],
        page: 2,
        size: 20,
        sort: 'incomeDate,asc'
      }
    });
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    store.loadIncomes.calls.reset();
    fixture.componentInstance.changePageSize('50');

    expect(store.loadIncomes).toHaveBeenCalledWith(1, { size: 50, page: 0 });
  });

  it('keeps page size when applying filters and resets it when clearing filters', () => {
    const fixture = configure({ pagination: { page: 2, size: 50, totalElements: 80, totalPages: 2 } });
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    store.loadIncomes.calls.reset();
    fixture.componentInstance.applyFilters();

    expect(store.loadIncomes).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({ page: 0 }),
      { persist: true }
    );
    expect(store.loadIncomes.calls.mostRecent().args[1]).not.toEqual(jasmine.objectContaining({ size: 20 }));

    store.loadIncomes.calls.reset();
    fixture.componentInstance.clearFilters();

    expect(store.loadIncomes).toHaveBeenCalledWith(1, jasmine.objectContaining({ page: 0, sort: 'incomeDate,desc' }));
    expect(store.loadIncomes.calls.mostRecent().args[1]).not.toEqual(jasmine.objectContaining({ participantId: jasmine.anything() }));
    expect(store.loadIncomes.calls.mostRecent().args[1]).not.toEqual(jasmine.objectContaining({ status: jasmine.anything() }));
  });

  it('loads previous and next pages while keeping current filters in the store', () => {
    const fixture = configure({ pagination: { page: 1, size: 20, totalElements: 45, totalPages: 3 } });
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    store.loadIncomes.calls.reset();
    fixture.componentInstance.goToPreviousPage();

    expect(store.loadIncomes).toHaveBeenCalledWith(1, { page: 0 });

    store.loadIncomes.calls.reset();
    fixture.componentInstance.goToNextPage();

    expect(store.loadIncomes).toHaveBeenCalledWith(1, { page: 2 });
  });

  it('bottom pagination buttons load pages too', () => {
    const fixture = configure({ pagination: { page: 1, size: 20, totalElements: 45, totalPages: 3 } });
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;
    const bottomButtons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('nav[aria-label="Paginacion inferior de ingresos"] button')
    ) as HTMLButtonElement[];

    store.loadIncomes.calls.reset();
    bottomButtons.find((button) => button.textContent?.includes('Anterior'))?.click();

    expect(store.loadIncomes).toHaveBeenCalledWith(1, { page: 0 });

    store.loadIncomes.calls.reset();
    bottomButtons.find((button) => button.textContent?.includes('Siguiente'))?.click();

    expect(store.loadIncomes).toHaveBeenCalledWith(1, { page: 2 });
  });

  it('disables next on the last page', () => {
    const fixture = configure({ pagination: { page: 2, size: 20, totalElements: 45, totalPages: 3 } });
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    const previous = buttons.find((button) => button.textContent?.includes('Anterior'));
    const next = buttons.find((button) => button.textContent?.includes('Siguiente'));

    expect(previous?.disabled).toBeFalse();
    expect(next?.disabled).toBeTrue();
  });

  it('renders date sort controls with the active order selected', () => {
    const fixture = configure();
    const activeSortButton = fixture.nativeElement.querySelector('.sort-actions button.active') as HTMLButtonElement | null;

    expect(fixture.nativeElement.textContent).toContain('Orden por fecha');
    expect(fixture.nativeElement.textContent).toContain('Fecha ascendente');
    expect(fixture.nativeElement.textContent).toContain('Fecha descendente');
    expect(activeSortButton?.textContent).toContain('Fecha descendente');
    expect(activeSortButton?.getAttribute('aria-pressed')).toBe('true');
  });

  it('changes date sort from the first page while preserving current filters in the store', () => {
    const fixture = configure({
      pagination: { page: 2, size: 20, totalElements: 60, totalPages: 3 },
      persistedFilters: {
        ...defaultFilters,
        from: '2026-05-01',
        search: 'salary',
        categoryIds: [1],
        page: 2,
        sort: 'incomeDate,desc'
      }
    });
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    store.loadIncomes.calls.reset();
    fixture.componentInstance.changeDateSort('incomeDate,asc');

    expect(store.loadIncomes).toHaveBeenCalledWith(1, { sort: 'incomeDate,asc', page: 0 }, { persist: true });
  });

  it('asks for confirmation before cancelling', async () => {
    const fixture = configure();
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    fixture.componentInstance.cancelIncome(income);

    await new Promise((resolve) => setTimeout(resolve));
    expect(TestBed.inject(DialogService).confirm).toHaveBeenCalled();
    expect(store.cancelIncome).toHaveBeenCalledWith(1, 1);
  });

  it('does not cancel when the confirmation dialog is dismissed and ignores repeated clicks in flight', async () => {
    const fixture = configure();
    const dialog = spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(false);
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    fixture.componentInstance.cancelIncome(income);
    await new Promise((resolve) => setTimeout(resolve));
    expect(store.cancelIncome).not.toHaveBeenCalled();

    dialog.and.resolveTo(true);
    store.cancelIncome.and.returnValue(new Subject<never>());
    fixture.componentInstance.cancelIncome(income);
    fixture.componentInstance.cancelIncome(income);
    await new Promise((resolve) => setTimeout(resolve));
    expect(store.cancelIncome).toHaveBeenCalledTimes(1);
  });

  it('does not show edit or cancel for cancelled income', () => {
    const fixture = configure({ incomes: [{ ...income, status: 'CANCELLED' }] });

    expect(fixture.nativeElement.textContent).not.toContain('Editar');
    expect(fixture.nativeElement.textContent).not.toContain('Duplicar');
    expect(fixture.nativeElement.textContent).not.toContain('Cancelar');
  });

  it('prefills duplicate form with next month date', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startDuplicateIncome(income);

    expect(component.duplicateIncomeForm.getRawValue()).toEqual({
      incomeDate: '2026-06-12',
      amount: 3000000,
      description: 'Salary May'
    });
  });

  it('validates duplicate amount when provided', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startDuplicateIncome(income);
    component.duplicateIncomeForm.patchValue({ amount: -1 });

    expect(component.duplicateIncomeForm.valid).toBeFalse();
    expect(component.duplicateIncomeForm.controls.amount.hasError('min')).toBeTrue();
  });

  it('duplicates income through the store', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    component.startDuplicateIncome(income);
    component.duplicateIncomeForm.patchValue({
      incomeDate: '2026-06-30',
      amount: 5200000,
      description: 'Nomina junio'
    });
    component.saveDuplicateIncome();

    expect(store.duplicateIncome).toHaveBeenCalledWith(1, 1, {
      incomeDate: '2026-06-30',
      amount: 5200000,
      description: 'Nomina junio'
    });
    expect(component.successMessage()).toBe('Ingreso duplicado correctamente.');
    expect(component.selectedDetail()?.id).toBe(2);
  });

  it('shows duplicate not allowed error', () => {
    const fixture = configure({
      error: {
        code: 'INCOME_DUPLICATE_NOT_ALLOWED',
        message: 'not allowed'
      }
    });

    expect(fixture.nativeElement.textContent).toContain('No se puede duplicar un ingreso cancelado.');
  });

  it('shows empty state', () => {
    const fixture = configure({ incomes: [] });

    expect(fixture.nativeElement.textContent).toContain('No hay ingresos para los filtros actuales');
  });
  describe('period selector (EF-07)', () => {
    it('keeps the calendar request unchanged (no periodType) when applying filters', () => {
      const fixture = configure();
      const component = fixture.componentInstance;
      const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;
      store.loadIncomes.calls.reset();

      component.onPeriodSelection({ periodType: 'CALENDAR_MONTH', year: 2026, month: 5, cycleStartDay: 15 });
      component.applyFilters();

      const args = store.loadIncomes.calls.mostRecent().args[1] as Record<string, unknown>;
      expect(args['year']).toBe(2026);
      expect(args['month']).toBe(5);
      expect(args['periodType']).toBeUndefined();
    });

    it('sends the retrospective period type with its start day', () => {
      const fixture = configure();
      const component = fixture.componentInstance;
      const store = TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;
      store.loadIncomes.calls.reset();

      component.onPeriodSelection({ periodType: 'RETROSPECTIVE_CYCLE', year: 2026, month: 12, cycleStartDay: 20 });
      component.applyFilters();

      expect(store.loadIncomes).toHaveBeenCalledWith(
        1,
        jasmine.objectContaining({ year: 2026, month: 12, periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 20 }),
        { persist: true }
      );
    });

    it('restores the persisted period type into the selector', () => {
      const fixture = configure({
        persistedFilters: { ...defaultFilters, year: 2026, month: 12, periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 18 }
      });

      expect(fixture.componentInstance.periodSelection()).toEqual({
        periodType: 'RETROSPECTIVE_CYCLE',
        year: 2026,
        month: 12,
        cycleStartDay: 18
      });
    });
  });
});
