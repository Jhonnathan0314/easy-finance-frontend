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
import { ExpensesApiService } from '../../core/expenses/expenses-api.service';
import { AccountStore } from '../../core/state/account.store';
import { DebtPaymentResponseDto, DebtResponseDto, DuplicatePaymentCheckResponse } from '../../shared/models';
import { DebtsPageComponent } from './debts-page.component';
import { additionalMovement, initialMovement, interestOnlyDebt, interestPayment } from './interest-only/interest-only.fixtures';

describe('DebtsPageComponent EF-05 final adjustments (errors, focus, keyboard)', () => {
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

  const key = (target: Element, name: string) => target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));

  afterEach(() => TestBed.resetTestingModule());

  describe('STANDARD mode', () => {
    it('labels STANDARD as «Estándar (cuotas o sin cuotas)» and keeps «Interés periódico sin plazo»', () => {
      const fixture = configure([scheduledDebt]);
      fixture.componentInstance.startCreateDebt();
      fixture.detectChanges();
      const options = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('select[formControlName="repaymentMode"] option')).map((o) => [o.getAttribute('value'), o.textContent?.trim()]);

      expect(options).toEqual([
        ['STANDARD', 'Estándar (cuotas o sin cuotas)'],
        ['INTEREST_ONLY', 'Interés periódico sin plazo']
      ]);
    });

    it('treats a legacy SCHEDULED_INSTALLMENTS response and a missing repaymentMode as STANDARD (no interest-only UI)', () => {
      const legacy = { ...scheduledDebt, repaymentMode: 'SCHEDULED_INSTALLMENTS' } as DebtResponseDto;
      const fixture = configure([legacy, { ...scheduledDebt, id: 2 }]);

      expect(text(fixture)).not.toContain('Interés periódico sin plazo');
      expect(text(fixture)).toContain('Capital pagado');
      expect(fixture.componentInstance.cancelBlockedByPayments(legacy)).toBeFalse();
    });
  });

  describe('translated errors', () => {
    it('shows the Spanish message as main text and the code only as secondary detail when creation fails', () => {
      const fixture = configure([scheduledDebt]);
      api.createManualDebt.and.returnValue(throwError(() => ({ status: 422, error: { code: 'DEBT_INTEREST_RATE_INVALID', message: 'Interest rate is invalid.', status: 422, error: 'UNPROCESSABLE_ENTITY', path: '', timestamp: '', correlationId: null, details: [] } })));
      const component = fixture.componentInstance;
      component.startCreateDebt();
      component.manualDebtForm.patchValue({ name: 'P', totalAmount: 100, repaymentMode: 'INTEREST_ONLY', periodicInterestRatePercent: 1 });
      component.saveManualDebt();
      fixture.detectChanges();

      const panel = (fixture.nativeElement as HTMLElement).querySelector('.error-panel') as HTMLElement;
      expect(panel.querySelector('.error-text')?.textContent).toContain('mayor que 0 %');
      expect(panel.textContent).not.toContain('Interest rate is invalid.');
      expect(panel.querySelector('strong')).toBeNull();
      expect(panel.querySelector('.error-code')?.textContent).toContain('DEBT_INTEREST_RATE_INVALID');
      expect(panel.getAttribute('role')).toBe('alert');
    });

    it('uses a generic Spanish text for unknown codes instead of the English server message', () => {
      const fixture = configure([scheduledDebt]);
      api.createManualDebt.and.returnValue(throwError(() => ({ status: 422, error: { code: 'BRAND_NEW_CODE', message: 'Something English happened.', status: 422, error: 'X', path: '', timestamp: '', correlationId: null, details: [] } })));
      fixture.componentInstance.startCreateDebt();
      fixture.componentInstance.manualDebtForm.patchValue({ name: 'P', totalAmount: 100 });
      fixture.componentInstance.saveManualDebt();
      fixture.detectChanges();

      expect(text(fixture)).toContain('No se pudo completar la operación');
      expect(text(fixture)).not.toContain('Something English happened.');
    });

    it('translates DEBT_INTEREST_ONLY_CANCEL_WITH_ACTIVE_PAYMENTS through friendlyError', () => {
      const fixture = configure([scheduledDebt]);

      expect(fixture.componentInstance.friendlyError('DEBT_INTEREST_ONLY_CANCEL_WITH_ACTIVE_PAYMENTS', 'x')).toContain('Anula primero sus pagos');
      expect(fixture.componentInstance.friendlyError('DEBT_CAPITAL_INCONSISTENT', 'x')).toContain('no cuadran');
    });
  });

  describe('cancel debt with active payments', () => {
    it('does not offer «Cancelar» for an interest-only debt with active payments and explains why', () => {
      const fixture = configure([interestOnlyDebt]);
      const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.debt-card button')).map((b) => b.textContent?.trim());

      expect(buttons).not.toContain('Cancelar');
      expect(text(fixture)).toContain('primero anula sus pagos activos');
    });

    it('offers «Cancelar» for an interest-only debt without payments', () => {
      const clean = { ...interestOnlyDebt, interest: { ...interestOnlyDebt.interest!, interestPaidTotal: 0, interestPaymentsCount: 0 }, capital: { ...interestOnlyDebt.capital!, capitalAmortized: 0 } };
      const fixture = configure([clean]);

      expect(fixture.componentInstance.canCancelDebt(clean)).toBeTrue();
      expect(text(fixture)).not.toContain('primero anula sus pagos activos');
    });

    it('still offers «Cancelar» for STANDARD debts', () => {
      const fixture = configure([scheduledDebt]);

      expect(fixture.componentInstance.canCancelDebt(scheduledDebt)).toBeTrue();
    });
  });

  describe('keyboard and focus', () => {
    it('Escape closes the create-debt form and returns focus to its trigger', fakeAsync(() => {
      const fixture = configure([scheduledDebt]);
      document.body.appendChild(fixture.nativeElement);
      const trigger = (fixture.nativeElement as HTMLElement).querySelector('#create-debt-trigger') as HTMLButtonElement;
      trigger.focus();
      trigger.click();
      fixture.detectChanges();
      tick();
      fixture.detectChanges();

      expect(fixture.componentInstance.showDebtForm()).toBeTrue();
      key((fixture.nativeElement as HTMLElement).querySelector('select[formControlName="repaymentMode"]')!, 'Escape');
      fixture.detectChanges();
      tick();

      expect(fixture.componentInstance.showDebtForm()).toBeFalse();
      expect(document.activeElement).toBe(trigger);
      fixture.nativeElement.remove();
      flush();
    }));

    it('Escape closes the payment form and returns focus to the register-payment button', fakeAsync(() => {
      const fixture = configure([scheduledDebt]);
      document.body.appendChild(fixture.nativeElement);
      openDetail(fixture);
      tick();
      fixture.detectChanges();
      const trigger = (fixture.nativeElement as HTMLElement).querySelector('#detail-register-payment') as HTMLButtonElement;
      trigger.focus();
      trigger.click();
      fixture.detectChanges();
      tick();

      expect(fixture.componentInstance.showPaymentForm()).toBeTrue();
      key((fixture.nativeElement as HTMLElement).querySelector('.payment-form input')!, 'Escape');
      fixture.detectChanges();
      tick();
      fixture.detectChanges();

      expect(fixture.componentInstance.showPaymentForm()).toBeFalse();
      expect(document.activeElement?.id).toBe('detail-register-payment');
      fixture.nativeElement.remove();
      flush();
    }));

    it('labels the create and payment forms and announces success politely', () => {
      const fixture = configure([scheduledDebt]);
      fixture.componentInstance.startCreateDebt();
      fixture.detectChanges();
      const form = (fixture.nativeElement as HTMLElement).querySelector('form.debt-form')!;

      expect(form.getAttribute('aria-labelledby')).toBe('debt-form-title');
      expect(form.querySelector('#debt-form-title')?.textContent).toContain('Crear deuda manual');

      fixture.componentInstance.manualDebtForm.patchValue({ name: 'Ok', totalAmount: 10 });
      fixture.componentInstance.saveManualDebt();
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('.success-panel')?.getAttribute('role')).toBe('status');
    });

    it('shows «Guardando…» and disables the save buttons while saving', () => {
      const fixture = configure([scheduledDebt]);
      fixture.componentInstance.startCreateDebt();
      TestBed.inject(DebtsStore).isSaving.set(true);
      fixture.detectChanges();
      const submit = (fixture.nativeElement as HTMLElement).querySelector('form.debt-form button[type="submit"]') as HTMLButtonElement;

      expect(submit.textContent?.trim()).toBe('Guardando…');
      expect(submit.disabled).toBeTrue();
    });

    it('closes the cash-treatment modal with Escape, exposes dialog semantics and wraps Tab', fakeAsync(() => {
      const payment = { ...interestPayment, cashflowTreatment: 'CASH_OUTFLOW' as const };
      const fixture = configure([scheduledDebt], [payment]);
      document.body.appendChild(fixture.nativeElement);
      openDetail(fixture);
      fixture.componentInstance.startReclassify(payment);
      fixture.detectChanges();
      tick();
      fixture.detectChanges();

      const dialog = (fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]') as HTMLElement;
      expect(dialog.getAttribute('aria-modal')).toBe('true');
      expect(dialog.getAttribute('aria-labelledby')).toBe('reclassify-title');
      expect(dialog.contains(document.activeElement)).toBeTrue();

      const focusables = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), select, textarea'));
      focusables[focusables.length - 1].focus();
      const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      focusables[focusables.length - 1].dispatchEvent(tab);
      expect(tab.defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(focusables[0]);

      key(dialog, 'Escape');
      fixture.detectChanges();
      expect(fixture.componentInstance.reclassifyingPayment()).toBeNull();
      fixture.nativeElement.remove();
      flush();
    }));
  });
});
