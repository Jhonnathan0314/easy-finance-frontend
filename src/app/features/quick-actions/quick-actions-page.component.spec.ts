import { Component, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AutomationApiService } from '../../core/automation/automation-api.service';
import { PendingMovementsView } from '../../core/automation/automation.models';
import { AuthStore } from '../../core/auth/auth.store';
import { BudgetsApiService } from '../../core/budgets/budgets-api.service';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { ExpensesStore } from '../../core/expenses/expenses.store';
import { IncomeStore } from '../../core/income/income.store';
import { PersonalNoteApiService } from '../../core/notes/personal-note-api.service';
import { PeriodStore } from '../../core/periods/period.store';
import { AccountStore } from '../../core/state/account.store';
import { AccountMemberResponseDto, CategoryResponseDto, PaymentMethodResponseDto } from '../../shared/models';
import { QaCollectionComponent } from './qa-collection.component';
import { QaDebtPaymentComponent } from './qa-debt-payment.component';
import { QaFundMovementComponent } from './qa-fund-movement.component';
import { QuickActionsPageComponent } from './quick-actions-page.component';

/** Sustitutos de los flujos de Deudas/Fondos/Cobros: aquí solo se prueba la orquestación de la pantalla (sus formularios tienen specs propios). */
@Component({ selector: 'ef-qa-debt-payment', standalone: true, template: '<form data-stub="debt-payment"><button type="button" class="stub-done" (click)="done.emit(\'Pago registrado.\')">ok</button></form>' })
class StubDebtPaymentComponent {
  readonly done = output<string>();
  readonly closed = output<void>();
}
@Component({ selector: 'ef-qa-fund-movement', standalone: true, template: '<form data-stub="fund-movement"></form>' })
class StubFundMovementComponent {
  readonly done = output<string>();
  readonly closed = output<void>();
}
@Component({ selector: 'ef-qa-collection', standalone: true, template: '<form data-stub="collection"></form>' })
class StubCollectionComponent {
  readonly done = output<string>();
  readonly closed = output<void>();
}

