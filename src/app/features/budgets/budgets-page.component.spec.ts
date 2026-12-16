import { DialogService } from '../../shared/dialog/dialog.service';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AuthStore } from '../../core/auth/auth.store';
import { BudgetsApiService } from '../../core/budgets/budgets-api.service';
import { BudgetPersistedFilters, BudgetsStore } from '../../core/budgets/budgets.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { PeriodStore } from '../../core/periods/period.store';
import { AccountStore } from '../../core/state/account.store';
import {
  AccountMemberResponseDto,
  AccountResponseDto,
  BudgetDetailResponseDto,
  BudgetResponseDto,
  BudgetSummaryResponseDto,
  CategoryResponseDto,
  SubBudgetForwardApplyResponseDto,
  SubBudgetForwardPlanResponseDto,
  SubBudgetResponseDto
} from '../../shared/models';
import { BudgetsPageComponent } from './budgets-page.component';

describe('BudgetsPageComponent', () => {
  const accountBase: AccountResponseDto = {
    id: 1,
    name: 'Casa',
    description: null,
    status: 'ACTIVE',
    currentUserRole: 'ACCOUNT_ADMIN',
    createdAt: '',
    updatedAt: ''
  };
  const budget: BudgetResponseDto = {
    id: 1,
    accountId: 1,
    year: 2026,
    month: 5,
    name: 'Mayo',
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: ''
  };
  const manualSubBudget: SubBudgetResponseDto = {
    id: 2,
    accountId: 1,
    budgetId: 1,
    categoryId: 3,
    debtId: null,
    name: 'Mercado',
    plannedAmount: 500000,
    plannedCurrency: 'COP',
    spentAmount: 250000,
    spentCurrency: 'COP',
    status: 'ACTIVE',
    sourceType: 'MANUAL',
    createdAt: '',
    updatedAt: ''
  };
  const derivedSubBudget: SubBudgetResponseDto = {
    ...manualSubBudget,
    id: 4,
    name: 'Laptop cuotas',
    sourceType: 'DEBT_DERIVED',
    debtId: 8
  };
  const detail: BudgetDetailResponseDto = {
    budget,
    subBudgets: [manualSubBudget],
    impacts: [
      {
        id: 3,
        accountId: 1,
        budgetId: 1,
        subBudgetId: 4,
        debtId: 8,
        expenseId: 9,
        periodYear: 2026,
        periodMonth: 5,
        expectedAmount: 300000,
        expectedCurrency: 'COP',
        paidAmount: 120000,
        paidCurrency: 'COP',
        status: 'ACTIVE',
        sourceType: 'DEBT_INSTALLMENT',
        createdAt: '',
        updatedAt: ''
      }
    ]
  };
  const summary: BudgetSummaryResponseDto = {
    accountId: 1,
    year: 2026,
    month: 5,
    budgetId: 1,
    expectedAmount: 800000,
    paidAmount: 370000,
    pendingAmount: 430000,
    impactsCount: 1,
    paidImpactsCount: 0,
    activeImpactsCount: 1,
    subBudgetsCount: 1
  };
  const category: CategoryResponseDto = {
    id: 3,
    accountId: 1,
    name: 'Mercado',
    description: null,
    type: 'EXPENSE',
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: ''
  };
  const adminMember: AccountMemberResponseDto = {
    participantId: 7,
    email: 'admin@example.com',
    displayName: 'Admin',
    role: 'ACCOUNT_ADMIN',
    status: 'ACTIVE',
    joinedAt: ''
  };
  const member: AccountMemberResponseDto = {
    participantId: 9,
    email: 'member@example.com',
    displayName: 'Member',
    role: 'ACCOUNT_MEMBER',
    status: 'ACTIVE',
    joinedAt: ''
  };
  const defaultPersistedFilters: BudgetPersistedFilters = {
    selectedYear: 2026,
    selectedMonth: 5,
    year: 2026,
    status: null,
    sort: 'month,desc'
  };

  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;

  function configure(
    options: {
      role?: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER';
      archived?: boolean;
      budgets?: BudgetResponseDto[];
      selectedDetail?: BudgetDetailResponseDto | null;
      categories?: CategoryResponseDto[];
      error?: { code: string; message: string };
      persistedFilters?: BudgetPersistedFilters;
      budgetSummary?: BudgetSummaryResponseDto | null;
      members?: AccountMemberResponseDto[];
      forwardPlan?: SubBudgetForwardPlanResponseDto;
      forwardApplyResponse?: SubBudgetForwardApplyResponseDto;
      consolidatedDetail?: BudgetDetailResponseDto;
      cycleStartDay?: number;
    } = {}
  ): ComponentFixture<BudgetsPageComponent> {
    const account = {
      ...accountBase,
      status: options.archived ? 'ARCHIVED' : 'ACTIVE',
      currentUserRole: options.role ?? 'ACCOUNT_ADMIN'
    };
    const budgets = options.budgets ?? [budget];
    const initialDetail = Object.prototype.hasOwnProperty.call(options, 'selectedDetail') ? options.selectedDetail ?? null : detail;
    const selectedBudgetDetail = signal<BudgetDetailResponseDto | null>(initialDetail);

    TestBed.configureTestingModule({
      imports: [BudgetsPageComponent],
      providers: [
        { provide: AuthStore, useValue: { user: signal({ participantId: 7 }) } },
        {
          provide: AccountStore,
          useValue: {
            selectedAccountId: signal(1),
            selectedAccount: signal(account),
            selectedAccountArchived: signal(options.archived ?? false)
          }
        },
        {
          provide: BudgetsStore,
          useValue: {
            budgets: signal(budgets),
            selectedBudgetDetail,
            budgetSummary: signal(Object.prototype.hasOwnProperty.call(options, 'budgetSummary') ? options.budgetSummary ?? null : summary),
            filters: signal({ year: 2026, status: null, page: 0, size: 20, sort: 'month,desc' }),
            isLoading: signal(false),
            isSaving: signal(false),
            error: signal(options.error ?? null),
            pagination: signal({ page: 0, size: 20, totalElements: budgets.length, totalPages: budgets.length ? 1 : 0 }),
            loadPersistedFilters: jasmine.createSpy('loadPersistedFilters').and.returnValue(options.persistedFilters ?? defaultPersistedFilters),
            clearPersistedFilters: jasmine.createSpy('clearPersistedFilters').and.returnValue(defaultPersistedFilters),
            loadBudgets: jasmine.createSpy('loadBudgets').and.returnValue(of(budgets)),
            getBudgetDetail: jasmine.createSpy('getBudgetDetail').and.callFake(() => of(selectedBudgetDetail())),
            upsertBudget: jasmine.createSpy('upsertBudget').and.callFake(() => of(selectedBudgetDetail())),
            createAnnualBudget: jasmine.createSpy('createAnnualBudget').and.returnValue(of({
              accountId: 1,
              year: 2027,
              createdBudgets: [],
              createdMonthCount: 0,
              reusedMonthCount: 12,
              preservedSubBudgetCount: 12,
              preservedSubBudgetDifferentAmountCount: 12,
              message: 'Planificación anual 2027 lista: 0 meses creados y 12 reutilizados. Se conservaron 12 subpresupuestos existentes; 12 con importe diferente al solicitado; no se modificaron.'
            })),
            duplicateBudget: jasmine.createSpy('duplicateBudget').and.callFake(() => of(selectedBudgetDetail() ?? detail)),
            createSubBudget: jasmine.createSpy('createSubBudget').and.callFake(() => of(selectedBudgetDetail())),
            updateSubBudget: jasmine.createSpy('updateSubBudget').and.callFake(() => of(selectedBudgetDetail())),
            deactivateSubBudget: jasmine.createSpy('deactivateSubBudget').and.callFake(() => of(selectedBudgetDetail())),
            previewSubBudgetForward: jasmine
              .createSpy('previewSubBudgetForward')
              .and.returnValue(of(options.forwardPlan ?? { months: [] })),
            applySubBudgetForward: jasmine
              .createSpy('applySubBudgetForward')
              .and.returnValue(of(options.forwardApplyResponse ?? { months: [] }))
          }
        },
        {
          provide: AccountsApiService,
          useValue: {
            listMembers: jasmine.createSpy('listMembers').and.returnValue(of(options.members ?? [adminMember, member]))
          }
        },
        {
          provide: CatalogsApiService,
          useValue: {
            listCategories: jasmine
              .createSpy('listCategories')
              .and.returnValue(of({ content: options.categories ?? [category], page: 0, size: 20, totalElements: 1, totalPages: 1 }))
          }
        },
        {
          provide: BudgetsApiService,
          useValue: {
            getBudgetDetail: jasmine.createSpy('getBudgetDetail').and.returnValue(of(options.consolidatedDetail ?? detail))
          }
        }
      ]
    });

    if (options.cycleStartDay) {
      (TestBed.inject(PeriodStore) as unknown as { setState(state: object): void }).setState({
        accountId: 1,
        mode: 'FINANCIAL_CYCLE',
        businessDate: null,
        currentPeriod: null,
        configs: [{ cycleStartDay: options.cycleStartDay, effectiveYear: 2027, effectiveMonth: 1 }],
        pendingConfig: null
      });
    }

    const fixture = TestBed.createComponent(BudgetsPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('validates required name and planned amount for sub budgets', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startCreateSubBudget();
    component.subBudgetForm.patchValue({ name: '', plannedAmount: -1 });

    expect(component.subBudgetForm.valid).toBeFalse();
    expect(component.subBudgetForm.controls.name.hasError('required')).toBeTrue();
    expect(component.subBudgetForm.controls.plannedAmount.hasError('min')).toBeTrue();
  });

  it('creates a global sub budget with null participant when no participant is selected', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;

    component.viewMode.set('monthlyDetail');
    component.startCreateSubBudget();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Participante');
    expect(fixture.nativeElement.textContent).toContain('Global');

    component.subBudgetForm.patchValue({
      categoryId: 3,
      name: 'Mercado global',
      plannedAmount: 500000,
      participantId: ''
    });
    component.saveSubBudget();

    expect(store.createSubBudget).toHaveBeenCalledWith(
      1,
      1,
      jasmine.objectContaining({
        categoryId: 3,
        name: 'Mercado global',
        plannedAmount: 500000,
        participantId: null
      })
    );
  });

  it('lets admin assign participant when creating a sub budget', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;

    component.viewMode.set('monthlyDetail');
    component.startCreateSubBudget();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Member (member@example.com)');

    component.subBudgetForm.patchValue({
      categoryId: 3,
      name: 'Mercado Member',
      plannedAmount: 250000,
      participantId: '9'
    });
    component.saveSubBudget();

    expect(store.createSubBudget).toHaveBeenCalledWith(
      1,
      1,
      jasmine.objectContaining({
        participantId: 9
      })
    );
  });

  it('prefills participant when editing a sub budget', () => {
    const subBudgetWithParticipant: SubBudgetResponseDto = { ...manualSubBudget, participantId: 9 };
    const fixture = configure({ selectedDetail: { ...detail, subBudgets: [subBudgetWithParticipant] } });
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;

    component.startEditSubBudget(subBudgetWithParticipant);

    expect(component.subBudgetForm.controls.participantId.value).toBe('9');

    component.subBudgetForm.patchValue({ name: 'Mercado editado' });
    component.saveSubBudget();

    expect(store.updateSubBudget).toHaveBeenCalledWith(
      1,
      1,
      2,
      jasmine.objectContaining({
        name: 'Mercado editado',
        participantId: 9
      })
    );
  });

  it('previews a forward change instead of saving directly when the toggle is checked', () => {
    const plan: SubBudgetForwardPlanResponseDto = {
      months: [
        { year: 2026, month: 5, status: 'WILL_UPDATE' },
        { year: 2026, month: 6, status: 'DIVERGES', currentName: 'Mercado', currentPlannedAmount: 400000 },
        { year: 2026, month: 7, status: 'SKIPPED_CLOSED' }
      ]
    };
    const fixture = configure({ forwardPlan: plan });
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;

    component.startEditSubBudget(manualSubBudget);
    component.subBudgetForm.patchValue({ name: 'Mercado', plannedAmount: 600000, applyForward: true });
    component.saveSubBudget();

    expect(store.previewSubBudgetForward).toHaveBeenCalledWith(
      1,
      1,
      jasmine.objectContaining({ action: 'UPDATE', subBudgetId: 2, name: 'Mercado', plannedAmount: 600000 })
    );
    expect(store.updateSubBudget).not.toHaveBeenCalled();
    expect(component.forwardPlan()).toEqual(plan);
    expect(component.forwardSelectedMonths().has(6)).toBeTrue();
    expect(component.forwardSelectedMonths().has(7)).toBeFalse();
  });

  it('applies the confirmed forward plan and reports a summary', () => {
    const plan: SubBudgetForwardPlanResponseDto = {
      months: [
        { year: 2026, month: 5, status: 'WILL_DEACTIVATE' },
        { year: 2026, month: 6, status: 'WILL_DEACTIVATE' }
      ]
    };
    const applyResponse: SubBudgetForwardApplyResponseDto = {
      months: [
        { year: 2026, month: 5, outcome: 'APPLIED' },
        { year: 2026, month: 6, outcome: 'APPLIED' }
      ]
    };
    const fixture = configure({ forwardPlan: plan, forwardApplyResponse: applyResponse });
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;

    component.startDeleteForward(manualSubBudget);

    expect(store.previewSubBudgetForward).toHaveBeenCalledWith(1, 1, jasmine.objectContaining({ action: 'DELETE', subBudgetId: 2 }));

    component.confirmForwardApply();

    expect(store.applySubBudgetForward).toHaveBeenCalledWith(
      1,
      1,
      jasmine.objectContaining({ action: 'DELETE', subBudgetId: 2, months: [6] })
    );
    expect(component.forwardPlan()).toBeNull();
    expect(component.successMessage()).toContain('2 meses');
  });

  it('limits member participant assignment to themselves', () => {
    const fixture = configure({ role: 'ACCOUNT_MEMBER' });
    const component = fixture.componentInstance;

    expect(component.canAssignGlobalSubBudget()).toBeFalse();
    expect(component.assignableParticipants().map((item) => item.participantId)).toEqual([7]);
  });

  it('shows participant label on sub budget cards', () => {
    const subBudgetWithParticipant: SubBudgetResponseDto = { ...manualSubBudget, participantId: 9 };
    const fixture = configure({ selectedDetail: { ...detail, subBudgets: [subBudgetWithParticipant] } });
    const component = fixture.componentInstance;

    component.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('.subbudget-card') as HTMLElement;
    expect(card.textContent).toContain('Member (member@example.com)');
  });

  it('hides write actions for account members', () => {
    const fixture = configure({ role: 'ACCOUNT_MEMBER' });

    expect(fixture.nativeElement.textContent).toContain('Solo lectura');
    expect(fixture.nativeElement.textContent).not.toContain('Nuevo subpresupuesto');
    expect(fixture.nativeElement.textContent).not.toContain('Crear/actualizar presupuesto');
    expect(fixture.nativeElement.textContent).not.toContain('Duplicar presupuesto');
  });

  it('blocks write actions when account is archived', () => {
    const fixture = configure({ archived: true });

    expect(fixture.nativeElement.textContent).toContain('La cuenta está archivada');
    expect(fixture.nativeElement.textContent).not.toContain('Nuevo subpresupuesto');
    expect(fixture.nativeElement.textContent).not.toContain('Duplicar presupuesto');
  });

  it('shows duplicate action for account admins', () => {
    const fixture = configure();
    fixture.componentInstance.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Duplicar presupuesto');
  });

  it('renders annual budget action for account admins', () => {
    const fixture = configure();
    expect(fixture.nativeElement.textContent).toContain('Crear presupuesto anual');
    expect(fixture.nativeElement.querySelector('.header-actions')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Crear/actualizar presupuesto');
  });

  it('opens annual form and validates planned amount as positive', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startAnnualBudget();
    component.annualSubBudgets.at(0).patchValue({ name: 'Mercado', plannedAmount: 0 });

    expect(component.showAnnualBudgetForm()).toBeTrue();
    expect(component.annualBudgetForm.valid).toBeFalse();
  });

  it('defaults annual sub budget participant to Global', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startAnnualBudget();
    fixture.detectChanges();

    expect(component.annualSubBudgets.at(0).get('participantId')?.value).toBe('');
    expect(fixture.nativeElement.textContent).toContain('Participante');
    expect(fixture.nativeElement.textContent).toContain('Global');
  });

  it('adds and removes annual sub budget base rows', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startAnnualBudget();
    component.addAnnualSubBudget();

    expect(component.annualSubBudgets.length).toBe(2);

    component.removeAnnualSubBudget(1);
    expect(component.annualSubBudgets.length).toBe(1);
  });

  it('submits annual budget request and reloads target year detail', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;

    component.startAnnualBudget();
    component.annualBudgetForm.patchValue({ year: 2027, name: 'Presupuesto 2027', status: 'ACTIVE' });
    component.annualSubBudgets.at(0).patchValue({ name: 'Mercado', categoryId: 3, plannedAmount: 800000, participantId: '9' });
    component.saveAnnualBudget();

    expect(store.createAnnualBudget).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({
        year: 2027,
        name: 'Presupuesto 2027',
        status: 'ACTIVE',
        subBudgets: [{ name: 'Mercado', categoryId: 3, plannedAmount: 800000, participantId: 9 }]
      })
    );
    expect(component.successMessage()).toContain('0 meses creados y 12 reutilizados');
    expect(component.successMessage()).toContain('12 con importe diferente al solicitado');
  });

  it('prefills duplicate form with next month', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startDuplicateBudget();

    expect(component.duplicateBudgetForm.getRawValue()).toEqual({
      targetYear: 2026,
      targetMonth: 6,
      name: 'Mayo'
    });
  });

  it('does not duplicate to the same month', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;

    component.startDuplicateBudget();
    component.duplicateBudgetForm.patchValue({ targetYear: 2026, targetMonth: 5 });
    component.saveDuplicateBudget();

    expect(component.duplicateBudgetError()).toContain('mes destino debe ser diferente');
    expect(store.duplicateBudget).not.toHaveBeenCalled();
  });

  it('submits duplicate budget request', async () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);

    component.startDuplicateBudget();
    component.duplicateBudgetForm.patchValue({ targetYear: 2026, targetMonth: 6, name: 'Casa Franco Moreno' });
    component.saveDuplicateBudget();

    await new Promise((resolve) => setTimeout(resolve));
    expect(store.duplicateBudget).toHaveBeenCalledWith(1, 2026, 5, {
      targetYear: 2026,
      targetMonth: 6,
      name: 'Casa Franco Moreno'
    });
    expect(component.successMessage()).toBe('Presupuesto duplicado correctamente.');
  });

  it('does not duplicate the budget when the confirmation is dismissed', async () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(false);

    component.startDuplicateBudget();
    component.duplicateBudgetForm.patchValue({ targetYear: 2026, targetMonth: 6, name: 'Casa' });
    component.saveDuplicateBudget();

    await new Promise((resolve) => setTimeout(resolve));
    expect(store.duplicateBudget).not.toHaveBeenCalled();
  });

  it('loads persisted period and filters on init', () => {
    const fixture = configure({
      persistedFilters: {
        selectedYear: 2026,
        selectedMonth: 6,
        year: 2026,
        status: 'ACTIVE',
        sort: 'month,desc'
      }
    });
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;

    expect(store.loadPersistedFilters).toHaveBeenCalledWith(1);
    expect(component.periodForm.getRawValue()).toEqual({ year: 2026, month: 6 });
    expect(component.listFilterForm.getRawValue()).toEqual({ year: 2026, status: 'ACTIVE' });
  });

  it('does not load budget detail automatically on init', () => {
    const currentPersisted: BudgetPersistedFilters = {
      selectedYear: currentYear,
      selectedMonth: currentMonth,
      year: currentYear,
      status: null,
      sort: 'month,desc'
    };
    const fixture = configure({ persistedFilters: currentPersisted });
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;

    expect(store.getBudgetDetail).not.toHaveBeenCalled();
    expect(fixture.componentInstance.periodForm.getRawValue()).toEqual({ year: currentYear, month: currentMonth });
  });

  it('defaults list status filter to ACTIVE when persisted filters do not define one', () => {
    const fixture = configure({
      persistedFilters: {
        selectedYear: 2026,
        selectedMonth: 5,
        year: 2026,
        status: null,
        sort: 'month,desc'
      }
    });

    expect(fixture.componentInstance.listFilterForm.getRawValue()).toEqual({ year: 2026, status: 'ACTIVE' });
  });

  it('opens selected monthly detail from annual list', () => {
    const currentPersisted: BudgetPersistedFilters = {
      selectedYear: currentYear,
      selectedMonth: currentMonth,
      year: currentYear,
      status: null,
      sort: 'month,desc'
    };
    const futureBudget: BudgetResponseDto = {
      ...budget,
      id: 88,
      year: currentYear,
      month: Math.min(12, currentMonth === 12 ? 12 : currentMonth + 1),
      name: 'Futuro'
    };
    const fixture = configure({
      budgets: [futureBudget],
      selectedDetail: null,
      persistedFilters: currentPersisted
    });
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;

    component.openBudgetDetail(futureBudget);

    expect(store.getBudgetDetail).toHaveBeenCalledWith(1, currentYear, futureBudget.month, { persist: true });
    expect(component.viewMode()).toBe('monthlyDetail');
  });

  it('shows annual list as initial view and hides monthly detail section', () => {
    const fixture = configure();

    expect(fixture.nativeElement.textContent).toContain('Presupuestos del año');
    expect(fixture.nativeElement.textContent).not.toContain('Volver al listado');
    expect(fixture.nativeElement.textContent).not.toContain('Detalle mensual');
  });

  it('returns to annual list when clicking back from detail view', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    const backButton = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
      (button) => (button as HTMLButtonElement).textContent?.includes('Volver al listado')
    ) as HTMLButtonElement | undefined;

    expect(backButton).toBeTruthy();
    backButton?.click();
    fixture.detectChanges();

    expect(component.viewMode()).toBe('annualList');
    expect(fixture.nativeElement.textContent).toContain('Presupuestos del año');
  });

  it('persists filters and clears period back to defaults', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;

    store.loadBudgets.calls.reset();
    component.listFilterForm.patchValue({ year: 2027, status: 'CLOSED' });
    component.loadBudgets();

    expect(store.loadBudgets).toHaveBeenCalledWith(1, { year: 2027, status: 'CLOSED', page: 0 }, { persist: true });

    store.loadBudgets.calls.reset();
    component.clearFilters();

    expect(store.clearPersistedFilters).toHaveBeenCalledWith(1);
    expect(component.periodForm.getRawValue()).toEqual({ year: 2026, month: 5 });
    expect(component.listFilterForm.getRawValue()).toEqual({ year: 2026, status: 'ACTIVE' });
    expect(store.loadBudgets).toHaveBeenCalledWith(1, { year: 2026, status: 'ACTIVE', page: 0 }, { persist: true });
  });

  it('stays in annual list after saving a budget update', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;

    component.openBudgetDetail(budget);
    store.getBudgetDetail.calls.reset();
    component.startUpsertBudget(budget);
    component.budgetForm.patchValue({ name: 'Mayo actualizado', status: 'CLOSED' });

    component.saveBudget();
    fixture.detectChanges();

    expect(store.upsertBudget).toHaveBeenCalledWith(
      1,
      2026,
      5,
      jasmine.objectContaining({
        name: 'Mayo actualizado',
        status: 'CLOSED'
      })
    );
    expect(component.viewMode()).toBe('annualList');
    expect(component.successMessage()).toBe('Presupuesto mensual guardado.');
    expect(store.selectedBudgetDetail()).toBeNull();
  });

  it('highlights annual budget row when editing it from the list', () => {
    const fixture = configure({ selectedDetail: null });
    const component = fixture.componentInstance;

    component.startUpsertBudget(budget);
    fixture.detectChanges();

    const selectedCard = fixture.nativeElement.querySelector('.annual-budget-list .budget-card.selected');
    expect(selectedCard).not.toBeNull();
    expect((selectedCard as HTMLElement).textContent).toContain('Mayo');

    component.cancelBudgetForm();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.annual-budget-list .budget-card.selected')).toBeNull();
  });

  it('renders a single compact top filters block and keeps actions available', () => {
    const fixture = configure();
    const filtersPanels = fixture.nativeElement.querySelectorAll('.filters-panel');

    expect(filtersPanels.length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Estado');
    expect(fixture.nativeElement.textContent).toContain('Filtrar');
    expect(fixture.nativeElement.textContent).toContain('Limpiar filtros');
  });

  it('shows compact month selector in monthly detail mode', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Mes detalle');
    expect(fixture.nativeElement.textContent).toContain('Ver detalle');
    expect(fixture.nativeElement.querySelectorAll('.filters-panel').length).toBe(1);
  });

  it('shows a single sub budgets section without any tabs in monthly detail', () => {
    const fixture = configure();

    fixture.componentInstance.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Subpresupuestos');
    expect(fixture.nativeElement.querySelector('.detail-tabs')).toBeNull();
    expect(fixture.nativeElement.querySelector('.subbudget-section')).not.toBeNull();
  });

  it('shows current period sort and changes it preserving filters in store', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;
    const activeSortButton = fixture.nativeElement.querySelector('.sort-actions button.active') as HTMLButtonElement;

    expect(fixture.nativeElement.textContent).toContain('Orden por período');
    expect(fixture.nativeElement.textContent).toContain('Más recientes primero');
    expect(fixture.nativeElement.textContent).toContain('Más antiguos primero');
    expect(activeSortButton.textContent).toContain('Más recientes primero');

    store.loadBudgets.calls.reset();
    component.changePeriodSort('month,asc');

    expect(store.loadBudgets).toHaveBeenCalledWith(1, { sort: 'month,asc', page: 0 }, { persist: true });
  });

  it('shows target existing duplicate error', () => {
    const fixture = configure({
      error: {
        code: 'BUDGET_TARGET_ALREADY_EXISTS',
        message: 'target exists'
      }
    });

    expect(fixture.nativeElement.textContent).toContain('Ya existe un presupuesto para el mes destino.');
  });

  it('shows annual budget existing month error message', () => {
    const fixture = configure({
      error: {
        code: 'ANNUAL_BUDGET_MONTH_ALREADY_EXISTS',
        message: 'target exists'
      }
    });

    expect(fixture.nativeElement.textContent).toContain('Ya existe al menos un presupuesto para este año.');
  });

  it('does not show edit or deactivate actions for derived sub budgets', () => {
    const fixture = configure({ budgets: [], selectedDetail: { ...detail, subBudgets: [derivedSubBudget], impacts: [] } });
    fixture.componentInstance.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Laptop cuotas');
    expect(fixture.nativeElement.textContent).not.toContain('Editar');
    expect(fixture.nativeElement.textContent).not.toContain('Desactivar');
  });

  it('renders top-level totals from budget summary', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    component.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    expect(component.impactTotals()).toEqual({ expected: 800000, paid: 370000, pending: 430000 });
    expect(component.impactProgress()).toBe(46);
    expect(fixture.nativeElement.textContent).toContain('$\u00a0800.000');
    expect(fixture.nativeElement.textContent).toContain('$\u00a0370.000');
    expect(fixture.nativeElement.textContent).toContain('$\u00a0430.000');
    expect(fixture.nativeElement.textContent).toContain('Pagado / total esperado');
    expect(fixture.nativeElement.querySelector('.detail-panel .progress-track')).not.toBeNull();
  });

  it('shows only base sub budget information without individual execution values', () => {
    const fixture = configure();
    fixture.componentInstance.viewMode.set('monthlyDetail');
    fixture.detectChanges();
    const card = fixture.nativeElement.querySelector('.subbudget-card') as HTMLElement;

    expect(card.textContent).toContain('Mercado');
    expect(card.textContent).toContain('Presupuestado');
    expect(card.textContent).toContain('$\u00a0500.000');
    expect(card.textContent).not.toContain('$\u00a0250.000');
    expect(card.textContent).not.toContain('Restante');
    expect(card.textContent).not.toContain('Sobre-ejecucion');
    expect(fixture.nativeElement.textContent).not.toContain('Spent / planned');
    expect(fixture.nativeElement.querySelector('.subbudget-card .progress-track')).toBeNull();
  });

  it('highlights sub budget card when editing it', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    component.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    const editButton = fixture.nativeElement.querySelector('.subbudget-card .actions button') as HTMLButtonElement;
    editButton.click();
    fixture.detectChanges();

    const selectedCard = fixture.nativeElement.querySelector('.subbudget-list .subbudget-card.selected');
    expect(selectedCard).not.toBeNull();
    expect((selectedCard as HTMLElement).textContent).toContain('Mercado');
  });

  it('hides inactive sub budgets (including settled debt-derived ones) from the sub budgets list', () => {
    const fixture = configure({
      selectedDetail: {
        ...detail,
        subBudgets: [
          manualSubBudget,
          { ...manualSubBudget, id: 5, name: 'Manual desactivado', status: 'INACTIVE' },
          { ...derivedSubBudget, id: 6, name: 'Debt: Deuda ya pagada', status: 'INACTIVE' }
        ]
      }
    });
    fixture.componentInstance.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.subbudget-list .subbudget-card');
    expect(cards.length).toBe(1);
    expect((cards[0] as HTMLElement).textContent).toContain('Mercado');
    expect(fixture.nativeElement.textContent).not.toContain('Manual desactivado');
    expect(fixture.nativeElement.textContent).not.toContain('Debt: Deuda ya pagada');
  });

  it('filters sub budgets by search text and category', () => {
    const fixture = configure({
      selectedDetail: {
        ...detail,
        subBudgets: [
          manualSubBudget,
          { ...manualSubBudget, id: 5, name: 'Gasolina', categoryId: 9, plannedAmount: 400000 }
        ]
      },
      categories: [
        category,
        { ...category, id: 9, name: 'Carro' }
      ]
    });
    const component = fixture.componentInstance;
    component.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    component.setSubBudgetSearch('gas');
    fixture.detectChanges();

    let cards = fixture.nativeElement.querySelectorAll('.subbudget-list .subbudget-card');
    expect(cards.length).toBe(1);
    expect((cards[0] as HTMLElement).textContent).toContain('Gasolina');

    component.setSubBudgetSearch('');
    component.setSubBudgetCategory('3');
    fixture.detectChanges();

    cards = fixture.nativeElement.querySelectorAll('.subbudget-list .subbudget-card');
    expect(cards.length).toBe(1);
    expect((cards[0] as HTMLElement).textContent).toContain('Mercado');
  });

  it('does not show over execution inside sub budget cards', () => {
    const fixture = configure({
      selectedDetail: {
        ...detail,
        subBudgets: [{ ...manualSubBudget, plannedAmount: 100000, spentAmount: 150000 }]
      },
      budgetSummary: { ...summary, expectedAmount: 100000, paidAmount: 150000, pendingAmount: -50000 }
    });
    fixture.componentInstance.viewMode.set('monthlyDetail');
    fixture.detectChanges();
    const card = fixture.nativeElement.querySelector('.subbudget-card') as HTMLElement;

    expect(card.textContent).toContain('Presupuestado');
    expect(card.textContent).toContain('$\u00a0100.000');
    expect(card.textContent).not.toContain('Sobre-ejecucion');
    expect(card.textContent).not.toContain('$\u00a0150.000');
    expect(card.textContent).not.toContain('-$\u00a050.000');
    expect(fixture.nativeElement.textContent).toContain('-$\u00a050.000');
  });

  it('falls back to impact totals when budget summary is not loaded', () => {
    const fixture = configure({ budgetSummary: null });
    const component = fixture.componentInstance;

    expect(component.impactTotals()).toEqual({ expected: 300000, paid: 120000, pending: 180000 });
    expect(component.impactProgress()).toBe(40);
  });

  it('shows empty state when no budget detail is selected', () => {
    const fixture = configure({ budgets: [], selectedDetail: null });
    fixture.componentInstance.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No hay presupuesto para este mes');
    expect(fixture.nativeElement.querySelector('.error-panel')).toBeNull();
  });

  describe('participant filter (all selected by default; unchecking a participant excludes it)', () => {
    function setup() {
      const withParticipant: SubBudgetResponseDto = { ...manualSubBudget, participantId: 9, id: 5, name: 'Aseo' };
      const fixture = configure({
        selectedDetail: { ...detail, subBudgets: [manualSubBudget, withParticipant] }
      });
      const component = fixture.componentInstance;
      component.viewMode.set('monthlyDetail');
      fixture.detectChanges();
      return { fixture, component };
    }

    const cardTexts = (fixture: ReturnType<typeof setup>['fixture']): string[] =>
      Array.from(fixture.nativeElement.querySelectorAll('.subbudget-list .subbudget-card') as NodeListOf<HTMLElement>)
        .map((card) => card.textContent ?? '');
    const checkedStates = (fixture: ReturnType<typeof setup>['fixture']): boolean[] =>
      Array.from(fixture.nativeElement.querySelectorAll('.participant-filter-option input') as NodeListOf<HTMLInputElement>)
        .map((input) => input.checked);

    it('starts with every participant selected and every sub budget visible', () => {
      const { fixture, component } = setup();

      expect(component.participantFilterOptions().map((option) => option.key)).toEqual(['GLOBAL', '7', '9']);
      expect(checkedStates(fixture)).toEqual([true, true, true]);
      expect(cardTexts(fixture).length).toBe(2);
    });

    it('excludes a participant when it is unchecked and includes it again when checked', () => {
      const { fixture, component } = setup();

      component.toggleParticipantFilter('9');
      fixture.detectChanges();

      expect(cardTexts(fixture).length).toBe(1);
      expect(cardTexts(fixture)[0]).toContain('Mercado');
      expect(cardTexts(fixture)[0]).not.toContain('Aseo');
      expect(checkedStates(fixture)).toEqual([true, true, false]);

      component.toggleParticipantFilter('9');
      fixture.detectChanges();

      expect(cardTexts(fixture).length).toBe(2);
      expect(checkedStates(fixture)).toEqual([true, true, true]);
    });

    it('treats sub budgets without participant as GLOBAL and hides them when GLOBAL is unchecked', () => {
      const { fixture, component } = setup();

      component.toggleParticipantFilter('GLOBAL');
      fixture.detectChanges();

      expect(cardTexts(fixture).length).toBe(1);
      expect(cardTexts(fixture)[0]).toContain('Aseo');
      expect(checkedStates(fixture)).toEqual([false, true, true]);
    });

    it('shows no sub budgets when every participant is unchecked, one by one', () => {
      const { fixture, component } = setup();

      component.toggleParticipantFilter('GLOBAL');
      component.toggleParticipantFilter('7');
      component.toggleParticipantFilter('9');
      fixture.detectChanges();

      expect(cardTexts(fixture).length).toBe(0);
      expect(checkedStates(fixture)).toEqual([false, false, false]);
    });

    it('distinguishes an empty selection from the uninitialized filter', () => {
      const { component } = setup();

      expect(component.participantFilter()).toBeNull();

      ['GLOBAL', '7', '9'].forEach((key) => component.toggleParticipantFilter(key));

      expect(component.participantFilter()).not.toBeNull();
      expect(component.participantFilter()?.size).toBe(0);
    });

    it('includes a participant again after an empty selection', () => {
      const { fixture, component } = setup();
      ['GLOBAL', '7', '9'].forEach((key) => component.toggleParticipantFilter(key));

      component.toggleParticipantFilter('9');
      fixture.detectChanges();

      expect(cardTexts(fixture).length).toBe(1);
      expect(cardTexts(fixture)[0]).toContain('Aseo');
      expect(checkedStates(fixture)).toEqual([false, false, true]);
    });

    it('selects everything again with "Todos" after an empty selection', () => {
      const { fixture, component } = setup();
      ['GLOBAL', '7', '9'].forEach((key) => component.toggleParticipantFilter(key));

      component.clearParticipantFilter();
      fixture.detectChanges();

      expect(cardTexts(fixture).length).toBe(2);
      expect(checkedStates(fixture)).toEqual([true, true, true]);
      expect(component.participantFilter()).toBeNull();
    });

    it('restores the unfiltered state with the "Todos" action', () => {
      const { fixture, component } = setup();

      component.toggleParticipantFilter('9');
      component.toggleParticipantFilter('GLOBAL');
      component.clearParticipantFilter();
      fixture.detectChanges();

      expect(cardTexts(fixture).length).toBe(2);
      expect(checkedStates(fixture)).toEqual([true, true, true]);
    });
  });

  it('opens the monthly consolidated view with one table per participant plus category totals', () => {
    const subBudgets: SubBudgetResponseDto[] = [
      manualSubBudget,
      { ...manualSubBudget, id: 5, name: 'Supermercado', plannedAmount: 200000 },
      { ...manualSubBudget, id: 6, name: 'Aseo del hogar', participantId: 9, plannedAmount: 150000 },
      { ...manualSubBudget, id: 7, name: 'Inactivo', plannedAmount: 900000, status: 'INACTIVE' }
    ];
    const fixture = configure({ consolidatedDetail: { ...detail, subBudgets } });
    const component = fixture.componentInstance;
    component.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.monthly-consolidated-panel')).toBeNull();

    const openButton = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
      (button) => (button as HTMLButtonElement).textContent?.includes('Consolidado mensual')
    ) as HTMLButtonElement | undefined;
    openButton?.click();
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector('.monthly-consolidated-panel') as HTMLElement;
    expect(panel).not.toBeNull();
    // One table per participant (Global, Member) plus the category-totals table.
    expect(panel.querySelectorAll('table').length).toBe(3);
    expect(panel.querySelectorAll('h4').length).toBe(2);
    expect(panel.textContent).toContain('Global');
    expect(panel.textContent).toContain('$\u00a0700.000');
    expect(panel.textContent).toContain('Member (member@example.com)');
    expect(panel.textContent).toContain('$\u00a0150.000');
    expect(panel.textContent).toContain('Total general');
    expect(panel.textContent).toContain('$\u00a0850.000');
    expect(panel.textContent).not.toContain('$\u00a0900.000');

    const closeButton = Array.from(panel.querySelectorAll('button')).find(
      (button) => (button as HTMLButtonElement).textContent?.includes('Cerrar')
    ) as HTMLButtonElement | undefined;
    closeButton?.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.monthly-consolidated-panel')).toBeNull();
  });
  describe('financial cycles (EF-07)', () => {
    const cycleBudget: BudgetResponseDto = {
      ...budget,
      id: 9,
      year: 2027,
      month: 1,
      name: 'Enero ciclo',
      periodType: 'FINANCIAL_CYCLE',
      periodStart: '2026-12-15',
      periodEnd: '2027-01-14',
      transition: false
    };

    it('shows type and range of a cycle budget from its snapshot', () => {
      const fixture = configure({ budgets: [cycleBudget], selectedDetail: null });
      const text = fixture.nativeElement.textContent;

      expect(text).toContain('Enero 2027 (15 dic – 14 ene)');
      expect(text).toContain('Ciclo financiero');
    });

    it('treats budgets without period fields as calendar (backend not deployed)', () => {
      const fixture = configure({ budgets: [budget], selectedDetail: null });
      const text = fixture.nativeElement.textContent;

      expect(text).toContain('Mayo 2026');
      expect(text).toContain('Calendario');
      expect(text).not.toContain('Ciclo financiero');
    });

    it('flags transition budgets in the list', () => {
      const fixture = configure({
        budgets: [{ ...cycleBudget, year: 2026, month: 12, periodStart: '2026-12-01', periodEnd: '2026-12-14', transition: true }],
        selectedDetail: null
      });

      expect(fixture.nativeElement.textContent).toContain('Transición');
      expect(fixture.nativeElement.textContent).toContain('Diciembre 2026 (1 dic – 14 dic)');
    });

    it('previews the cycle range for the label chosen in the budget form', () => {
      const fixture = configure({ cycleStartDay: 15 });
      const component = fixture.componentInstance;

      component.startUpsertBudget();
      component.budgetForm.patchValue({ year: 2027, month: 1 });
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).toContain('Período: Enero 2027 (15 dic – 14 ene)');
    });

    it('proposes the next label when duplicating', () => {
      const fixture = configure();

      expect(fixture.componentInstance.nextPeriod(2026, 12)).toEqual({ year: 2027, month: 1 });
      expect(fixture.componentInstance.nextPeriod(2026, 5)).toEqual({ year: 2026, month: 6 });
    });

    it('maps period conflict errors by code', () => {
      const fixture = configure();

      expect(fixture.componentInstance.friendlyError('BUDGET_PERIOD_TYPE_CONFLICT', 'x')).toContain('otro tipo');
      expect(fixture.componentInstance.friendlyError('BUDGET_PERIOD_OVERLAP', 'x')).toContain('se solapa');
    });

    it('maps sub-budget concept and category scope conflicts clearly', () => {
      const fixture = configure();

      expect(fixture.componentInstance.friendlyError('BUDGET_SUB_BUDGET_DUPLICATE', 'x')).toContain('concepto');
      expect(fixture.componentInstance.friendlyError('BUDGET_CATEGORY_SCOPE_OVERLAP', 'x')).toContain('categoría');
    });
  });

  it('shows the impact totals with Spanish labels only', () => {
    const fixture = configure();
    fixture.componentInstance.viewMode.set('monthlyDetail');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Esperado');
    expect(text).toContain('Pagado');
    expect(text).toContain('Pendiente');
    expect(text).not.toMatch(/\b(Paid|Pending|Expected)\b/);
  });

  it('opens a single duplicate-budget dialog and sends one request when invoked twice', async () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;
    const confirm = spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    store.duplicateBudget.and.returnValue(new Subject<never>());

    component.startDuplicateBudget();
    component.duplicateBudgetForm.patchValue({ targetYear: 2026, targetMonth: 6, name: 'Casa' });
    component.saveDuplicateBudget();
    component.saveDuplicateBudget();

    await new Promise((resolve) => setTimeout(resolve));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(store.duplicateBudget).toHaveBeenCalledTimes(1);
  });

  it('releases the duplicate-budget guard after a dismissed dialog so it can be retried', async () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(BudgetsStore) as jasmine.SpyObj<BudgetsStore>;
    const confirm = spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(false);

    component.startDuplicateBudget();
    component.duplicateBudgetForm.patchValue({ targetYear: 2026, targetMonth: 6, name: 'Casa' });
    component.saveDuplicateBudget();
    await new Promise((resolve) => setTimeout(resolve));
    expect(store.duplicateBudget).not.toHaveBeenCalled();

    confirm.and.resolveTo(true);
    component.saveDuplicateBudget();
    await new Promise((resolve) => setTimeout(resolve));
    expect(store.duplicateBudget).toHaveBeenCalledTimes(1);
  });
});
