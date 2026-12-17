import { DialogService } from '../../shared/dialog/dialog.service';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError, Subject } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { ExpensesApiService } from '../../core/expenses/expenses-api.service';
import { DebtsPersistedFilters, DebtsStore } from '../../core/debts/debts.store';
import { AccountStore } from '../../core/state/account.store';
import {
  AccountMemberResponseDto,
  AccountResponseDto,
  CategoryResponseDto,
  DebtPaymentResponseDto,
  DebtResponseDto,
  DuplicatePaymentMatch,
  PaymentMethodResponseDto
} from '../../shared/models';
import { DebtsPageComponent } from './debts-page.component';

describe('DebtsPageComponent', () => {
  const debt: DebtResponseDto = {
    id: 1,
    accountId: 1,
    participantId: 7,
    originExpenseId: null,
    sourceType: 'MANUAL',
    name: 'Laptop',
    description: null,
    totalAmount: 1200000,
    totalCurrency: 'COP',
    scheduledTotalAmount: 1440000,
    remainingAmount: 800000,
    remainingCurrency: 'COP',
    installmentCount: 12,
    installmentAmount: 100000,
    installmentCurrency: 'COP',
    startDate: '2026-05-12',
    endDate: null,
    state: 'ACTIVE',
    notes: null,
    createdAt: '',
    updatedAt: ''
  };
  const payment: DebtPaymentResponseDto = {
    id: 2,
    accountId: 1,
    debtId: 1,
    participantId: 7,
    paymentType: 'INSTALLMENT',
    amount: 100000,
    capitalAmount: 100000,
    interestAmount: 0,
    currency: 'COP',
    paymentDate: '2026-05-12',
    notes: null,
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: ''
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
  const paymentMethod: PaymentMethodResponseDto = {
    id: 4,
    accountId: 1,
    name: 'Tarjeta',
    description: null,
    type: 'CREDIT_CARD',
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
  const defaultPersistedFilters: DebtsPersistedFilters = {
    debtFilters: {
      state: 'ACTIVE',
      sourceType: null,
      participantId: null,
      from: null,
      to: null,
      sort: 'startDate,desc'
    },
    paymentFilters: {
      from: null,
      to: null,
      paymentType: null,
      status: 'ACTIVE',
      sort: 'paymentDate,desc'
    }
  };

  function configure(
    options: {
      role?: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER';
      archived?: boolean;
      debts?: DebtResponseDto[];
      selectedDebt?: DebtResponseDto | null;
      persistedFilters?: DebtsPersistedFilters;
      createdExpenseId?: number | null;
      categories?: CategoryResponseDto[];
      paymentMethods?: PaymentMethodResponseDto[];
      members?: AccountMemberResponseDto[];
      queryParams?: Record<string, string>;
      payments?: DebtPaymentResponseDto[];
      reclassifyFails?: boolean;
      duplicateMatches?: DuplicatePaymentMatch[];
    } = {}
  ): ComponentFixture<DebtsPageComponent> {
    const account: AccountResponseDto = {
      id: 1,
      name: 'Casa',
      description: null,
      status: options.archived ? 'ARCHIVED' : 'ACTIVE',
      currentUserRole: options.role ?? 'ACCOUNT_ADMIN',
      createdAt: '',
      updatedAt: ''
    };
    const debts = options.debts ?? [debt];
    const selectedDebt = signal<DebtResponseDto | null>(options.selectedDebt ?? null);
    const payments = signal<DebtPaymentResponseDto[]>(options.selectedDebt ? (options.payments ?? [payment]) : []);

    TestBed.configureTestingModule({
      imports: [DebtsPageComponent],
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
          provide: DebtsStore,
          useValue: {
            debts: signal(debts),
            selectedDebt,
            payments,
            isLoadingDebts: signal(false),
            isLoadingPayments: signal(false),
            isSaving: signal(false),
            error: signal(null),
            clearError: jasmine.createSpy('clearError'),
            loadPersistedFilters: jasmine.createSpy('loadPersistedFilters').and.returnValue(options.persistedFilters ?? defaultPersistedFilters),
            clearPersistedFilters: jasmine.createSpy('clearPersistedFilters').and.returnValue(defaultPersistedFilters),
            loadDebts: jasmine.createSpy('loadDebts').and.returnValue(of(debts)),
            getDebt: jasmine.createSpy('getDebt').and.callFake((_accountId: number, debtId: number) => {
              const found = debts.find((item) => item.id === debtId) ?? debt;
              selectedDebt.set(found);
              return of(found);
            }),
            createManualDebt: jasmine.createSpy('createManualDebt').and.returnValue(of(debts)),
            cancelDebt: jasmine.createSpy('cancelDebt').and.returnValue(of([])),
            loadPayments: jasmine.createSpy('loadPayments').and.callFake(() => {
              const currentPayments = options.payments ?? [payment];
              payments.set(currentPayments);
              return of(currentPayments);
            }),
            reclassifyPaymentCashflowTreatment: jasmine
              .createSpy('reclassifyPaymentCashflowTreatment')
              .and.callFake(() => (options.reclassifyFails ? throwError(() => new Error('422')) : of({ ...payment, cashflowTreatment: 'ALREADY_WITHHELD' }))),
            listProposedPaymentReconciliationCandidates: jasmine.createSpy('listProposedPaymentReconciliationCandidates').and.returnValue(of({ paymentBlockingReasons: [], from: '', to: '', candidates: [] })),
            listReconciliationCandidates: jasmine.createSpy('listReconciliationCandidates').and.returnValue(of({ paymentBlockingReasons: [], from: '', to: '', candidates: [] })),
            getPaymentReconciliation: jasmine.createSpy('getPaymentReconciliation').and.returnValue(of({ expenseId: 21, expense: { id: 21, amount: 100000, expenseDate: '2026-05-12', description: 'x' }, differenceTreatment: 'PAYMENT_ONLY', differences: { amountDifference: 0, daysDifference: 0 }, amounts: { cashOutflowAmount: 100000, excessCashAmount: 0, recordDifferenceAmount: 0, paymentAmountAboveExpenseAmount: 0 }, paymentAmount: 100000, paymentDate: '2026-05-12', reconciledAt: '' })),
            updatePayment: jasmine.createSpy('updatePayment').and.returnValue(of({ payment, debt })),
            checkPossibleDuplicatePayment: jasmine
              .createSpy('checkPossibleDuplicatePayment')
              .and.returnValue(of({ possibleMatches: options.duplicateMatches ?? [] })),
            registerPayment: jasmine
              .createSpy('registerPayment')
              .and.returnValue(of({ payment, debt: { ...debt, remainingAmount: 700000 }, createdExpenseId: options.createdExpenseId ?? null }))
          }
        },
        {
          provide: ExpensesApiService,
          useValue: { listExpenses: jasmine.createSpy('listExpenses').and.returnValue(of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 })) }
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
              .and.returnValue(of({ content: options.categories ?? [category], page: 0, size: 100, totalElements: 1, totalPages: 1 })),
            listPaymentMethods: jasmine
              .createSpy('listPaymentMethods')
              .and.returnValue(of({ content: options.paymentMethods ?? [paymentMethod], page: 0, size: 100, totalElements: 1, totalPages: 1 }))
          }
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(options.queryParams ?? {}) } }
        }
      ]
    });

    const fixture = TestBed.createComponent(DebtsPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('validates required fields and minimum amount for manual debt', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startCreateDebt();
    component.manualDebtForm.patchValue({ name: '', totalAmount: 0, startDate: '' });

    expect(component.manualDebtForm.valid).toBeFalse();
    expect(component.manualDebtForm.controls.name.hasError('required')).toBeTrue();
    expect(component.manualDebtForm.controls.totalAmount.hasError('min')).toBeTrue();
  });

  it('requires installment fields as a pair for manual debt', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    component.startCreateDebt();
    component.manualDebtForm.patchValue({ installmentCount: 3, installmentAmount: null });

    expect(component.manualDebtForm.hasError('installmentsPairRequired')).toBeTrue();
  });

  it('lets admin assign an active participant when creating a manual debt', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    component.startCreateDebt();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Participante');
    expect(fixture.nativeElement.textContent).toContain('Member (member@example.com)');

    component.manualDebtForm.patchValue({
      name: 'Deuda familiar',
      totalAmount: 500000,
      startDate: '2026-06-01',
      participantId: '9'
    });
    component.saveManualDebt();

    expect(store.createManualDebt).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({
        name: 'Deuda familiar',
        participantId: 9
      })
    );
  });

  it('falls back to logged participant when creating manual debt without selecting participant', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    component.startCreateDebt();
    component.manualDebtForm.patchValue({
      name: 'Deuda propia',
      totalAmount: 300000,
      startDate: '2026-06-01',
      participantId: ''
    });
    component.saveManualDebt();

    expect(store.createManualDebt).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({
        participantId: 7
      })
    );
  });

  it('limits member participant assignment to themselves', () => {
    const fixture = configure({ role: 'ACCOUNT_MEMBER' });
    const component = fixture.componentInstance;

    expect(component.assignableParticipants().map((item) => item.participantId)).toEqual([7]);
  });

  it('shows inherited participant for derived debts', () => {
    const derivedDebt: DebtResponseDto = {
      ...debt,
      participantId: 9,
      sourceType: 'INSTALLMENT_EXPENSE',
      originExpenseId: 55
    };
    const fixture = configure({ debts: [derivedDebt], selectedDebt: derivedDebt });

    expect(fixture.nativeElement.textContent).toContain('Desde gasto en cuotas');
    expect(fixture.nativeElement.textContent).toContain('Participante heredado');
    expect(fixture.nativeElement.textContent).toContain('El participante se hereda del gasto origen');
    expect(fixture.nativeElement.textContent).toContain('Member (member@example.com)');
    expect(fixture.nativeElement.querySelector('.detail-panel [formcontrolname="participantId"]')).toBeNull();
  });

  it('validates payment amount does not exceed remaining balance', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;

    component.startPayment(debt);
    component.paymentForm.patchValue({ capitalAmount: debt.remainingAmount + 1 });
    component.savePayment();

    expect(component.paymentFormError()).toContain('saldo pendiente');
  });

  it('hides the interest field for capital payments', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;

    component.startPayment(debt);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[formcontrolname="interestAmount"]')).not.toBeNull();

    component.paymentForm.patchValue({ paymentType: 'CAPITAL_PAYMENT' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[formcontrolname="interestAmount"]')).toBeNull();
  });

  it('sends capital and interest amounts when registering an installment payment with interest', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    component.startPayment(debt);
    component.paymentForm.patchValue({ capitalAmount: 80000, interestAmount: 20000 });
    component.savePayment();

    expect(store.registerPayment).toHaveBeenCalledWith(
      1,
      1,
      jasmine.objectContaining({
        paymentType: 'INSTALLMENT',
        capitalAmount: 80000,
        interestAmount: 20000
      })
    );
  });

  it('forces interest to zero when registering a capital payment', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    component.startPayment(debt);
    component.paymentForm.patchValue({ paymentType: 'CAPITAL_PAYMENT', capitalAmount: 50000, interestAmount: 5000 });
    component.savePayment();

    expect(store.registerPayment).toHaveBeenCalledWith(
      1,
      1,
      jasmine.objectContaining({
        paymentType: 'CAPITAL_PAYMENT',
        capitalAmount: 50000,
        interestAmount: 0
      })
    );
  });

  it('allows registering an interest-only payment when capital is zero', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    component.startPayment(debt);
    component.paymentForm.patchValue({ capitalAmount: 0, interestAmount: 15000 });

    expect(component.paymentForm.valid).toBeTrue();

    component.savePayment();

    expect(store.registerPayment).toHaveBeenCalledWith(
      1,
      1,
      jasmine.objectContaining({
        paymentType: 'INSTALLMENT',
        capitalAmount: 0,
        interestAmount: 15000
      })
    );
  });

  it('disables saving when both capital and interest are zero', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;

    component.startPayment(debt);
    component.paymentForm.patchValue({ capitalAmount: 0, interestAmount: 0 });

    expect(component.paymentForm.hasError('paymentAmountRequired')).toBeTrue();
    expect(component.paymentForm.invalid).toBeTrue();
  });

  it('shows a capital/interest breakdown in payment history when interest was paid', () => {
    const paymentWithInterest: DebtPaymentResponseDto = { ...payment, capitalAmount: 80000, interestAmount: 20000, amount: 100000 };
    const fixture = configure({ selectedDebt: debt, payments: [paymentWithInterest] });
    fixture.componentInstance.detailTab.set('history');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Capital:');
    expect(fixture.nativeElement.textContent).toContain('Interes:');
  });

  it('does not show a capital/interest breakdown when no interest was paid', () => {
    const fixture = configure({ selectedDebt: debt, payments: [payment] });
    fixture.componentInstance.detailTab.set('history');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.payment-breakdown')).toBeNull();
  });

  it('splits the debt detail into a summary tab and a payment history tab', () => {
    const fixture = configure({ selectedDebt: debt, payments: [payment] });

    expect(fixture.nativeElement.querySelector('.summary-grid')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.payment-list')).toBeNull();

    fixture.componentInstance.detailTab.set('history');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.summary-grid')).toBeNull();
    expect(fixture.nativeElement.querySelector('.payment-list')).not.toBeNull();
  });

  it('shows debt capital and scheduled total in list and detail', () => {
    const fixture = configure({ selectedDebt: debt });

    expect(fixture.nativeElement.textContent).toContain('Capital pendiente');
    expect(fixture.nativeElement.textContent).toContain('Capital original');
    expect(fixture.nativeElement.textContent).toContain('Total programado');
  });

  it('shows estimated financing cost when scheduled total is greater than original capital', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;

    expect(component.scheduledTotal(debt)).toBe(1440000);
    expect(component.financingCost(debt)).toBe(240000);
    expect(fixture.nativeElement.textContent).toContain('Intereses/costos estimados');
  });

  it('does not show estimated financing cost when scheduled total equals original capital', () => {
    const debtWithoutFinancingCost = { ...debt, scheduledTotalAmount: debt.totalAmount };
    const fixture = configure({ debts: [debtWithoutFinancingCost], selectedDebt: debtWithoutFinancingCost });

    expect(fixture.componentInstance.financingCost(debtWithoutFinancingCost)).toBe(0);
    expect(fixture.nativeElement.textContent).not.toContain('Intereses/costos estimados');
  });

  it('keeps current payment behavior when associated expense is disabled', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    component.startPayment(debt);
    component.paymentForm.patchValue({ capitalAmount: 100000 });
    component.savePayment();

    expect(store.registerPayment).toHaveBeenCalledWith(
      1,
      1,
      jasmine.objectContaining({
        paymentType: 'INSTALLMENT',
        capitalAmount: 100000,
        interestAmount: 0,
        createExpense: false
      })
    );
    expect(store.registerPayment.calls.mostRecent().args[2].categoryId).toBeUndefined();
    expect(store.registerPayment.calls.mostRecent().args[2].paymentMethodId).toBeUndefined();
    expect(store.registerPayment.calls.mostRecent().args[2].expenseDescription).toBeUndefined();
  });

  it('shows associated expense fields when checkbox is enabled', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;

    component.startPayment(debt);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Categoría del gasto');

    component.paymentForm.patchValue({ createExpense: true });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Categoría del gasto');
    expect(fixture.nativeElement.textContent).toContain('Medio de pago del gasto');
    expect(fixture.nativeElement.textContent).toContain('Descripción del gasto');
  });

  it('requires associated expense fields when checkbox is enabled', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;

    component.startPayment(debt);
    component.paymentForm.patchValue({ capitalAmount: 100000, createExpense: true });

    expect(component.paymentForm.hasError('associatedExpenseRequired')).toBeTrue();
    expect(component.paymentForm.valid).toBeFalse();
  });

  it('sends associated expense fields when registering a debt payment', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    component.startPayment(debt);
    component.paymentForm.patchValue({
      capitalAmount: 100000,
      createExpense: true,
      categoryId: 3,
      paymentMethodId: 4,
      expenseDescription: 'Pago deuda laptop'
    });
    component.savePayment();

    expect(store.registerPayment).toHaveBeenCalledWith(
      1,
      1,
      jasmine.objectContaining({
        createExpense: true,
        categoryId: 3,
        paymentMethodId: 4,
        expenseDescription: 'Pago deuda laptop'
      })
    );
  });

  it('sends CASH_OUTFLOW explicitly for normal payments', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    component.startPayment(debt);
    component.paymentForm.patchValue({ capitalAmount: 100000 });
    component.savePayment();

    expect(store.registerPayment.calls.mostRecent().args[2].cashflowTreatment).toBe('CASH_OUTFLOW');
  });

  it('already-withheld option disables the associated expense and sends ALREADY_WITHHELD', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    component.startPayment(debt);
    component.paymentForm.patchValue({ createExpense: true });
    component.paymentForm.patchValue({ alreadyWithheld: true });
    fixture.detectChanges();

    expect(component.paymentForm.controls.createExpense.disabled).toBeTrue();
    expect(component.paymentForm.controls.createExpense.value).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Este pago ya fue descontado de mis ingresos');
    expect(fixture.nativeElement.textContent).toContain('no se contabilizará nuevamente como salida de caja');

    component.paymentForm.patchValue({ capitalAmount: 100000 });
    component.savePayment();

    const request = store.registerPayment.calls.mostRecent().args[2];
    expect(request.cashflowTreatment).toBe('ALREADY_WITHHELD');
    expect(request.createExpense).toBeFalse();
    expect(request.categoryId).toBeUndefined();
  });

  it('turning the withheld option off re-enables the associated expense', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;

    component.startPayment(debt);
    component.paymentForm.patchValue({ alreadyWithheld: true });
    component.paymentForm.patchValue({ alreadyWithheld: false });

    expect(component.paymentForm.controls.createExpense.enabled).toBeTrue();
  });

  it('opens the reclassification modal with payment data and the no-impact notice', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;

    component.startReclassify(payment);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Cambiar tratamiento de caja');
    expect(text).toContain('12/05/2026');
    expect(text).toContain('Salida de caja');
    expect(text).toContain('no modifica el capital, los intereses ni el saldo pendiente');
    expect(component.reclassifyForm.controls.cashflowTreatment.value).toBe('ALREADY_WITHHELD');
  });

  it('requires a reason of 5 to 500 characters after trimming', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    component.startReclassify(payment);
    component.reclassifyForm.patchValue({ reason: '  abc  ' });
    component.confirmReclassify();
    expect(component.reclassifyForm.invalid).toBeTrue();
    expect(store.reclassifyPaymentCashflowTreatment).not.toHaveBeenCalled();

    component.reclassifyForm.patchValue({ reason: 'x'.repeat(501) });
    expect(component.reclassifyForm.invalid).toBeTrue();
  });

  it('sends the trimmed reason, closes the modal and confirms on success', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    component.startReclassify(payment);
    component.reclassifyForm.patchValue({ reason: '  Pago descontado directamente de nómina  ' });
    component.confirmReclassify();

    expect(store.reclassifyPaymentCashflowTreatment).toHaveBeenCalledWith(1, 1, 2, {
      cashflowTreatment: 'ALREADY_WITHHELD',
      reason: 'Pago descontado directamente de nómina'
    });
    expect(component.reclassifyingPayment()).toBeNull();
    expect(component.successMessage()).toBe('Tratamiento de caja actualizado.');
  });

  it('blocks ALREADY_WITHHELD when the payment has an active associated expense', () => {
    const withExpense = { ...payment, hasAssociatedExpense: true };
    const fixture = configure({ selectedDebt: debt, payments: [withExpense] });
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    component.startReclassify(withExpense);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('option[value="ALREADY_WITHHELD"]')?.hasAttribute('disabled')).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('gasto asociado activo');
    component.reclassifyForm.patchValue({ cashflowTreatment: 'ALREADY_WITHHELD', reason: 'Intento con gasto' });
    component.confirmReclassify();
    expect(store.reclassifyPaymentCashflowTreatment).not.toHaveBeenCalled();
    expect(component.reclassifyError()).toContain('gasto asociado activo');
  });

  it('proposes the opposite direction for an already withheld payment', () => {
    const withheld = { ...payment, cashflowTreatment: 'ALREADY_WITHHELD' as const };
    const fixture = configure({ selectedDebt: debt, payments: [withheld] });
    const component = fixture.componentInstance;

    component.startReclassify(withheld);

    expect(component.reclassifyForm.controls.cashflowTreatment.value).toBe('CASH_OUTFLOW');
  });

  it('keeps the modal open and shows an error when the backend rejects the change', () => {
    const fixture = configure({ selectedDebt: debt, reclassifyFails: true });
    const component = fixture.componentInstance;

    component.startReclassify(payment);
    component.reclassifyForm.patchValue({ reason: 'Motivo suficiente' });
    component.confirmReclassify();
    fixture.detectChanges();

    expect(component.reclassifyingPayment()).not.toBeNull();
    expect(component.reclassifyError()).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('hides the reclassification action for cancelled payments and archived accounts', () => {
    const cancelled = { ...payment, status: 'CANCELLED' as const };
    const fixture = configure({ selectedDebt: debt, payments: [cancelled] });
    expect(fixture.nativeElement.textContent).not.toContain('Cambiar tratamiento de caja');
    TestBed.resetTestingModule();
    const archived = configure({ selectedDebt: debt, archived: true });
    expect(archived.nativeElement.textContent).not.toContain('Cambiar tratamiento de caja');
  });

  it('shows success message when backend creates associated expense', () => {
    const fixture = configure({ selectedDebt: debt, createdExpenseId: 21 });
    const component = fixture.componentInstance;

    component.startPayment(debt);
    component.paymentForm.patchValue({
      capitalAmount: 100000,
      createExpense: true,
      categoryId: 3,
      paymentMethodId: 4,
      expenseDescription: 'Pago deuda laptop'
    });
    component.savePayment();

    expect(component.successMessage()).toBe('Pago registrado y gasto asociado creado.');
  });

  it('blocks payment actions for paid or cancelled debts', () => {
    const fixture = configure({ debts: [{ ...debt, state: 'PAID' }] });

    expect(fixture.nativeElement.textContent).not.toContain('Registrar pago');
  });

  it('blocks write actions when account is archived', () => {
    const fixture = configure({ archived: true });

    expect(fixture.nativeElement.textContent).toContain('La cuenta está archivada');
    expect(fixture.nativeElement.textContent).not.toContain('Crear deuda manual');
    expect(fixture.nativeElement.textContent).not.toContain('Registrar pago');
  });

  it('shows cancel for active installment expense debts', () => {
    const fixture = configure({ debts: [{ ...debt, sourceType: 'INSTALLMENT_EXPENSE' }] });

    expect(fixture.nativeElement.textContent).toContain('Cancelar');
  });

  it('allows owner or admin to cancel manual debt', () => {
    const fixture = configure({ role: 'ACCOUNT_MEMBER' });

    expect(fixture.nativeElement.textContent).toContain('Cancelar');
  });

  it('hides cancel for member viewing another participant debt', () => {
    const fixture = configure({ role: 'ACCOUNT_MEMBER', debts: [{ ...debt, participantId: 99 }] });

    expect(fixture.nativeElement.textContent).not.toContain('Cancelar');
  });

  it('hides cancel for paid or cancelled debts', () => {
    const fixture = configure({ debts: [{ ...debt, state: 'PAID' }] });

    expect(fixture.nativeElement.textContent).not.toContain('Cancelar');
  });

  it('asks for confirmation before cancelling debt', async () => {
    const fixture = configure();
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    fixture.componentInstance.cancelDebt(debt);

    await new Promise((resolve) => setTimeout(resolve));
    expect(TestBed.inject(DialogService).confirm).toHaveBeenCalled();
    expect(store.cancelDebt).toHaveBeenCalledWith(1, 1);
  });

  it('does not cancel the debt when the confirmation is dismissed and is destructive', async () => {
    const fixture = configure();
    const confirm = spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(false);
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    fixture.componentInstance.cancelDebt(debt);

    await new Promise((resolve) => setTimeout(resolve));
    expect(confirm.calls.first().args[0].destructive).toBeTrue();
    expect(store.cancelDebt).not.toHaveBeenCalled();
  });

  it('sends a single cancel request while the first one is still in flight', async () => {
    const fixture = configure();
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;
    store.cancelDebt.and.returnValue(new Subject<never>());

    fixture.componentInstance.cancelDebt(debt);
    fixture.componentInstance.cancelDebt(debt);

    await new Promise((resolve) => setTimeout(resolve));
    expect(store.cancelDebt).toHaveBeenCalledTimes(1);
  });

  it('warns before cancelling an installment expense debt', async () => {
    const installmentDebt: DebtResponseDto = { ...debt, sourceType: 'INSTALLMENT_EXPENSE', originExpenseId: 55 };
    const fixture = configure({ debts: [installmentDebt] });
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    fixture.componentInstance.cancelDebt(installmentDebt);

    await new Promise((resolve) => setTimeout(resolve));
    expect(TestBed.inject(DialogService).confirm).toHaveBeenCalledWith(
      jasmine.objectContaining({ message: 'Esta deuda viene de un gasto en cuotas. Al cancelarla también se cancelará el gasto origen y sus impactos de presupuesto. ¿Deseas continuar?', destructive: true })
    );
    expect(store.cancelDebt).toHaveBeenCalledWith(1, 1);
  });

  it('shows a friendly error when a derived debt already has payments', () => {
    const fixture = configure();

    expect(fixture.componentInstance.friendlyError('DERIVED_DEBT_HAS_PAYMENTS', '')).toBe(
      'No se puede cancelar esta deuda porque ya tiene pagos registrados.'
    );
  });

  it('refreshes selected debt after successful cancellation', async () => {
    const fixture = configure({ selectedDebt: debt });
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    fixture.componentInstance.cancelDebt(debt);

    await new Promise((resolve) => setTimeout(resolve));
    expect(store.cancelDebt).toHaveBeenCalledWith(1, 1);
    expect(store.getDebt).toHaveBeenCalledWith(1, 1);
  });

  it('loads persisted filters on init', () => {
    const fixture = configure({
      persistedFilters: {
        debtFilters: {
          state: 'PAID',
          sourceType: 'MANUAL',
          participantId: 7,
          from: '2026-05-01',
          to: '2026-05-31',
          sort: 'startDate,desc'
        },
        paymentFilters: {
          from: '2026-05-10',
          to: '2026-05-20',
          paymentType: 'INSTALLMENT',
          status: 'CANCELLED',
          sort: 'paymentDate,desc'
        }
      }
    });
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    expect(store.loadPersistedFilters).toHaveBeenCalledWith(1);
    expect(component.debtFilterForm.getRawValue()).toEqual({
      state: 'PAID',
      sourceType: 'MANUAL',
      from: '2026-05-01',
      to: '2026-05-31'
    });
    expect(component.paymentFilterForm.getRawValue()).toEqual({
      from: '2026-05-10',
      to: '2026-05-20',
      paymentType: 'INSTALLMENT',
      status: 'CANCELLED'
    });
  });

  it('persists and clears debt filters without losing selected debt', () => {
    const fixture = configure({ selectedDebt: debt });
    const component = fixture.componentInstance;
    const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

    store.loadDebts.calls.reset();
    component.debtFilterForm.patchValue({ state: 'PAID', sourceType: 'MANUAL' });
    component.applyDebtFilters();

    expect(store.loadDebts).toHaveBeenCalledWith(
      1,
      jasmine.objectContaining({ state: 'PAID', sourceType: 'MANUAL', participantId: null }),
      { persist: true }
    );

    store.loadDebts.calls.reset();
    component.clearFilters();

    expect(store.clearPersistedFilters).toHaveBeenCalledWith(1);
    expect(store.loadDebts).toHaveBeenCalledWith(1);
    expect(store.loadPayments).toHaveBeenCalledWith(1, 1);
  });

  it('does not render participant id debt filter', () => {
    const fixture = configure();

    expect(fixture.nativeElement.querySelector('.filters [formcontrolname="participantId"]')).toBeNull();
  });

  it('shows empty state when there are no debts', () => {
    const fixture = configure({ debts: [] });

    expect(fixture.nativeElement.textContent).toContain('Aún no tienes deudas');
  });

  describe('opening a debt from a query param', () => {
    it('selects and opens the debt matching openDebtId on init', () => {
      const fixture = configure({ queryParams: { openDebtId: '1' } });
      const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

      expect(store.getDebt).toHaveBeenCalledWith(1, 1);
      expect(store.loadPayments).toHaveBeenCalledWith(1, 1);
      expect(fixture.componentInstance.selectedDebt()?.id).toBe(1);
    });

    it('does nothing when openDebtId is absent', () => {
      const fixture = configure();
      const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

      expect(store.getDebt).not.toHaveBeenCalled();
      expect(fixture.componentInstance.selectedDebt()).toBeNull();
    });

    it('does nothing when openDebtId is not a valid number', () => {
      const fixture = configure({ queryParams: { openDebtId: 'not-a-number' } });
      const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

      expect(store.getDebt).not.toHaveBeenCalled();
    });
  });

  describe('EF-03 reconciliation', () => {
    const reconciledPayment: DebtPaymentResponseDto = { ...payment, id: 5, reconciledExpenseId: 21 };
    const withheldPayment: DebtPaymentResponseDto = { ...payment, id: 6, cashflowTreatment: 'ALREADY_WITHHELD' };
    const selection = { expenseId: 21, reason: 'Misma cuota', differenceTreatment: 'PAYMENT_ONLY' as const, acknowledgedDifferences: ['AMOUNT' as const], previewFingerprint: 'fp-1' };

    function openHistory(options: Parameters<typeof configure>[0] = {}): ComponentFixture<DebtsPageComponent> {
      const fixture = configure({ selectedDebt: debt, ...options });
      fixture.componentInstance.detailTab.set('history');
      fixture.detectChanges();
      return fixture;
    }

    function buttonTexts(fixture: ComponentFixture<DebtsPageComponent>): string[] {
      return (Array.from(fixture.nativeElement.querySelectorAll('.payment-row-actions button')) as HTMLButtonElement[]).map((button) => button.textContent?.trim() ?? '');
    }

    it('offers "Vincular gasto existente" on an active cash-outflow payment of a manual debt', () => {
      const fixture = openHistory();

      expect(buttonTexts(fixture)).toContain('Vincular gasto existente');
      expect(fixture.componentInstance.canLinkPayment(debt, payment)).toBeTrue();
    });

    it('disables linking with an explanation for already-withheld payments and derived debts', () => {
      const fixture = openHistory({ payments: [withheldPayment] });
      const button = (Array.from(fixture.nativeElement.querySelectorAll('.payment-row-actions button')) as HTMLButtonElement[]).find((item) => item.textContent?.includes('Vincular'));

      expect(button?.disabled).toBeTrue();
      expect(button?.getAttribute('title')).toContain('ya descontado');
      expect(fixture.componentInstance.linkBlockedReason({ ...debt, sourceType: 'INSTALLMENT_EXPENSE', originExpenseId: 9 }, payment)).toContain('deudas manuales');
      expect(fixture.componentInstance.canLinkPayment(debt, withheldPayment)).toBeFalse();
    });

    it('does not offer linking for cancelled payments or archived accounts', () => {
      expect(openHistory({ payments: [{ ...payment, status: 'CANCELLED' }] }).componentInstance.canLinkPayment(debt, { ...payment, status: 'CANCELLED' })).toBeFalse();
      TestBed.resetTestingModule();
      const archived = openHistory({ archived: true });
      expect(archived.componentInstance.canLinkPayment(debt, payment)).toBeFalse();
    });

    it('shows the reconciled badge and permits editing the single payment representation', () => {
      const fixture = openHistory({ payments: [reconciledPayment] });
      const text = fixture.nativeElement.textContent as string;
      const buttons = Array.from(fixture.nativeElement.querySelectorAll('.payment-row-actions button')) as HTMLButtonElement[];
      const byText = (label: string) => buttons.find((button) => button.textContent?.trim() === label);

      expect(text).toContain('Conciliado con gasto #21');
      expect(byText('Ver conciliación')).toBeTruthy();
      expect(byText('Vincular gasto existente')).toBeUndefined();
      expect(byText('Cambiar tratamiento de caja')?.disabled).toBeTrue();
      expect(byText('Eliminar')?.disabled).toBeTrue();
      expect(byText('Eliminar')?.getAttribute('title')).toContain('desvincule primero');
      expect(byText('Editar pago')?.disabled).toBeFalse();
    });

    it('enables financial fields on a reconciled payment and submits the synchronized edit', () => {
      const fixture = openHistory({ payments: [reconciledPayment] });
      const component = fixture.componentInstance;
      const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

      component.startEditPayment(reconciledPayment);
      fixture.detectChanges();

      expect(component.paymentForm.controls.paymentType.enabled).toBeTrue();
      expect(component.paymentForm.controls.capitalAmount.enabled).toBeTrue();
      expect(component.paymentForm.controls.interestAmount.enabled).toBeTrue();
      expect(component.paymentForm.controls.paymentDate.enabled).toBeTrue();
      expect(component.paymentForm.controls.notes.enabled).toBeTrue();
      expect(fixture.nativeElement.textContent).toContain('se aplicarán de forma atómica');

      component.paymentForm.patchValue({ notes: 'Nota actualizada' });
      component.savePayment();

      expect(store.updatePayment).toHaveBeenCalledWith(1, 1, 5, jasmine.objectContaining({
        paymentType: 'INSTALLMENT',
        capitalAmount: 100000,
        interestAmount: 0,
        paymentDate: '2026-05-12',
        notes: 'Nota actualizada',
        paymentMethodId: null,
        expenseDescription: null
      }));
      component.closePaymentForm();
      expect(component.paymentForm.controls.capitalAmount.enabled).toBeTrue();
    });

    it('opens the link dialog and the view dialog from the payment history', () => {
      const fixture = openHistory({ payments: [payment, reconciledPayment] });
      const component = fixture.componentInstance;

      component.startLinkExpense(payment);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('ef-reconcile-expense-dialog')).toBeTruthy();
      expect(fixture.nativeElement.textContent).toContain('Conciliar no elimina registros ni modifica el saldo de la deuda');

      component.linkingPayment.set(null);
      component.viewReconciliation(reconciledPayment);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('ef-reconciliation-detail-dialog')).toBeTruthy();
    });

    it('does not open the link dialog for a payment that cannot be linked', () => {
      const fixture = openHistory({ payments: [withheldPayment] });

      fixture.componentInstance.startLinkExpense(withheldPayment);

      expect(fixture.componentInstance.linkingPayment()).toBeNull();
    });

    it('shows a success message after linking and after unlinking', () => {
      const fixture = openHistory({ payments: [payment] });
      const component = fixture.componentInstance;

      component.onReconciled({ expenseId: 21 } as never);
      expect(component.successMessage()).toContain('conciliado con el gasto #21');
      expect(component.successMessage()).toContain('No se eliminó ni modificó ningún registro');

      component.onUnlinked();
      expect(component.successMessage()).toContain('Conciliación desvinculada');
    });

    it('registers a payment linked to the selected existing expense without creating an associated expense', () => {
      const fixture = configure({ selectedDebt: debt });
      const component = fixture.componentInstance;
      const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

      component.startPayment(debt);
      component.paymentForm.patchValue({ capitalAmount: 100000 });
      component.startSelectExistingExpense();
      expect(component.selectingExistingExpense()).toBeTrue();
      expect(component.proposedPayment()).toEqual(jasmine.objectContaining({ capitalAmount: 100000, paymentDate: today() }));

      component.onExistingExpenseSelected(selection);
      fixture.detectChanges();
      expect(component.selectingExistingExpense()).toBeFalse();
      expect(fixture.nativeElement.textContent).toContain('Se vinculará el gasto existente #21');

      component.savePayment();

      const request = store.registerPayment.calls.mostRecent().args[2];
      expect(request.reconcileExpense).toEqual(selection);
      expect(request.createExpense).toBeFalse();
      expect(request.categoryId).toBeUndefined();
      expect(component.successMessage()).toContain('conciliado con el gasto #21');
      expect(component.selectedReconciliation()).toBeNull();
    });

    it('does not allow selecting an existing expense together with an associated expense or already-withheld', () => {
      const fixture = configure({ selectedDebt: debt });
      const component = fixture.componentInstance;

      component.startPayment(debt);
      component.paymentForm.patchValue({ capitalAmount: 100000, createExpense: true });
      component.startSelectExistingExpense();
      expect(component.selectingExistingExpense()).toBeFalse();

      component.paymentForm.patchValue({ createExpense: false, alreadyWithheld: true });
      component.startSelectExistingExpense();
      expect(component.selectingExistingExpense()).toBeFalse();
    });

    it('drops the selected expense when creating an associated expense, marking withheld, or changing the payment data', () => {
      const fixture = configure({ selectedDebt: debt });
      const component = fixture.componentInstance;

      component.startPayment(debt);
      component.paymentForm.patchValue({ capitalAmount: 100000 });
      component.onExistingExpenseSelected(selection);
      component.paymentForm.patchValue({ createExpense: true });
      expect(component.selectedReconciliation()).toBeNull();

      component.paymentForm.patchValue({ createExpense: false });
      component.onExistingExpenseSelected(selection);
      component.paymentForm.patchValue({ alreadyWithheld: true });
      expect(component.selectedReconciliation()).toBeNull();

      component.paymentForm.patchValue({ alreadyWithheld: false });
      component.onExistingExpenseSelected(selection);
      component.paymentForm.patchValue({ capitalAmount: 120000 });
      expect(component.selectedReconciliation()).toBeNull();

      component.onExistingExpenseSelected(selection);
      component.paymentForm.patchValue({ paymentDate: '2026-05-20' });
      expect(component.selectedReconciliation()).toBeNull();
    });

    it('on a stale preview at registration clears the selection and asks to review again', () => {
      const fixture = configure({ selectedDebt: debt });
      const component = fixture.componentInstance;
      const store = TestBed.inject(DebtsStore) as unknown as { registerPayment: jasmine.Spy; error: ReturnType<typeof signal> };

      component.startPayment(debt);
      component.paymentForm.patchValue({ capitalAmount: 100000 });
      component.onExistingExpenseSelected(selection);
      store.error.set({ code: 'RECONCILIATION_PREVIEW_STALE', message: 'stale' });
      store.registerPayment.and.returnValue(throwError(() => new Error('409')));

      component.savePayment();

      expect(component.selectedReconciliation()).toBeNull();
      expect(component.paymentFormError()).toContain('Los datos cambiaron, revise nuevamente');
      // Un solo mensaje: el aviso queda junto al formulario y se descarta del panel superior.
      expect((store as unknown as { clearError: jasmine.Spy }).clearError).toHaveBeenCalled();
    });

    it('shows an informational duplicate warning that never blocks registering the payment', fakeAsync(() => {
      const match: DuplicatePaymentMatch = {
        expense: { id: 21, accountId: 1, categoryId: 3, paymentMethodId: 4, participantId: 7, description: 'Gasto parecido', amount: 100000, currency: 'COP', expenseDate: '2026-05-12', paymentState: 'PAID', status: 'ACTIVE', expenseType: 'SIMPLE', createdAt: '', updatedAt: '' },
        daysDifference: 0,
        amountDifference: 0
      };
      const fixture = configure({ selectedDebt: debt, duplicateMatches: [match] });
      const component = fixture.componentInstance;
      const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;

      component.startPayment(debt);
      component.paymentForm.patchValue({ capitalAmount: 100000 });
      tick(400);
      fixture.detectChanges();

      expect(store.checkPossibleDuplicatePayment).toHaveBeenCalledWith(1, 1, today(), 100000);
      const warning = fixture.nativeElement.querySelector('.duplicate-warning') as HTMLElement;
      expect(warning.textContent).toContain('solo informativo');
      expect(warning.textContent).toContain('Gasto parecido');
      expect(warning.textContent).toContain('No se consideran duplicados ni impiden registrar el pago');
      expect(component.selectedReconciliation()).toBeNull(); // nothing is auto-selected

      component.savePayment();
      expect(store.registerPayment).toHaveBeenCalled();
    }));

    it('does not warn when there are no possible matches', fakeAsync(() => {
      const fixture = configure({ selectedDebt: debt });
      const component = fixture.componentInstance;

      component.startPayment(debt);
      component.paymentForm.patchValue({ capitalAmount: 100000 });
      tick(400);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.duplicate-warning')).toBeNull();
    }));

    describe('three exclusive expense options when registering a payment', () => {
      function openForm() {
        const fixture = configure({ selectedDebt: debt });
        const component = fixture.componentInstance;
        component.startPayment(debt);
        component.paymentForm.patchValue({ capitalAmount: 100000 });
        fixture.detectChanges();
        return { fixture, component };
      }
      const radios = (fixture: ComponentFixture<DebtsPageComponent>) => Array.from(fixture.nativeElement.querySelectorAll('.expense-mode input[type=radio]')) as HTMLInputElement[];

      it('shows the three clear options with "solo registrar" selected by default', () => {
        const { fixture } = openForm();
        const text = fixture.nativeElement.querySelector('.expense-mode').textContent as string;

        expect(radios(fixture).length).toBe(3);
        expect(text).toContain('Solo registrar el pago');
        expect(text).toContain('Registrar el pago y crear un gasto asociado');
        expect(text).toContain('Registrar el pago y vincular un gasto que ya tengo');
        expect(radios(fixture).map((radio) => radio.checked)).toEqual([true, false, false]);
        expect(fixture.nativeElement.querySelector('input[formControlName=alreadyWithheld]')).toBeTruthy();
      });

      it('creating an associated expense and linking an existing one exclude each other', () => {
        const { fixture, component } = openForm();

        component.setExpenseMode('CREATE');
        fixture.detectChanges();
        expect(component.paymentForm.controls.createExpense.value).toBeTrue();
        expect(fixture.nativeElement.textContent).toContain('Categoría del gasto');
        expect(radios(fixture).map((radio) => radio.checked)).toEqual([false, true, false]);

        component.setExpenseMode('LINK');
        fixture.detectChanges();
        expect(component.paymentForm.controls.createExpense.value).toBeFalse();
        expect(component.selectingExistingExpense()).toBeTrue(); // opens the selector of the server's candidates
        expect(radios(fixture).map((radio) => radio.checked)).toEqual([false, false, true]);

        component.setExpenseMode('NONE');
        expect(component.selectedReconciliation()).toBeNull();
        expect(component.expenseMode()).toBe('NONE');
      });

      it('shows the chosen expense with options to change or remove it', () => {
        const { fixture, component } = openForm();
        component.setExpenseMode('LINK');
        component.onExistingExpenseSelected(selection);
        fixture.detectChanges();
        const block = fixture.nativeElement.querySelector('.selected-existing-expense') as HTMLElement;

        expect(block.textContent).toContain('Se vinculará el gasto existente #21');
        expect(block.textContent).toContain('Cambiar gasto');
        expect(block.textContent).toContain('Quitar');

        component.clearSelectedReconciliation();
        fixture.detectChanges();
        expect(component.expenseMode()).toBe('NONE');
      });

      it('"ya descontado" disables creating and linking with an explanation', () => {
        const { fixture, component } = openForm();
        component.setExpenseMode('CREATE');

        component.paymentForm.patchValue({ alreadyWithheld: true });
        fixture.detectChanges();

        expect(component.expenseMode()).toBe('NONE');
        expect(radios(fixture).map((radio) => radio.disabled)).toEqual([false, true, true]);
        expect(fixture.nativeElement.querySelector('.expense-mode').textContent).toContain('No disponible porque el pago ya fue descontado de tus ingresos');
        component.setExpenseMode('LINK');
        expect(component.selectingExistingExpense()).toBeFalse();
      });

      it('warns when changing the payment data discards the chosen expense', () => {
        const { fixture, component } = openForm();
        component.setExpenseMode('LINK');
        component.onExistingExpenseSelected(selection);

        component.paymentForm.patchValue({ capitalAmount: 120000 });
        fixture.detectChanges();

        expect(component.selectedReconciliation()).toBeNull();
        expect(fixture.nativeElement.textContent).toContain('el gasto elegido se descartó');
        expect(component.expenseMode()).toBe('LINK');
      });

      it('does not save while "vincular" is chosen without an expense', () => {
        const { component } = openForm();
        const store = TestBed.inject(DebtsStore) as jasmine.SpyObj<DebtsStore>;
        component.setExpenseMode('LINK');
        component.selectingExistingExpense.set(false);

        component.savePayment();

        expect(store.registerPayment).not.toHaveBeenCalled();
        expect(component.paymentFormError()).toContain('vincular un gasto que ya tienes');
      });
    });

    it('payment history actions use the app button classes with a compact size', () => {
      const fixture = openHistory({ payments: [payment] });
      const buttons = Array.from(fixture.nativeElement.querySelectorAll('.payment-row-actions button')) as HTMLButtonElement[];

      expect(buttons.length).toBeGreaterThan(0);
      for (const button of buttons) {
        expect(button.classList.contains('btn-sm')).withContext(button.textContent ?? '').toBeTrue();
        expect(button.classList.contains('button') || button.className.includes('btn-')).withContext(button.textContent ?? '').toBeTrue();
      }
    });

    it('maps EF-03 error codes to Spanish messages', () => {
      const component = configure().componentInstance;

      expect(component.friendlyError('DEBT_RECONCILED_CANCEL_NOT_ALLOWED', 'x')).toContain('Desvincule');
      expect(component.friendlyError('DEBT_PAYMENT_RECONCILED_CANCEL_NOT_ALLOWED', 'x')).toContain('Desvincule');
      expect(component.friendlyError('DEBT_PAYMENT_RECONCILED_CASHFLOW_TREATMENT_NOT_ALLOWED', 'x')).toContain('Desvincule');
      expect(component.friendlyError('DEBT_ALREADY_PAID', 'x')).toBe('La deuda ya está pagada.');
    });
  });
});

function today(): string {
  const now = new Date();

  return `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;
}
