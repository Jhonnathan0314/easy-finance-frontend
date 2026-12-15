import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AnalyticsStore } from '../../core/analytics/analytics.store';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { DebtsApiService } from '../../core/debts/debts-api.service';
import { DebtsStore } from '../../core/debts/debts.store';
import { ExpensesApiService } from '../../core/expenses/expenses-api.service';
import { AccountStore } from '../../core/state/account.store';
import { DebtPaymentResponseDto, DebtResponseDto, DuplicatePaymentCheckResponse } from '../../shared/models';
import { DebtsPageComponent } from './debts-page.component';
import { additionalMovement, initialMovement, interestOnlyDebt, interestPayment } from './interest-only/interest-only.fixtures';

describe('DebtsPageComponent EF-05 (interest only)', () => {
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

  function configure(debts: DebtResponseDto[], payments: DebtPaymentResponseDto[] = []): ComponentFixture<DebtsPageComponent> {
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
            listPaymentMethods: () => of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 })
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

  function openDetail(fixture: ComponentFixture<DebtsPageComponent>): void {
    fixture.componentInstance.selectDebt(TestBed.inject(DebtsStore).debts()[0]);
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  describe('creation form', () => {
    it('keeps the default mode identical to before (installment fields, no EF-05 keys in the request)', () => {
      const fixture = configure([scheduledDebt]);
      const component = fixture.componentInstance;

      component.startCreateDebt();
      fixture.detectChanges();
      expect(text(fixture)).toContain('Número de cuotas');
      expect(text(fixture)).toContain('Capital original');
      expect(text(fixture)).not.toContain('Tasa mensual (%)');

      component.manualDebtForm.patchValue({ name: 'Laptop', totalAmount: 1000, startDate: '2026-06-01', installmentCount: 4, installmentAmount: 300 });
      component.saveManualDebt();

      const request = api.createManualDebt.calls.mostRecent().args[1];
      expect(request.installmentCount).toBe(4);
      expect(request.installmentAmount).toBe(300);
      expect(request.repaymentMode).toBe('STANDARD');
      expect('periodicInterestRate' in request).toBeFalse();
    });

    it('shows interest-only fields and hides installments, programmed total and costs', () => {
      const fixture = configure([scheduledDebt]);
      const component = fixture.componentInstance;

      component.startCreateDebt();
      component.manualDebtForm.controls.repaymentMode.setValue('INTEREST_ONLY');
      fixture.detectChanges();
      const content = (fixture.nativeElement.querySelector('form.debt-form') as HTMLElement).textContent ?? '';

      expect(content).toContain('Modalidad de pago');
      expect(content).toContain('Tasa mensual (%)');
      expect(content).toContain('Capital inicial prestado');
      expect(content).toContain('Inicio del historial en el sistema');
      expect(content).toContain('Fecha operativa desde la que se sigue la deuda; no es la fecha del desembolso.');
      expect(content).toContain('Vencimiento (opcional)');
      expect(content).toContain('Fecha original del préstamo (opcional)');
      expect(content).toContain('Fecha del desembolso inicial');
      expect(content).toContain('Sin plazo fijo');
      expect(content).not.toContain('Número de cuotas');
      expect(content).not.toContain('Valor cuota');
      expect(content).not.toContain('Total programado');
    });

    it('requires a rate between 0 and 100 % in interest-only mode and ignores the installment pair', () => {
      const component = configure([scheduledDebt]).componentInstance;

      component.startCreateDebt();
      component.manualDebtForm.patchValue({ name: 'P', totalAmount: 100, repaymentMode: 'INTEREST_ONLY', periodicInterestRatePercent: null });
      expect(component.manualDebtForm.hasError('interestRateRequired')).toBeTrue();
      expect(component.manualDebtForm.hasError('installmentsPairRequired')).toBeFalse();

      component.manualDebtForm.patchValue({ periodicInterestRatePercent: 0 });
      expect(component.manualDebtForm.hasError('interestRateRange')).toBeTrue();
      component.manualDebtForm.patchValue({ periodicInterestRatePercent: 100.5 });
      expect(component.manualDebtForm.hasError('interestRateRange')).toBeTrue();
      component.manualDebtForm.patchValue({ periodicInterestRatePercent: 0.00001 });
      expect(component.manualDebtForm.hasError('interestRateRange')).toBeTrue();
      component.manualDebtForm.patchValue({ periodicInterestRatePercent: 1 });
      expect(component.manualDebtForm.valid).toBeTrue();

      component.manualDebtForm.patchValue({ initialPrincipalDatePrecision: 'EXACT', initialPrincipalDate: '' });
      expect(component.manualDebtForm.hasError('initialPrincipalDateRequired')).toBeTrue();
    });

    it('sends the rate as a fraction and never sends installment fields', () => {
      const component = configure([scheduledDebt]).componentInstance;

      component.startCreateDebt();
      component.manualDebtForm.patchValue({
        name: 'Don Victor',
        totalAmount: 30000000,
        startDate: '2026-02-28',
        repaymentMode: 'INTEREST_ONLY',
        periodicInterestRatePercent: 1,
        originatedOn: '2024-06-01',
        initialPrincipalDatePrecision: 'APPROXIMATE',
        initialPrincipalDate: '2024-06-15',
        installmentCount: 5,
        installmentAmount: 10
      });
      component.saveManualDebt();

      const request = api.createManualDebt.calls.mostRecent().args[1];
      expect(request.repaymentMode).toBe('INTEREST_ONLY');
      expect(request.periodicInterestRate).toBe(0.01);
      expect(request.interestPeriod).toBe('MONTHLY');
      expect(request.originatedOn).toBe('2024-06-01');
      expect(request.initialPrincipalDate).toBe('2024-06-15');
      expect(request.initialPrincipalDatePrecision).toBe('APPROXIMATE');
      expect('installmentCount' in request).toBeFalse();
      expect('installmentAmount' in request).toBeFalse();
    });

    it('converts 1.5 % to 0.015 and drops the date when the precision is unknown', () => {
      const component = configure([scheduledDebt]).componentInstance;

      component.startCreateDebt();
      component.manualDebtForm.patchValue({
        name: 'P',
        totalAmount: 100,
        repaymentMode: 'INTEREST_ONLY',
        periodicInterestRatePercent: 1.5,
        initialPrincipalDatePrecision: 'UNKNOWN',
        initialPrincipalDate: '2024-01-01'
      });
      component.saveManualDebt();

      const request = api.createManualDebt.calls.mostRecent().args[1];
      expect(request.periodicInterestRate).toBe(0.015);
      expect(request.initialPrincipalDate).toBeNull();
      expect(request.originatedOn).toBeNull();
    });

    it('does not submit an interest-only debt without a rate', () => {
      const component = configure([scheduledDebt]).componentInstance;

      component.startCreateDebt();
      component.manualDebtForm.patchValue({ name: 'P', totalAmount: 100, repaymentMode: 'INTEREST_ONLY' });
      component.saveManualDebt();

      expect(api.createManualDebt).not.toHaveBeenCalled();
    });
  });

  describe('card and detail', () => {
    it('shows the interest-only card without programmed total, costs or installments', () => {
      const fixture = configure([interestOnlyDebt]);
      const content = text(fixture);

      expect(content).toContain('Capital pendiente');
      expect(content).toContain('Tasa mensual 1,00 %');
      expect(content).toContain('Interés mensual estimado');
      expect(content).toContain('$\u00a0500.000');
      expect(content).toContain('(informativo; no genera movimientos)');
      expect(content).toContain('Intereses pagados');
      expect(content).toContain('$\u00a06.100.000');
      expect(content).toContain('Capital amortizado');
      expect(content).toContain('Capital total desembolsado');
      expect(content).toContain('Sin plazo fijo');
      expect(content).toContain('Interés periódico sin plazo');
      expect(content).not.toContain('Total programado');
      expect(content).not.toContain('Intereses/costos estimados');
      expect(content).not.toContain('Capital original');
    });

    it('shows the due date instead of "Sin plazo fijo" when it exists', () => {
      const fixture = configure([{ ...interestOnlyDebt, endDate: '2027-12-31' }]);

      expect(text(fixture)).toContain('Vence 31/12/2027');
      expect(text(fixture)).not.toContain('Sin plazo fijo');
    });

    it('shows the interest-only detail with annual rates, breakdown and no scheduled fields', () => {
      const fixture = configure([interestOnlyDebt]);
      openDetail(fixture);
      const content = text(fixture);

      expect(content).toContain('Tasa nominal anual');
      expect(content).toContain('12,00 %');
      expect(content).toContain('Tasa efectiva anual');
      expect(content).toContain('12,6825 %');
      expect(content).toContain('Inicial $\u00a030.000.000 + ampliaciones $\u00a020.000.000');
      expect(content).toContain('15 pagos');
      expect(content).toContain('Inicio del historial en el sistema');
      expect(content).toContain('Fecha operativa; no es la fecha del desembolso.');
      expect(content).not.toContain('Total programado');
      expect(content).not.toContain('Intereses/costos estimados');
      expect(content).not.toContain('Cuotas restantes');
      expect(content).not.toContain('Fecha original del préstamo');
      expect(content).not.toContain('Conviene revisar');
    });

    it('shows the original loan date only when it exists and a discreet notice when capital is inconsistent', () => {
      const fixture = configure([{ ...interestOnlyDebt, originatedOn: '2024-06-01', capital: { ...interestOnlyDebt.capital!, consistent: false } }]);
      openDetail(fixture);

      expect(text(fixture)).toContain('Fecha original del préstamo');
      expect(text(fixture)).toContain('2024-06-01');
      expect(text(fixture)).toContain('Conviene revisar esta deuda');
    });

    it('falls back to totals when the interest/capital blocks are absent', () => {
      const fixture = configure([{ ...interestOnlyDebt, interest: null, capital: null }]);
      openDetail(fixture);

      expect(text(fixture)).toContain('Inicial $\u00a050.000.000 + ampliaciones $\u00a00');
      expect(text(fixture)).toContain('$\u00a0500.000');
      expect(text(fixture)).not.toContain('Tasa nominal anual');
    });

    it('renders a scheduled debt exactly as before, with no interest-only sections', () => {
      const fixture = configure([scheduledDebt]);
      openDetail(fixture);
      const content = text(fixture);

      expect(content).toContain('Total programado');
      expect(content).toContain('Intereses/costos estimados');
      expect(content).toContain('Capital original');
      expect(content).not.toContain('Movimientos de capital');
      expect(content).not.toContain('¿Y si abono');
      expect(content).not.toContain('Tasa mensual');
      expect(api.listCapitalMovements).not.toHaveBeenCalled();
    });

    it('treats a legacy payload without repaymentMode as a scheduled debt', () => {
      const legacy = { ...scheduledDebt };
      delete (legacy as Partial<DebtResponseDto>).repaymentMode;
      const fixture = configure([legacy]);

      expect(text(fixture)).toContain('Total programado');
      expect(text(fixture)).not.toContain('Interés periódico sin plazo');
    });

    it('lists capital movements and the simulator inside the interest-only detail', () => {
      const fixture = configure([interestOnlyDebt]);
      openDetail(fixture);

      expect(api.listCapitalMovements).toHaveBeenCalledWith(1, 5);
      expect(text(fixture)).toContain('Movimientos de capital');
      expect(text(fixture)).toContain('Registrar ampliación de capital');
      expect(text(fixture)).toContain('¿Y si abono…?');
    });

    it('does not show movements or the simulator for a paid interest-only debt', () => {
      const fixture = configure([{ ...interestOnlyDebt, state: 'PAID', remainingAmount: 0 }]);
      openDetail(fixture);

      expect(text(fixture)).not.toContain('Movimientos de capital');
      expect(text(fixture)).not.toContain('¿Y si abono');
    });
  });

  describe('payments', () => {
    it('preselects "Cuota" with zero capital and the expected interest as an editable suggestion', () => {
      const fixture = configure([interestOnlyDebt]);
      const component = fixture.componentInstance;
      openDetail(fixture);

      component.startPayment(interestOnlyDebt);
      fixture.detectChanges();

      expect(component.paymentForm.controls.paymentType.value).toBe('INSTALLMENT');
      expect(component.paymentForm.controls.capitalAmount.value).toBe(0);
      expect(component.paymentForm.controls.interestAmount.value).toBe(500000);
      expect(text(fixture)).toContain('Abono a capital');
      expect(text(fixture)).toContain('vincular un gasto que ya tengo');
      expect(text(fixture)).toContain('Sugerimos el interés mensual estimado');

      component.paymentForm.patchValue({ interestAmount: 300000 });
      expect(component.paymentForm.valid).toBeTrue();
      component.savePayment();
      const request = api.registerPayment.calls.mostRecent().args[2];
      expect(request.interestAmount).toBe(300000);
      expect(request.capitalAmount).toBe(0);
    });

    it('does not validate the interest against the expected value or the current capital', () => {
      const fixture = configure([interestOnlyDebt]);
      const component = fixture.componentInstance;
      openDetail(fixture);

      component.startPayment(interestOnlyDebt);
      component.paymentForm.patchValue({ interestAmount: 123 });
      fixture.detectChanges();
      expect(component.paymentForm.valid).toBeTrue();
      component.paymentForm.patchValue({ interestAmount: 99999999 });
      expect(component.paymentForm.valid).toBeTrue();
      expect(text(fixture)).not.toContain('difiere');
    });

    it('allows a capital payment in interest-only mode ignoring the interest field', () => {
      const fixture = configure([interestOnlyDebt]);
      const component = fixture.componentInstance;
      openDetail(fixture);

      component.startPayment(interestOnlyDebt);
      component.paymentForm.patchValue({ paymentType: 'CAPITAL_PAYMENT', capitalAmount: 10000000 });
      component.savePayment();

      const request = api.registerPayment.calls.mostRecent().args[2];
      expect(request.paymentType).toBe('CAPITAL_PAYMENT');
      expect(request.capitalAmount).toBe(10000000);
      expect(request.interestAmount).toBe(0);
    });

    it('does not suggest interest for a scheduled debt', () => {
      const fixture = configure([scheduledDebt]);
      const component = fixture.componentInstance;
      openDetail(fixture);

      component.startPayment(scheduledDebt);

      expect(component.paymentForm.controls.interestAmount.value).toBe(0);
      expect(text(fixture)).not.toContain('Sugerimos el interés');
    });

    it('labels the payment history with the payment kind only for interest-only debts', () => {
      const payments: DebtPaymentResponseDto[] = [
        interestPayment,
        { ...interestPayment, id: 12, paymentKind: 'CAPITAL_ONLY', capitalAmount: 10000000, interestAmount: 0, amount: 10000000 },
        { ...interestPayment, id: 13, paymentKind: 'MIXED', capitalAmount: 1000000, interestAmount: 400000, amount: 1400000 }
      ];
      const fixture = configure([interestOnlyDebt], payments);
      openDetail(fixture);
      fixture.componentInstance.detailTab.set('history');
      fixture.detectChanges();
      const content = text(fixture);

      expect(content).toContain('Solo intereses');
      expect(content).toContain('Mixto');
      expect((content.match(/Abono a capital/g) ?? []).length).toBeGreaterThanOrEqual(1);
    });

    it('does not add the payment kind label to scheduled debts even if the backend sends it', () => {
      const fixture = configure([scheduledDebt], [{ ...interestPayment, debtId: 1, paymentKind: 'MIXED' }]);
      openDetail(fixture);
      fixture.componentInstance.detailTab.set('history');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.badge-kind')).toBeNull();
    });
  });
});
