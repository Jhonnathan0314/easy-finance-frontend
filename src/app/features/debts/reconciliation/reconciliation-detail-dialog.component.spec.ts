import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { DebtsStore } from '../../../core/debts/debts.store';
import { DebtPaymentReconciliation, DebtPaymentResponseDto, DebtResponseDto, ExpenseResponseDto } from '../../../shared/models';
import { ReconciliationDetailDialogComponent } from './reconciliation-detail-dialog.component';

describe('ReconciliationDetailDialogComponent (EF-03)', () => {
  const debt = { id: 1, name: 'Hipoteca sintética' } as DebtResponseDto;
  const payment = { id: 2, accountId: 1, debtId: 1, reconciledExpenseId: 21 } as DebtPaymentResponseDto;
  const reconciliation: DebtPaymentReconciliation = {
    accountId: 1, debtId: 1, paymentId: 2, expenseId: 21,
    expense: { id: 21, description: 'Cuota sintética', amount: 1699633, expenseDate: '2026-08-22' } as ExpenseResponseDto,
    differenceTreatment: 'PAYMENT_PLUS_EXCESS', reconciledAt: '2026-12-10T10:00:00Z', reconciledBy: 1,
    differences: { amountDifference: 191, daysDifference: 0, monthDifferent: false, participantDifferent: false, paymentMethodDifferent: false },
    amounts: { coveredAmount: 1699442, cashOutflowAmount: 1699442, excessCashAmount: 191, recordDifferenceAmount: 0, paymentAboveExpenseAmount: 0, cashDuplicateRemovedAmount: 1699442 },
    paymentAmount: 1699442, paymentDate: '2026-08-22'
  };
  let store: { clearError: jasmine.Spy; isSaving: ReturnType<typeof signal<boolean>>; getPaymentReconciliation: jasmine.Spy; unlinkPaymentReconciliation: jasmine.Spy };

  function create(canWrite = true): ComponentFixture<ReconciliationDetailDialogComponent> {
    store = {
      clearError: jasmine.createSpy('clearError'),
      isSaving: signal(false),
      getPaymentReconciliation: jasmine.createSpy().and.returnValue(of(reconciliation)),
      unlinkPaymentReconciliation: jasmine.createSpy().and.returnValue(of(undefined))
    };
    TestBed.configureTestingModule({ imports: [ReconciliationDetailDialogComponent], providers: [{ provide: DebtsStore, useValue: store }] });
    const fixture = TestBed.createComponent(ReconciliationDetailDialogComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('debt', debt);
    fixture.componentRef.setInput('payment', payment);
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('shows both records, the treatment and the excess paid', () => {
    const fixture = create();
    const text = fixture.nativeElement.textContent as string;

    expect(store.getPaymentReconciliation).toHaveBeenCalledWith(1, 1, 2);
    expect(text).toContain('Gasto #21');
    expect(text).toContain('Pago #2');
    expect(text).toContain('Dinero adicional que sí se pagó');
    expect(fixture.nativeElement.innerHTML).not.toMatch(/PAYMENT_(ONLY|PLUS_EXCESS)/);
    expect(text).toContain('Excedente pagado (caja adicional)');
    expect(text).toContain('Conciliar no elimina registros ni modifica el saldo de la deuda');
  });

  it('requires a reason of 5 to 500 characters to unlink and sends it trimmed', () => {
    const fixture = create();
    const component = fixture.componentInstance;
    const unlinked = jasmine.createSpy('unlinked');
    component.unlinked.subscribe(unlinked);

    component.reason.set('abc');
    component.unlink();
    expect(store.unlinkPaymentReconciliation).not.toHaveBeenCalled();

    component.reason.set('  Vínculo equivocado  ');
    component.unlink();
    expect(store.unlinkPaymentReconciliation).toHaveBeenCalledWith(1, 1, 2, { reason: 'Vínculo equivocado', expenseId: 21, reconciledAt: '2026-12-10T10:00:00Z' });
    expect(unlinked).toHaveBeenCalled();
  });

  it('shows the mapped error and stays open when unlinking fails', () => {
    const fixture = create();
    store.unlinkPaymentReconciliation.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404, error: { code: 'DEBT_PAYMENT_RECONCILIATION_NOT_FOUND', message: 'x' } })));
    fixture.componentInstance.reason.set('Vínculo equivocado');

    fixture.componentInstance.unlink();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('El pago no tiene una conciliación vigente');
  });

  it('on a stale link (409) shows the message and reloads the current link', () => {
    const fixture = create();
    store.unlinkPaymentReconciliation.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'RECONCILIATION_LINK_STALE', message: 'x' } })));
    fixture.componentInstance.reason.set('Vínculo equivocado');
    store.getPaymentReconciliation.calls.reset();

    fixture.componentInstance.unlink();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('La conciliación cambió mientras la revisabas; vuelve a abrirla');
    expect(store.getPaymentReconciliation).toHaveBeenCalledTimes(1);
    // El mensaje queda en el diálogo: se descarta la copia del panel superior de Deudas (un solo mensaje por error).
    expect(store.clearError).toHaveBeenCalled();
  });

  it('does not offer unlinking when the account is read-only', () => {
    const fixture = create(false);

    expect(fixture.nativeElement.querySelector('button.btn-danger')).toBeNull();
    expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
  });
});