describe('QuickActionsPageComponent', () => {
  const expenseCategory: CategoryResponseDto = {
    id: 1,
    accountId: 1,
    name: 'Food',
    description: null,
    type: 'EXPENSE',
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: ''
  };
  const incomeCategory: CategoryResponseDto = {
    id: 2,
    accountId: 1,
    name: 'Salary',
    description: null,
    type: 'INCOME',
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: ''
  };
  const paymentMethod: PaymentMethodResponseDto = {
    id: 3,
    accountId: 1,
    name: 'Cash',
    description: null,
    type: 'CASH',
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

  function configure(
    options: {
      role?: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER';
      archived?: boolean;
      hasExpenseCategories?: boolean;
      hasPaymentMethods?: boolean;
      hasIncomeCategories?: boolean;
      cycleStartDay?: number;
      stubFlows?: boolean;
      pending?: PendingMovementsView | 'error';
    } = {}
  ) {
    const role = options.role ?? 'ACCOUNT_ADMIN';
    const archived = options.archived ?? false;
    const hasExpenseCategories = options.hasExpenseCategories ?? true;
    const hasPaymentMethods = options.hasPaymentMethods ?? true;
    const hasIncomeCategories = options.hasIncomeCategories ?? true;
    const account = {
      id: 1,
      name: 'Casa',
      description: null,
      status: archived ? 'ARCHIVED' : 'ACTIVE',
      currentUserRole: role,
      createdAt: '',
      updatedAt: ''
    };

    const pending = options.pending ?? { status: 'ACTIVE', writeAuthorized: true, halted: false, pendingCount: 0, items: [] };
    const getPending = jasmine.createSpy('getPending').and.callFake(() => (pending === 'error' ? throwError(() => new Error('boom')) : of(pending)));
    const createSimpleExpense = jasmine.createSpy('createSimpleExpense').and.returnValue(of([]));
    const createInstallmentExpense = jasmine.createSpy('createInstallmentExpense').and.returnValue(of([]));
    const createIncome = jasmine.createSpy('createIncome').and.returnValue(of([]));

    TestBed.configureTestingModule({
      imports: [QuickActionsPageComponent],
      providers: [
        provideRouter([]),
        { provide: AuthStore, useValue: { user: signal({ participantId: 7 }) } },
        {
          provide: AccountsApiService,
          useValue: {
            listMembers: jasmine.createSpy('listMembers').and.returnValue(of([member]))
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
            listCategories: jasmine.createSpy('listCategories').and.callFake((_accountId: number, filters: { type: string }) => {
              const isExpense = filters.type === 'EXPENSE';
              const content = isExpense ? (hasExpenseCategories ? [expenseCategory] : []) : hasIncomeCategories ? [incomeCategory] : [];
              return of({ content, page: 0, size: 100, totalElements: content.length, totalPages: content.length ? 1 : 0 });
            }),
            listPaymentMethods: jasmine.createSpy('listPaymentMethods').and.returnValue(
              of({
                content: hasPaymentMethods ? [paymentMethod] : [],
                page: 0,
                size: 100,
                totalElements: hasPaymentMethods ? 1 : 0,
                totalPages: hasPaymentMethods ? 1 : 0
              })
            )
          }
        },
        {
          provide: ExpensesStore,
          useValue: {
            isSaving: signal(false),
            error: signal(null),
            createSimpleExpense,
            createInstallmentExpense
          }
        },
        {
          provide: IncomeStore,
          useValue: {
            isSaving: signal(false),
            error: signal(null),
            createIncome
          }
        },
        {
          provide: AutomationApiService,
          useValue: {
            getPending: getPending,
            resolve: jasmine.createSpy('resolve')
          }
        },
        { provide: PersonalNoteApiService, useValue: { getNote: () => of({ content: '', updatedAt: null }), saveNote: () => of({ content: '', updatedAt: null }) } },
        {
          provide: BudgetsApiService,
          useValue: {
            getBudgetDetail: jasmine
              .createSpy('getBudgetDetail')
              .and.returnValue(of({ budget: { id: 1, accountId: 1, year: 2026, month: 5, status: 'ACTIVE', createdAt: '', updatedAt: '' }, subBudgets: [], impacts: [] }))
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

    if (options.stubFlows) {
      TestBed.overrideComponent(QuickActionsPageComponent, {
        remove: { imports: [QaDebtPaymentComponent, QaFundMovementComponent, QaCollectionComponent] },
        add: { imports: [StubDebtPaymentComponent, StubFundMovementComponent, StubCollectionComponent] }
      });
    }

    const fixture = TestBed.createComponent(QuickActionsPageComponent);
    fixture.detectChanges();
    return { fixture, createSimpleExpense, createInstallmentExpense, createIncome, getPending };
  }

  afterEach(() => TestBed.resetTestingModule());

  function findButton(fixture: ComponentFixture<QuickActionsPageComponent>, label: string): HTMLButtonElement | undefined {
    const root = fixture.nativeElement as HTMLElement;

    return Array.from(root.querySelectorAll('button')).find((button) => (button.querySelector('.qa-title') ?? button).textContent?.trim() === label);
  }

  it('loads expense catalogs, income categories and members on init', () => {
    const { fixture } = configure();
    const component = fixture.componentInstance;

    expect(component.expenseCategories()).toEqual([expenseCategory]);
    expect(component.paymentMethods()).toEqual([paymentMethod]);
    expect(component.incomeCategories()).toEqual([incomeCategory]);
    expect(component.accountMembers()).toEqual([member]);
  });

  it('disables expense buttons when expense catalogs are incomplete', () => {
    const { fixture } = configure({ hasPaymentMethods: false });

    expect(findButton(fixture, 'Gasto simple')?.disabled).toBeTrue();
    expect(findButton(fixture, 'Gasto en cuotas')?.disabled).toBeTrue();
    expect(findButton(fixture, 'Crear ingreso')?.disabled).toBeFalse();
  });

  it('disables the income button when there are no income categories', () => {
    const { fixture } = configure({ hasIncomeCategories: false });

    expect(findButton(fixture, 'Crear ingreso')?.disabled).toBeTrue();
    expect(findButton(fixture, 'Gasto simple')?.disabled).toBeFalse();
  });

  it('opens the simple expense form and creates a simple expense with the same payload shape as Gastos', () => {
    const { fixture, createSimpleExpense } = configure();
    const component = fixture.componentInstance;

    findButton(fixture, 'Gasto simple')?.click();
    fixture.detectChanges();
    expect(component.activeAction()).toBe('simple-expense');

    component.simpleExpenseForm.patchValue({
      categoryId: expenseCategory.id,
      paymentMethodId: paymentMethod.id,
      description: 'Lunch',
      amount: 12000,
      expenseDate: '2026-05-12',
      paymentState: 'PAID'
    });
    component.saveSimpleExpense();

    expect(createSimpleExpense).toHaveBeenCalledWith(1, {
      categoryId: expenseCategory.id,
      paymentMethodId: paymentMethod.id,
      description: 'Lunch',
      amount: 12000,
      expenseDate: '2026-05-12',
      paymentState: 'PAID',
      participantId: 7
    });
    expect(component.activeAction()).toBe('none');
    expect(component.successMessage()).toBe('Gasto creado.');
  });

  it('opens the installment expense form and creates an installment expense', () => {
    const { fixture, createInstallmentExpense } = configure();
    const component = fixture.componentInstance;

    findButton(fixture, 'Gasto en cuotas')?.click();
    fixture.detectChanges();
    expect(component.activeAction()).toBe('installment-expense');

    component.installmentExpenseForm.patchValue({
      categoryId: expenseCategory.id,
      paymentMethodId: paymentMethod.id,
      description: 'Laptop',
      totalAmount: 1200000,
      expenseDate: '2026-05-11',
      installmentCount: 6,
      installmentAmount: 200000,
      firstInstallmentDate: '2026-06-01'
    });
    component.saveInstallmentExpense();

    expect(createInstallmentExpense).toHaveBeenCalledWith(1, jasmine.objectContaining({
      categoryId: expenseCategory.id,
      paymentMethodId: paymentMethod.id,
      description: 'Laptop',
      totalAmount: 1200000,
      installmentCount: 6,
      installmentAmount: 200000
    }));
    expect(component.activeAction()).toBe('none');
  });

  it('opens the income form and creates an income with the same payload shape as Ingresos', () => {
    const { fixture, createIncome } = configure();
    const component = fixture.componentInstance;

    findButton(fixture, 'Crear ingreso')?.click();
    fixture.detectChanges();
    expect(component.activeAction()).toBe('income');

    component.incomeForm.patchValue({
      categoryId: incomeCategory.id,
      description: 'Salary',
      amount: 2500000,
      incomeDate: '2026-05-10'
    });
    component.saveIncome();

    expect(createIncome).toHaveBeenCalledWith(1, {
      categoryId: incomeCategory.id,
      description: 'Salary',
      amount: 2500000,
      incomeDate: '2026-05-10',
      participantId: 7
    });
    expect(component.activeAction()).toBe('none');
    expect(component.successMessage()).toBe('Ingreso creado.');
  });

  it('cancel closes the active form without saving', () => {
    const { fixture, createSimpleExpense } = configure();
    const component = fixture.componentInstance;

    findButton(fixture, 'Gasto simple')?.click();
    fixture.detectChanges();

    findButton(fixture, 'Cancelar')?.click();
    fixture.detectChanges();

    expect(component.activeAction()).toBe('none');
    expect(createSimpleExpense).not.toHaveBeenCalled();
  });

  it('toggles the current month budget consolidated view', () => {
    const { fixture } = configure();
    const component = fixture.componentInstance;

    expect(fixture.nativeElement.querySelector('.monthly-consolidated-panel')).toBeNull();

    findButton(fixture, 'Presupuesto del mes actual')?.click();
    fixture.detectChanges();

    expect(component.showCurrentMonthBudget()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.monthly-consolidated-panel')).not.toBeNull();

    findButton(fixture, 'Presupuesto del mes actual')?.click();
    fixture.detectChanges();

    expect(component.showCurrentMonthBudget()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.monthly-consolidated-panel')).toBeNull();
  });

  it('shows only the content of the selected quick action', () => {
    const { fixture } = configure();
    const component = fixture.componentInstance;

    findButton(fixture, 'Presupuesto del mes actual')?.click();
    fixture.detectChanges();
    findButton(fixture, 'Gasto simple')?.click();
    fixture.detectChanges();

    expect(component.activeAction()).toBe('simple-expense');
    expect(component.showCurrentMonthBudget()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.monthly-consolidated-panel')).toBeNull();

    findButton(fixture, 'Presupuesto del mes actual')?.click();
    fixture.detectChanges();

    expect(component.activeAction()).toBe('none');
    expect(component.showCurrentMonthBudget()).toBeTrue();
  });

  it('opens personal notes exclusively', () => {
    const { fixture } = configure();
    const component = fixture.componentInstance;

    findButton(fixture, 'Presupuesto del mes actual')?.click();
    fixture.detectChanges();
    findButton(fixture, 'Notas personales')?.click();
    fixture.detectChanges();

    expect(component.showPersonalNote()).toBeTrue();
    expect(component.showCurrentMonthBudget()).toBeFalse();

    findButton(fixture, 'Gasto simple')?.click();
    fixture.detectChanges();

    expect(component.showPersonalNote()).toBeFalse();
    expect(component.activeAction()).toBe('simple-expense');
  });
  describe('financial cycles (EF-07)', () => {
    afterEach(() => jasmine.clock().uninstall());

    it('uses the cycle label of today for the current budget (20 ene 2027, S=15 => febrero 2027)', () => {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date(2027, 0, 20, 12, 0, 0));
      const { fixture } = configure({ cycleStartDay: 15 });

      expect(fixture.componentInstance.currentYear).toBe(2027);
      expect(fixture.componentInstance.currentMonthNumber).toBe(2);
      expect(findButton(fixture, 'Presupuesto del ciclo actual')).toBeDefined();
      expect(findButton(fixture, 'Presupuesto del mes actual')).toBeUndefined();
    });

    it('keeps calendar behavior and button text for accounts without cycles', () => {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date(2026, 11, 31, 23, 30, 0));
      const { fixture } = configure();

      expect(fixture.componentInstance.currentYear).toBe(2026);
      expect(fixture.componentInstance.currentMonthNumber).toBe(12);
      expect(findButton(fixture, 'Presupuesto del mes actual')).toBeDefined();
    });
  });

  describe('diseño por secciones', () => {
    it('agrupa las acciones en dos secciones con sus títulos y la tarjeta entera es un botón', () => {
      const { fixture } = configure({ role: 'ACCOUNT_MEMBER' });
      const root = fixture.nativeElement as HTMLElement;

      expect(Array.from(root.querySelectorAll('.qa-section-title')).map((h) => h.textContent?.trim())).toEqual(['Registrar movimiento', 'Consultas y herramientas']);
      expect(root.querySelectorAll('.qa-grid-register button.qa-card').length).toBe(6);
      expect(root.querySelectorAll('.qa-grid-tools button.qa-card').length).toBe(2);
      expect(root.querySelectorAll('.qa-card svg').length).toBeGreaterThanOrEqual(5);
    });

    it('pulsar cualquier parte de la tarjeta (no solo el texto) abre su formulario único', () => {
      const { fixture } = configure();
      const root = fixture.nativeElement as HTMLElement;

      (root.querySelector('.qa-income .qa-icon') as HTMLElement).click();
      fixture.detectChanges();

      expect(fixture.componentInstance.activeAction()).toBe('income');
      expect(root.querySelectorAll('form').length).toBe(1);
      expect(root.querySelector('.qa-income')?.getAttribute('aria-pressed')).toBe('true');
      expect(root.querySelector('.qa-income')?.classList).toContain('qa-active');
    });

    it('las herramientas exponen aria-expanded y no abren formularios', () => {
      const { fixture } = configure({ role: 'ACCOUNT_MEMBER' });
      const root = fixture.nativeElement as HTMLElement;
      const tools = Array.from(root.querySelectorAll<HTMLButtonElement>('.qa-tool'));

      expect(tools.map((b) => b.getAttribute('aria-expanded'))).toEqual(['false', 'false']);
      tools[1].click();
      fixture.detectChanges();

      expect(tools[1].getAttribute('aria-expanded')).toBe('true');
      expect(root.querySelectorAll('form').length).toBe(0);
    });
  });

  describe('seis tarjetas de registro (pago de deuda, movimiento de fondo, cobro)', () => {
    const card = (root: HTMLElement, id: string) => root.querySelector<HTMLButtonElement>(`[data-testid="qa-card-${id}"]`)!;

    it('muestra seis tarjetas en orden, en una cuadrícula 3x2 de igual tamaño, con los CTA pedidos', () => {
      const { fixture } = configure({ stubFlows: true });
      const root = fixture.nativeElement as HTMLElement;
      const cards = Array.from(root.querySelectorAll<HTMLButtonElement>('.qa-grid-register button.qa-card'));

      expect(cards.map((c) => c.querySelector('.qa-title')?.textContent?.trim())).toEqual([
        'Gasto simple', 'Gasto en cuotas', 'Crear ingreso', 'Pago de deuda', 'Movimiento de fondo', 'Registrar cobro'
      ]);
      expect(cards.slice(3).map((c) => c.querySelector('.qa-cta')?.textContent?.trim())).toEqual(['Registrar pago', 'Registrar movimiento', 'Registrar cobro']);
      expect(cards.every((c) => !!c.querySelector('.qa-icon svg') && !!c.querySelector('.qa-desc')?.textContent?.trim())).toBeTrue();
      const grid = getComputedStyle(root.querySelector('.qa-grid-register')!);
      expect(grid.gridTemplateColumns.split(' ').length).toBe(3);
      expect(grid.gridAutoRows).not.toBe('auto');
    });

    it('abrir una tarjeta cierra las demás (incluidas notas y presupuesto): nunca hay dos formularios', () => {
      const { fixture } = configure({ stubFlows: true });
      const root = fixture.nativeElement as HTMLElement;
      const forms = () => root.querySelectorAll('form').length;

      card(root, 'debt-payment').click();
      fixture.detectChanges();
      expect(fixture.componentInstance.activeAction()).toBe('debt-payment');
      expect(root.querySelector('[data-stub="debt-payment"]')).not.toBeNull();
      expect(card(root, 'debt-payment').getAttribute('aria-pressed')).toBe('true');
      expect(card(root, 'debt-payment').classList).toContain('qa-active');
      expect(forms()).toBe(1);

      card(root, 'fund-movement').click();
      fixture.detectChanges();
      expect(root.querySelector('[data-stub="debt-payment"]')).toBeNull();
      expect(root.querySelector('[data-stub="fund-movement"]')).not.toBeNull();
      expect(card(root, 'debt-payment').getAttribute('aria-pressed')).toBe('false');
      expect(forms()).toBe(1);

      card(root, 'collection').click();
      fixture.detectChanges();
      expect(root.querySelector('[data-stub="collection"]')).not.toBeNull();
      expect(forms()).toBe(1);

      (root.querySelector('.qa-income') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(root.querySelector('[data-stub="collection"]')).toBeNull();
      expect(root.querySelector('form.quick-action-form')).not.toBeNull();
      expect(forms()).toBe(1);

      card(root, 'fund-movement').click();
      fixture.detectChanges();
      expect(root.querySelector('form.quick-action-form')).toBeNull();
      expect(forms()).toBe(1);

      const tools = Array.from(root.querySelectorAll<HTMLButtonElement>('.qa-tool'));
      tools[1].click();
      fixture.detectChanges();
      expect(root.querySelector('[data-stub="fund-movement"]')).toBeNull();
      expect(tools[1].getAttribute('aria-expanded')).toBe('true');
      card(root, 'collection').click();
      fixture.detectChanges();
      expect(tools[1].getAttribute('aria-expanded')).toBe('false');
      expect(root.querySelector('ef-personal-note')).toBeNull();
      tools[0].click();
      fixture.detectChanges();
      expect(root.querySelector('[data-stub="collection"]')).toBeNull();
    });

    it('al terminar un flujo muestra el mensaje de éxito y cierra el formulario', () => {
      const { fixture } = configure({ stubFlows: true });
      const root = fixture.nativeElement as HTMLElement;

      card(root, 'debt-payment').click();
      fixture.detectChanges();
      (root.querySelector('.stub-done') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(root.querySelector('.success-panel')?.textContent).toContain('Pago registrado.');
      expect(root.querySelector('[data-stub="debt-payment"]')).toBeNull();
      expect(card(root, 'debt-payment').getAttribute('aria-pressed')).toBe('false');
    });

    it('con la cuenta archivada las seis tarjetas de registro quedan deshabilitadas y legibles', () => {
      const { fixture } = configure({ archived: true, stubFlows: true });
      const root = fixture.nativeElement as HTMLElement;
      const cards = Array.from(root.querySelectorAll<HTMLButtonElement>('.qa-grid-register button.qa-card'));

      expect(cards.length).toBe(6);
      expect(cards.every((c) => c.disabled)).toBeTrue();
      card(root, 'debt-payment').click();
      fixture.componentInstance.startFlow('fund-movement');
      fixture.detectChanges();
      expect(fixture.componentInstance.activeAction()).toBe('none');
      expect(root.textContent).toContain('La cuenta está archivada');
    });

    it('las tarjetas nuevas no dependen de los catálogos de gasto/ingreso ni abren nada al entrar', () => {
      const { fixture } = configure({ hasExpenseCategories: false, hasIncomeCategories: false, stubFlows: true });
      const root = fixture.nativeElement as HTMLElement;

      expect(card(root, 'debt-payment').disabled).toBeFalse();
      expect(card(root, 'fund-movement').disabled).toBeFalse();
      expect(card(root, 'collection').disabled).toBeFalse();
      expect(root.querySelectorAll('form').length).toBe(0);
    });

    it('se puede operar con teclado: Enter/Espacio sobre el botón activan la tarjeta (son button nativos con aria-pressed)', () => {
      const { fixture } = configure({ stubFlows: true });
      const root = fixture.nativeElement as HTMLElement;
      const button = card(root, 'collection');

      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('type')).toBe('button');
      expect(button.getAttribute('aria-pressed')).toBe('false');
      button.focus();
      expect(document.activeElement).toBe(button);
    });
  });
  describe('pending movements card', () => {
    const activeView = (pendingCount: number): PendingMovementsView => ({
      status: 'ACTIVE',
      writeAuthorized: true,
      halted: false,
      pendingCount,
      items: []
    });
    const card = (fixture: ComponentFixture<QuickActionsPageComponent>) => (fixture.nativeElement as HTMLElement).querySelector('[data-testid="qa-card-pending"]') as HTMLButtonElement | null;

    it('is shown to account admins with the pending badge', () => {
      const { fixture, getPending } = configure({ pending: activeView(3) });
      fixture.detectChanges();

      expect(getPending).toHaveBeenCalledWith(1);
      expect(card(fixture)?.textContent).toContain('Gastos e ingresos por confirmar');
      expect(card(fixture)?.querySelector('[data-testid="qa-pending-badge"]')?.textContent?.trim()).toBe('3');
    });

    it('is hidden from members and does not query the automation endpoint', () => {
      const { fixture, getPending } = configure({ role: 'ACCOUNT_MEMBER', pending: activeView(3) });

      expect(card(fixture)).toBeNull();
      expect(getPending).not.toHaveBeenCalled();
    });

    it('shows no badge when there is nothing pending or the automation is not active', () => {
      const none = configure({ pending: activeView(0) });
      expect(card(none.fixture)).not.toBeNull();
      expect(card(none.fixture)?.querySelector('[data-testid="qa-pending-badge"]')).toBeNull();
      TestBed.resetTestingModule();

      const disabled = configure({ pending: { status: 'DISABLED', writeAuthorized: false, halted: false, pendingCount: 0, items: [] } });
      expect(card(disabled.fixture)?.querySelector('[data-testid="qa-pending-badge"]')).toBeNull();
    });

    it('keeps the page working when the pending count fails to load', () => {
      const { fixture } = configure({ pending: 'error' });

      expect(card(fixture)).not.toBeNull();
      expect(card(fixture)?.querySelector('[data-testid="qa-pending-badge"]')).toBeNull();
      expect(fixture.componentInstance.hasExpenseCatalogs()).toBeTrue();
    });

    it('opens the pending panel below and closes it from the panel', () => {
      const { fixture } = configure({ pending: activeView(0) });
      card(fixture)?.click();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      expect(card(fixture)?.getAttribute('aria-expanded')).toBe('true');
      expect(root.querySelector('[data-testid="qa-pending"]')).not.toBeNull();

      (root.querySelector('[data-testid="qa-pending"] .pm-heading button') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(root.querySelector('[data-testid="qa-pending"]')).toBeNull();
    });
  });
});
