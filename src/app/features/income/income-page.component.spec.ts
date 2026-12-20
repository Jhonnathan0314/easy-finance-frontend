import { DialogService } from '../../shared/dialog/dialog.service';
import { WritableSignal, signal } from '@angular/core';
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
import { PeriodConfigResponseDto } from '../../shared/models';
import { PeriodsApiService } from '../../core/periods/periods-api.service';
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
      periodConfig?: PeriodConfigResponseDto;
      bulkResult?: unknown;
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
        { provide: PeriodsApiService, useValue: { getPeriodConfig: () => of(options.periodConfig ?? null) } },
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
            assignPeriod: jasmine.createSpy('assignPeriod').and.returnValue(of(incomes)),
            assignPeriods: jasmine.createSpy('assignPeriods').and.returnValue(
              of(options.bulkResult ?? { updated: 2, totalAmount: 5000000, byPeriod: [{ year: 2027, month: 1, count: 2, totalAmount: 5000000 }] })
            ),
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
      basis: 'ASSIGNED',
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
      basis: 'ASSIGNED',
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
      const fixture = configure({ persistedFilters: { ...defaultFilters, year: 2026, month: 12, periodType: 'FINANCIAL_CYCLE' } });

      expect(fixture.componentInstance.periodSelection()).toEqual(jasmine.objectContaining({ periodType: 'FINANCIAL_CYCLE', year: 2026, month: 12 }));
    });

    it('reads a preference persisted with the retired RETROSPECTIVE_CYCLE as the account cycle (CICLOS-01 F3)', () => {
      const fixture = configure({
        persistedFilters: { ...defaultFilters, year: 2026, month: 12, periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 18 }
      });

      expect(fixture.componentInstance.periodSelection()).toEqual(jasmine.objectContaining({ periodType: 'FINANCIAL_CYCLE', year: 2026, month: 12 }));
    });
  });
  describe('financial period (CICLOS-01 F1)', () => {
    const cycle = (cycleStartDay: number): PeriodConfigResponseDto => ({
      mode: 'FINANCIAL_CYCLE',
      configs: [{ cycleStartDay, effectiveYear: 2026, effectiveMonth: 1 }]
    } as PeriodConfigResponseDto);
    const withPeriod = (id: number, source: 'AUTO' | 'EXPLICIT', label: { year: number; month: number }, suggested = { year: 2026, month: 5 }, extra: Partial<IncomeResponseDto> = {}): IncomeResponseDto => ({
      ...income,
      id,
      description: `Ingreso ${id}`,
      receivedDate: '2026-05-12',
      financialPeriod: { ...label, source, windowStart: '2026-05-01', windowEnd: '2026-05-31' },
      suggestedPeriod: suggested,
      ...extra
    });
    const optionTexts = (root: HTMLElement) =>
      Array.from(root.querySelectorAll<HTMLOptionElement>('[data-testid="income-period-select"] option')).map((o) => o.textContent?.trim() ?? '');
    const storeOf = () => TestBed.inject(IncomeStore) as jasmine.SpyObj<IncomeStore>;

    it('labels the date as reception date and offers automatic period by default (calendar)', () => {
      const fixture = configure();
      fixture.componentInstance.startCreateIncome();
      fixture.componentInstance.incomeForm.patchValue({ incomeDate: '2026-05-12' });
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      expect(root.textContent).toContain('Fecha de recepción');
      expect(root.textContent).toContain('Cuándo entró el dinero.');
      const options = optionTexts(root);
      expect(options[0]).toBe('Automático · Junio 2026 (1 jun – 30 jun)');
      expect(options.length).toBe(8);
      expect(options[1]).toContain('Abril 2026');
      expect(options[3]).toBe('Fijar · Junio 2026 (1 jun – 30 jun)');
      expect(options[6]).toContain('Septiembre 2026');
      expect(options[7]).toBe('Otro período…');
      expect(root.querySelector('[data-testid="income-period-note"]')).toBeNull();
    });

    it('lets the suggested period be fixed as an explicit assignment and any other period be picked with the shared selector', () => {
      const fixture = configure();
      fixture.componentInstance.startCreateIncome();
      fixture.componentInstance.incomeForm.patchValue({ incomeDate: '2026-05-12' });
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const select = root.querySelector<HTMLSelectElement>('[data-testid="income-period-select"]') as HTMLSelectElement;
      const choose = (text: string) => {
        select.value = Array.from(select.options).find((o) => o.textContent?.includes(text))?.value as string;
        select.dispatchEvent(new Event('change'));
        fixture.detectChanges();
      };

      choose('Fijar · Junio 2026');
      expect(fixture.componentInstance.formPeriodKey()).toBe('2026-6');

      expect(root.querySelector('ef-income-period-select ef-period-selector')).toBeNull();
      choose('Otro período');
      expect(root.querySelector('ef-income-period-select ef-period-selector')).not.toBeNull();
      const year = root.querySelector<HTMLSelectElement>('ef-income-period-select ef-period-selector select[id$="-year"]') as HTMLSelectElement;
      year.value = '2028';
      year.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      const month = root.querySelector<HTMLSelectElement>('ef-income-period-select ef-period-selector select[id$="-month"]') as HTMLSelectElement;
      month.value = '3';
      month.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      expect(fixture.componentInstance.formPeriodKey()).toBe('2028-3');
      expect(select.value).toBe('OTHER');
      expect(root.querySelector('[data-testid="income-period-note"]')).not.toBeNull();
    });

    it('recalculates the automatic period when the date changes with cycle start day 15', () => {
      const fixture = configure({ periodConfig: cycle(15) });
      fixture.componentInstance.startCreateIncome();
      fixture.componentInstance.incomeForm.patchValue({ incomeDate: '2026-04-30' });
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      expect(optionTexts(root)[0]).toBe('Automático · Mayo 2026 (15 abr – 14 may)');

      fixture.componentInstance.incomeForm.patchValue({ incomeDate: '2026-05-20' });
      fixture.detectChanges();

      expect(optionTexts(root)[0]).toBe('Automático · Junio 2026 (15 may – 14 jun)');
    });

    it('keeps the preview at month + 1 for the 14th and 15th of the cycle account and December rollover', () => {
      const fixture = configure({ periodConfig: cycle(15) });
      fixture.componentInstance.startCreateIncome();
      const root = fixture.nativeElement as HTMLElement;

      for (const date of ['2026-12-14', '2026-12-15']) {
        fixture.componentInstance.incomeForm.patchValue({ incomeDate: date });
        fixture.detectChanges();
        expect(optionTexts(root)[0]).toBe('Automático · Enero 2027 (15 dic – 14 ene)');
      }
    });

    it('prefers the backend suggestedPeriod while editing an income with its saved date', () => {
      const saved = withPeriod(1, 'AUTO', { year: 2026, month: 6 }, { year: 2026, month: 6 });
      const fixture = configure({ incomes: [saved] });
      fixture.componentInstance.startEditIncome(saved);
      fixture.detectChanges();
      expect(optionTexts(fixture.nativeElement as HTMLElement)[0]).toContain('Junio 2026');

      fixture.componentInstance.incomeForm.patchValue({ incomeDate: '2026-08-03' });
      fixture.detectChanges();
      expect(optionTexts(fixture.nativeElement as HTMLElement)[0]).toContain('Septiembre 2026');
    });

    it('does not send financialPeriod when creating with automatic period', () => {
      const fixture = configure();
      const component = fixture.componentInstance;
      component.startCreateIncome();
      component.incomeForm.patchValue({ categoryId: 1, description: 'Bonus', amount: 1000, incomeDate: '2026-05-12' });
      component.saveIncome();

      const request = storeOf().createIncome.calls.mostRecent().args[1] as unknown as Record<string, unknown>;
      expect('financialPeriod' in request).toBeFalse();
    });

    it('sends an explicit period on create and shows the cash note when it differs from the automatic one', () => {
      const fixture = configure();
      const component = fixture.componentInstance;
      component.startCreateIncome();
      component.incomeForm.patchValue({ categoryId: 1, description: 'Bonus', amount: 1000, incomeDate: '2026-12-30' });
      fixture.detectChanges();
      const select = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="income-period-select"]') as HTMLSelectElement;
      expect(optionTexts(fixture.nativeElement as HTMLElement)[0]).toContain('Enero 2027');
      select.value = '2027-2';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      expect(component.formPeriodKey()).toBe('2027-2');
      expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="income-period-note"]')?.textContent).toContain(
        'El dinero se registra el 30/12/2026 en caja; el período solo afecta al análisis presupuestario.'
      );

      component.saveIncome();

      expect(storeOf().createIncome).toHaveBeenCalledWith(1, jasmine.objectContaining({
        incomeDate: '2026-12-30',
        financialPeriod: { mode: 'EXPLICIT', year: 2027, month: 2 }
      }));
    });

    it('preloads the explicit period on edit and sends it back on update', () => {
      const explicit = withPeriod(1, 'EXPLICIT', { year: 2026, month: 7 });
      const fixture = configure({ incomes: [explicit] });
      const component = fixture.componentInstance;
      component.startEditIncome(explicit);
      fixture.detectChanges();

      expect(component.formPeriodKey()).toBe('2026-7');
      expect(((fixture.nativeElement as HTMLElement).querySelector('[data-testid="income-period-select"]') as HTMLSelectElement).value).toBe('2026-7');

      component.saveIncome();

      expect(storeOf().updateIncome).toHaveBeenCalledWith(1, 1, jasmine.objectContaining({ financialPeriod: { mode: 'EXPLICIT', year: 2026, month: 7 } }));
    });

    it('clears the assignment on update with AUTO and always sends the chosen mode', () => {
      const explicit = withPeriod(1, 'EXPLICIT', { year: 2026, month: 7 });
      const fixture = configure({ incomes: [explicit] });
      const component = fixture.componentInstance;
      component.startEditIncome(explicit);
      component.formPeriodKey.set('AUTO');
      component.saveIncome();

      expect(storeOf().updateIncome.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ financialPeriod: { mode: 'AUTO' } }));

      const auto = withPeriod(1, 'AUTO', { year: 2026, month: 5 });
      component.startEditIncome(auto);
      component.saveIncome();

      expect(storeOf().updateIncome.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ financialPeriod: { mode: 'AUTO' } }));
    });

    it('shows the period as a neutral line (no «adelantado»/«atrasado» chips or warning style), «(automático)» only when automatic', () => {
      const fixture = configure({
        incomes: [
          withPeriod(1, 'EXPLICIT', { year: 2027, month: 1 }, { year: 2026, month: 12 }),
          withPeriod(2, 'EXPLICIT', { year: 2026, month: 3 }, { year: 2026, month: 5 }),
          withPeriod(3, 'AUTO', { year: 2026, month: 5 }),
          withPeriod(4, 'EXPLICIT', { year: 2026, month: 5 }, { year: 2026, month: 5 })
        ]
      });
      const root = fixture.nativeElement as HTMLElement;
      const lines = Array.from(root.querySelectorAll('[data-testid="income-period-line"]')).map((l) => l.textContent?.trim());

      expect(lines).toEqual(['Período: Ene 2027', 'Período: Mar 2026', 'Período: May 2026 (automático)', 'Período: May 2026']);
      expect(root.querySelector('[data-testid="income-period-chip"], .period-line .ef-badge')).toBeNull();
      expect(root.textContent).not.toMatch(/adelantad|atrasad/);
    });

    it('sends basis RECEIVED from the "Ver por" filter and defaults to ASSIGNED', () => {
      const fixture = configure();
      const component = fixture.componentInstance;
      component.applyFilters();

      expect(storeOf().loadIncomes.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ basis: 'ASSIGNED' }));

      component.filterForm.patchValue({ basis: 'RECEIVED' });
      component.applyFilters();

      expect(storeOf().loadIncomes.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ basis: 'RECEIVED' }));
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Ver por');
    });

    it('changes the period of one income from the row action', () => {
      const fixture = configure({ incomes: [withPeriod(1, 'AUTO', { year: 2026, month: 5 })] });
      const root = fixture.nativeElement as HTMLElement;
      (root.querySelector('[data-testid="income-change-period"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(root.querySelector('[data-testid="income-period-panel"]')).not.toBeNull();

      fixture.componentInstance.panelKey.set('2026-8');
      const apply = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-testid="income-period-panel"] button')).find((b) => b.textContent?.includes('Aplicar período'));
      apply?.click();

      expect(storeOf().assignPeriod).toHaveBeenCalledWith(1, 1, { mode: 'EXPLICIT', year: 2026, month: 8 });
      fixture.detectChanges();
      expect(root.querySelector('[data-testid="income-period-panel"]')).toBeNull();
    });

    it('selects a page, shows count and total, and assigns the period in bulk with a per-period summary', () => {
      const rows = [withPeriod(1, 'AUTO', { year: 2026, month: 5 }, undefined, { amount: 3000000 }), withPeriod(2, 'AUTO', { year: 2026, month: 5 }, undefined, { amount: 2000000 })];
      const fixture = configure({ incomes: rows });
      const root = fixture.nativeElement as HTMLElement;
      (root.querySelector('[data-testid="income-select-page"]') as HTMLInputElement).click();
      fixture.detectChanges();

      expect(fixture.componentInstance.selectedCount()).toBe(2);
      expect(root.querySelector('[data-testid="income-bulk-count"]')?.textContent).toContain('2 seleccionados');
      expect(root.querySelector('[data-testid="income-bulk-count"]')?.textContent).toMatch(/5\.000\.000/);
      expect(root.querySelector('input[aria-label="Seleccionar ingreso Ingreso 1"]')).not.toBeNull();

      (root.querySelector('[data-testid="income-bulk-assign"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      fixture.componentInstance.panelKey.set('2027-1');
      fixture.componentInstance.submitPeriodPanel();
      fixture.detectChanges();

      expect(storeOf().assignPeriods).toHaveBeenCalledWith(1, [1, 2], { mode: 'EXPLICIT', year: 2027, month: 1 });
      expect(fixture.componentInstance.selectedCount()).toBe(0);
      expect(root.querySelector('[data-testid="income-bulk-summary"]')?.textContent).toContain('Ene 2027: 2 ingresos');
    });

    it('does not select more than 200 incomes and explains the limit', () => {
      const rows = Array.from({ length: 201 }, (_, i) => withPeriod(i + 1, 'AUTO', { year: 2026, month: 5 }));
      const fixture = configure({ incomes: rows });
      const component = fixture.componentInstance;
      component.togglePage();
      fixture.detectChanges();

      expect(component.selectedCount()).toBe(200);
      expect(component.limitMessage()).toContain('máximo de 200');
      expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="income-bulk-limit"]')).not.toBeNull();

      component.toggleRow(rows[200], true);

      expect(component.selectedCount()).toBe(200);

      component.startBulkAssign();
      component.panelKey.set('2027-1');
      component.submitPeriodPanel();

      expect(storeOf().assignPeriods).toHaveBeenCalledTimes(1);
      expect((storeOf().assignPeriods.calls.mostRecent().args[1] as number[]).length).toBe(200);
    });

    it('does not offer row selection for incomes the user cannot modify', () => {
      const fixture = configure({ role: 'ACCOUNT_MEMBER', incomes: [{ ...income, participantId: 99 }] });

      expect(fixture.nativeElement.querySelector('[data-testid="income-bulk-bar"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('.row-check')).toBeNull();
    });

    it('shows the API error inside the period panel', () => {
      const fixture = configure({ incomes: [withPeriod(1, 'AUTO', { year: 2026, month: 5 })] });
      fixture.componentInstance.startChangePeriod(withPeriod(1, 'AUTO', { year: 2026, month: 5 }));
      (storeOf().error as unknown as WritableSignal<{ code: string; message: string } | null>).set({ code: 'INCOME_PERIOD_INVALID', message: 'x' });
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[data-testid="income-period-error"]')?.textContent).toContain('El período elegido no es válido');
    });
  });
});
