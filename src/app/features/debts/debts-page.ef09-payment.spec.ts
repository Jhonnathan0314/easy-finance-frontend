import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AnalyticsStore } from '../../core/analytics/analytics.store';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { DebtsApiService } from '../../core/debts/debts-api.service';
import { DebtsStore } from '../../core/debts/debts.store';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { ExpensesApiService } from '../../core/expenses/expenses-api.service';
import { AccountStore } from '../../core/state/account.store';
import { DebtPaymentResponseDto, DebtResponseDto, DuplicatePaymentCheckResponse } from '../../shared/models';
import { DebtsPageComponent } from './debts-page.component';
import { additionalMovement, initialMovement, interestOnlyDebt, interestPayment } from './interest-only/interest-only.fixtures';

describe('DebtsPageComponent EF-09: payment method on debt payments', () => {
  const scheduledDebt: DebtResponseDto = {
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

  let api: jasmine.SpyObj<DebtsApiService>;

  function configure(debts: DebtResponseDto[], payments: DebtPaymentResponseDto[] = [], foreignMethodIds: number[] = []): ComponentFixture<DebtsPageComponent> {
    localStorage.clear();
    api = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', [
      'listDebts',
      'getDebt',
      'listPayments',
      'createManualDebt',
      'registerPayment',
      'listCapitalMovements',
      'createCapitalMovement',
      'cancelCapitalMovement',
      'getInterestProjection',
      'checkPossibleDuplicatePayment'
    ]);
    api.listDebts.and.returnValue(of({ content: debts, page: 0, size: 20, totalElements: debts.length, totalPages: 1 }));
    api.getDebt.and.callFake((_a: number, id: number) => of(debts.find((d) => d.id === id)!));
    api.listPayments.and.returnValue(of({ content: payments, page: 0, size: 20, totalElements: payments.length, totalPages: 1 }));
    api.createManualDebt.and.returnValue(of(interestOnlyDebt));
    api.listCapitalMovements.and.returnValue(of([initialMovement, additionalMovement]));
    api.checkPossibleDuplicatePayment.and.returnValue(of({ possibleMatches: [] } as unknown as DuplicatePaymentCheckResponse));
    api.registerPayment.and.callFake(() => of({ payment: interestPayment, debt: debts[0], createdExpenseId: null }));

    TestBed.configureTestingModule({
      imports: [DebtsPageComponent],
      providers: [
        DebtsStore,
        { provide: LiquidityStore, useValue: { isMethodForeign: (id: number | null | undefined) => !!id && foreignMethodIds.includes(id), loadMethodAccess: () => undefined } },
        { provide: DebtsApiService, useValue: api },
        { provide: AnalyticsStore, useValue: { clear: () => undefined } },
        { provide: AuthStore, useValue: { user: signal({ participantId: 7 }) } },
        {
          provide: AccountStore,
          useValue: {
            selectedAccountId: signal(1),
            selectedAccount: signal({ id: 1, name: 'Casa', status: 'ACTIVE', currentUserRole: 'ACCOUNT_ADMIN' }),
            selectedAccountArchived: signal(false)
          }
        },
        { provide: ExpensesApiService, useValue: { listExpenses: () => of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }) } },
        {
          provide: AccountsApiService,
          useValue: { listMembers: () => of([{ participantId: 7, email: 'admin@example.com', displayName: 'Admin', role: 'ACCOUNT_ADMIN', status: 'ACTIVE', joinedAt: '' }]) }
        },
        {
          provide: CatalogsApiService,
          useValue: {
            listCategories: () => of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }),
            listPaymentMethods: () => of({ content: [{ id: 101, accountId: 1, name: 'Débito Bancolombia', description: null, type: 'DEBIT_CARD', status: 'ACTIVE', createdAt: '', updatedAt: '' }], page: 0, size: 100, totalElements: 1, totalPages: 1 })
          }
        },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } }
      ]
    });

    const fixture = TestBed.createComponent(DebtsPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  const text = (fixture: ComponentFixture<DebtsPageComponent>) => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const el = (fixture: ComponentFixture<DebtsPageComponent>) => fixture.nativeElement as HTMLElement;
  const q = (fixture: ComponentFixture<DebtsPageComponent>, id: string) => el(fixture).querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function openPaymentForm(fixture: ComponentFixture<DebtsPageComponent>): void {
    const debt = TestBed.inject(DebtsStore).debts()[0];
    fixture.componentInstance.selectDebt(debt);
    fixture.detectChanges();
    fixture.componentInstance.startPayment(debt);
    fixture.componentInstance.paymentForm.patchValue({ capitalAmount: 100000, interestAmount: 0, paymentType: 'INSTALLMENT' });
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  it('offers an optional payment method when the payment has no associated expense and sends it as paymentMethodId with CASH_OUTFLOW', () => {
    const fixture = configure([scheduledDebt]);
    openPaymentForm(fixture);
    expect(q(fixture, 'payment-method-field')).not.toBeNull();
    expect(Array.from(q(fixture, 'payment-method-select')!.querySelectorAll('option')).map((o) => o.textContent?.trim())).toEqual(['Sin medio de pago', 'Débito Bancolombia']);

    fixture.componentInstance.paymentForm.patchValue({ cashPaymentMethodId: 101 });
    fixture.componentInstance.savePayment();

    const request = api.registerPayment.calls.mostRecent().args[2];
    expect(request.paymentMethodId).toBe(101);
    expect(request.cashflowTreatment).toBe('CASH_OUTFLOW');
    expect(request.createExpense).toBeFalse();
  });

  it('omits paymentMethodId when no method is chosen', () => {
    const fixture = configure([scheduledDebt]);
    openPaymentForm(fixture);
    fixture.componentInstance.savePayment();

    expect('paymentMethodId' in api.registerPayment.calls.mostRecent().args[2]).toBeFalse();
  });

  it('hides the method and clears it when the payment was already withheld (ALREADY_WITHHELD does not move money)', () => {
    const fixture = configure([scheduledDebt]);
    openPaymentForm(fixture);
    fixture.componentInstance.paymentForm.patchValue({ cashPaymentMethodId: 101 });
    fixture.componentInstance.paymentForm.controls.alreadyWithheld.setValue(true);
    fixture.detectChanges();

    expect(q(fixture, 'payment-method-field')).toBeNull();
    expect(q(fixture, 'withheld-no-method')?.textContent).toContain('no tiene medio de pago');
    expect(fixture.componentInstance.paymentForm.controls.cashPaymentMethodId.value).toBe(0);

    fixture.componentInstance.savePayment();
    const request = api.registerPayment.calls.mostRecent().args[2];
    expect(request.cashflowTreatment).toBe('ALREADY_WITHHELD');
    expect('paymentMethodId' in request).toBeFalse();
  });

  it('does not show the cash method field when a new associated expense is created (that flow has its own method)', () => {
    const fixture = configure([scheduledDebt]);
    openPaymentForm(fixture);
    fixture.componentInstance.setExpenseMode('CREATE');
    fixture.detectChanges();

    expect(q(fixture, 'payment-method-field')).toBeNull();
  });

  for (const [code, fragment] of [
    ['DEBT_PAYMENT_METHOD_NOT_ALLOWED', 'ya descontado de tus ingresos'],
    ['DEBT_PAYMENT_METHOD_INVALID', 'no se puede usar para este pago']
  ]) {
    it(`translates ${code} in the debts panel without the English server text`, () => {
      const fixture = configure([scheduledDebt]);
      api.registerPayment.and.returnValue(throwError(() => ({ status: 422, error: { code, message: 'English server text.', status: 422, error: 'X', path: '', timestamp: '', correlationId: null, details: [] } })));
      openPaymentForm(fixture);
      fixture.componentInstance.paymentForm.patchValue({ cashPaymentMethodId: 101 });
      fixture.componentInstance.savePayment();
      fixture.detectChanges();

      expect(text(fixture)).toContain(fragment);
      expect(text(fixture)).not.toContain('English server text.');
    });
  }

  it('shows the payment method used in the payment history', () => {
    const fixture = configure([scheduledDebt], [{ ...interestPayment, id: 21, debtId: 1, paymentMethodId: 101 }]);
    openPaymentForm(fixture);
    fixture.componentInstance.detailTab.set('history');
    fixture.detectChanges();

    expect(q(fixture, 'payment-method-used')?.textContent).toContain('Débito Bancolombia');
  });

  it('D4: disables payment methods linked to a foreign account and warns (a method without account stays usable)', () => {
    const fixture = configure([scheduledDebt], [], [101]);
    openPaymentForm(fixture);
    const option = Array.from(q(fixture, 'payment-method-select')!.querySelectorAll('option')).find((o) => o.textContent?.includes('Débito Bancolombia')) as HTMLOptionElement;
    expect(option.disabled).toBeTrue();
    expect(option.textContent).toContain('cuenta ajena');
    expect(q(fixture, 'foreign-method-note')?.textContent).toContain('de las que eres titular');
  });

  it('D4: keeps the method enabled and shows no warning when the method is not foreign', () => {
    const fixture = configure([scheduledDebt]);
    openPaymentForm(fixture);
    const option = Array.from(q(fixture, 'payment-method-select')!.querySelectorAll('option')).find((o) => o.textContent?.includes('Débito Bancolombia')) as HTMLOptionElement;
    expect(option.disabled).toBeFalse();
    expect(q(fixture, 'foreign-method-note')).toBeNull();
  });

  it('D4: translates the 403 DEBT_FINANCIAL_ACCOUNT_NOT_ALLOWED when registering a payment', () => {
    const fixture = configure([scheduledDebt]);
    api.registerPayment.and.returnValue(throwError(() => ({ status: 403, error: { code: 'DEBT_FINANCIAL_ACCOUNT_NOT_ALLOWED', message: 'English server text.', status: 403, error: 'X', path: '', timestamp: '', correlationId: null, details: [] } })));
    openPaymentForm(fixture);
    fixture.componentInstance.paymentForm.patchValue({ cashPaymentMethodId: 101 });
    fixture.componentInstance.savePayment();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Solo puedes mover cuentas financieras de las que eres titular');
    expect(text(fixture)).not.toContain('English server text.');
  });

  it('D4: warns and disables edit/delete/treatment for a payment that moved a foreign account', () => {
    const fixture = configure([scheduledDebt], [{ ...interestPayment, id: 21, debtId: 1, paymentMethodId: 101 }], [101]);
    openPaymentForm(fixture);
    fixture.componentInstance.detailTab.set('history');
    fixture.detectChanges();

    expect(q(fixture, 'payment-foreign-note')).not.toBeNull();
    const labels = ['Cambiar tratamiento de caja', 'Editar', 'Eliminar'];
    for (const label of labels) {
      const button = Array.from(el(fixture).querySelectorAll('.payment-row-actions button')).find((b) => b.textContent?.trim() === label) as HTMLButtonElement | undefined;
      expect(button?.disabled).withContext(label).toBeTrue();
    }
  });
});
