import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { DebtsStore } from '../../../core/debts/debts.store';
import {
  DebtPaymentResponseDto,
  DebtResponseDto,
  ExpenseResponseDto,
  ReconciliationCandidate,
  ReconciliationPreview
} from '../../../shared/models';
import { ReconcileExpenseDialogComponent } from './reconcile-expense-dialog.component';

describe('ReconcileExpenseDialogComponent (EF-03)', () => {
  const debt = { id: 1, accountId: 1, name: 'Hipoteca sintética', sourceType: 'MANUAL', state: 'ACTIVE' } as DebtResponseDto;
  const payment = {
    id: 2, accountId: 1, debtId: 1, participantId: 7, paymentType: 'INSTALLMENT', amount: 1699442, capitalAmount: 394111, interestAmount: 1305331,
    currency: 'COP', paymentDate: '2026-08-22', status: 'ACTIVE', cashflowTreatment: 'CASH_OUTFLOW'
  } as DebtPaymentResponseDto;

  function expense(id: number, amount: number, extra: Partial<ExpenseResponseDto> = {}): ExpenseResponseDto {
    return {
      id, accountId: 1, categoryId: 3, paymentMethodId: 4, participantId: 7, description: `Gasto sintético ${id}`, amount, currency: 'COP',
      expenseDate: '2026-08-22', paymentState: 'PAID', status: 'ACTIVE', expenseType: 'SIMPLE', sourceType: 'MANUAL', createdAt: '', updatedAt: '', ...extra
    } as ExpenseResponseDto;
  }

  function candidate(e: ExpenseResponseDto, extra: Partial<ReconciliationCandidate> = {}): ReconciliationCandidate {
    return {
      expense: e, eligible: true, blockingReasons: [], amountDifference: e.amount - 1699442, daysDifference: 0, monthDifferent: false,
      sameParticipant: true, samePaymentMethod: true, ...extra
    };
  }

  function preview(overrides: Partial<ReconciliationPreview> = {}): ReconciliationPreview {
    const base: ReconciliationPreview = {
      accountId: 1, debtId: 1, paymentId: 2, expenseId: 21,
      payment: { amount: 1699442, capitalAmount: 394111, interestAmount: 1305331, paymentDate: '2026-08-22', participantId: 7, status: 'ACTIVE', cashflowTreatment: 'CASH_OUTFLOW', hasGeneratedExpense: true },
      expense: expense(21, 1699633), eligible: true, blockingReasons: [],
      differences: { amountDifference: 191, daysDifference: 0, monthDifferent: false, participantDifferent: false, paymentMethodDifferent: false },
      requiredAcknowledgements: ['AMOUNT'], allowedTreatments: ['PAYMENT_ONLY', 'PAYMENT_PLUS_EXCESS'], treatmentRequired: true, differenceTreatment: null,
      amounts: { coveredAmount: 1699442, cashOutflowAmount: 1699442, excessCashAmount: 0, recordDifferenceAmount: 191, paymentAboveExpenseAmount: 0, cashDuplicateRemovedAmount: 1699633 },
      impact: {
        periods: [{ period: '2026-08', cashBefore: 3399075, cashAfter: 1699442, conceptualBefore: 3399075, conceptualAfter: 1699633 }],
        range: { cashBefore: 3399075, cashAfter: 1699442, conceptualBefore: 3399075, conceptualAfter: 1699633 },
        paymentCashDate: '2026-08-22', excessCashDate: null, expensePeriod: '2026-08', paymentPeriod: '2026-08',
        budget: { changes: false, executionAmount: 1699633, categoryId: 3, participantId: 7, period: '2026-08', note: 'La ejecución presupuestal no cambia.' }
      },
      previewFingerprint: 'fp-1'
    };

    return { ...base, ...overrides };
  }

  let store: {
    isSaving: ReturnType<typeof signal<boolean>>;
    listReconciliationCandidates: jasmine.Spy;
    listProposedPaymentReconciliationCandidates: jasmine.Spy;
    previewReconciliation: jasmine.Spy;
    previewDebtReconciliation: jasmine.Spy;
    reconcilePayment: jasmine.Spy;
  };

  function create(options: { payment?: DebtPaymentResponseDto | null; proposed?: boolean; candidates?: ReconciliationCandidate[] } = {}): ComponentFixture<ReconcileExpenseDialogComponent> {
    store = {
      isSaving: signal(false),
      listProposedPaymentReconciliationCandidates: jasmine.createSpy().and.returnValue(of({ paymentBlockingReasons: [], from: '', to: '', candidates: options.candidates ?? [candidate(expense(21, 1699633)), candidate(expense(22, 100, { paymentState: 'PENDING' }), { eligible: false, blockingReasons: ['EXPENSE_RECONCILIATION_EXPENSE_NOT_PAID'] })] })),
      listReconciliationCandidates: jasmine.createSpy().and.returnValue(of({ paymentBlockingReasons: [], from: '', to: '', candidates: options.candidates ?? [candidate(expense(21, 1699633))] })),
      previewReconciliation: jasmine.createSpy().and.callFake((_a: number, _d: number, _p: number, body: { differenceTreatment?: 'PAYMENT_ONLY' | 'PAYMENT_PLUS_EXCESS' | null }) => of(preview({ differenceTreatment: body.differenceTreatment ?? null }))),
      previewDebtReconciliation: jasmine.createSpy().and.callFake((_a: number, _d: number, body: { differenceTreatment?: 'PAYMENT_ONLY' | 'PAYMENT_PLUS_EXCESS' | null }) => of(preview({ paymentId: null, differenceTreatment: body.differenceTreatment ?? null }))),
      reconcilePayment: jasmine.createSpy().and.returnValue(of({ expenseId: 21 }))
    };
    TestBed.configureTestingModule({
      imports: [ReconcileExpenseDialogComponent],
      providers: [{ provide: DebtsStore, useValue: store }]
    });
    const fixture = TestBed.createComponent(ReconcileExpenseDialogComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('debt', debt);
    if (options.proposed) {
      fixture.componentRef.setInput('proposedPayment', { paymentType: 'INSTALLMENT', capitalAmount: 394111, interestAmount: 1305331, paymentDate: '2026-08-22', participantId: 7 });
    } else {
      fixture.componentRef.setInput('payment', options.payment === undefined ? payment : options.payment);
    }
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('searches candidates around the payment date (±10 days) and never calls them duplicates', fakeAsync(() => {
    const fixture = create();
    flushMicrotasks();
    fixture.detectChanges();

    expect(store.listReconciliationCandidates).toHaveBeenCalledWith(1, 1, 2, { from: '2026-08-12', to: '2026-09-01' });
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Gasto sintético 21');
    expect(text).toContain('Conciliar no elimina registros ni modifica el saldo de la deuda');
    expect(text).toContain('no duplicados confirmados');
    expect(text.toLowerCase()).not.toContain('duplicado detectado');
  }));

  it('shows each difference and disables ineligible candidates with their reason', fakeAsync(() => {
    const fixture = create({
      candidates: [
        candidate(expense(31, 1699633), { daysDifference: 3, monthDifferent: true, sameParticipant: false, samePaymentMethod: false }),
        candidate(expense(32, 1699442, { paymentState: 'PENDING' }), { eligible: false, blockingReasons: ['EXPENSE_RECONCILIATION_EXPENSE_NOT_PAID'] })
      ]
    });
    flushMicrotasks();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('mes distinto');
    expect(text).toContain('Participante: distinto');
    expect(text).toContain('Medio de pago: distinto');
    expect(text).toContain('Solo se concilian gastos pagados');
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('.candidate button')) as HTMLButtonElement[];
    expect(buttons[0].disabled).toBeFalse();
    expect(buttons[1].disabled).toBeTrue();
  }));

  it('requests the server preview when a candidate is selected and requires a treatment when amounts differ', fakeAsync(() => {
    const fixture = create();
    flushMicrotasks();
    const component = fixture.componentInstance;

    component.selectCandidate(candidate(expense(21, 1699633)));
    fixture.detectChanges();

    expect(store.previewReconciliation).toHaveBeenCalledWith(1, 1, 2, { expenseId: 21, differenceTreatment: null });
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('¿Cómo se trata la diferencia de importe?');
    expect(fixture.nativeElement.querySelectorAll('input[type=radio]').length).toBe(2);
    component.reason.set('Es la misma cuota de la hipoteca');
    component.toggleAcknowledgement('AMOUNT');
    expect(component.canConfirm()).toBeFalse(); // treatment still not chosen
  }));

  it('marks amounts and impact as provisional until a treatment is chosen, then shows them', fakeAsync(() => {
    const fixture = create();
    flushMicrotasks();
    const component = fixture.componentInstance;

    component.selectCandidate(candidate(expense(21, 1699633)));
    fixture.detectChanges();
    let text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Impacto provisional');
    expect(text).not.toContain('Impacto por periodo');
    expect(text).not.toContain('Salida de caja conciliada');

    component.chooseTreatment('PAYMENT_ONLY');
    fixture.detectChanges();
    text = fixture.nativeElement.textContent as string;
    expect(text).not.toContain('Impacto provisional');
    expect(text).toContain('Impacto por periodo');
    expect(text).toContain('Salida de caja conciliada');
  }));

  it('offers only PAYMENT_ONLY when the payment is greater than the expense and explains it', fakeAsync(() => {
    const fixture = create();
    flushMicrotasks();
    store.previewReconciliation.and.returnValue(of(preview({
      expense: expense(21, 1699442 - 191),
      differences: { amountDifference: -191, daysDifference: 0, monthDifferent: false, participantDifferent: false, paymentMethodDifferent: false },
      allowedTreatments: ['PAYMENT_ONLY'], differenceTreatment: 'PAYMENT_ONLY',
      amounts: { coveredAmount: 1699251, cashOutflowAmount: 1699442, excessCashAmount: 0, recordDifferenceAmount: 0, paymentAboveExpenseAmount: 191, cashDuplicateRemovedAmount: 1699251 }
    })));

    fixture.componentInstance.selectCandidate(candidate(expense(21, 1699251)));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('input[type=radio]').length).toBe(1);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('El pago es mayor que el gasto');
    expect(text).toContain('Pago mayor que el gasto (queda en caja y servicio de deuda)');
  }));

  it('hides the treatment selector and acknowledgements when everything matches', fakeAsync(() => {
    const fixture = create();
    flushMicrotasks();
    store.previewReconciliation.and.returnValue(of(preview({
      expense: expense(21, 1699442), treatmentRequired: false, allowedTreatments: [], requiredAcknowledgements: [],
      differences: { amountDifference: 0, daysDifference: 0, monthDifferent: false, participantDifferent: false, paymentMethodDifferent: false }
    })));
    const component = fixture.componentInstance;

    component.selectCandidate(candidate(expense(21, 1699442)));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('fieldset.treatment')).toBeNull();
    expect(fixture.nativeElement.querySelector('fieldset.acknowledgements')).toBeNull();

    component.reason.set('Misma operación');
    expect(component.canConfirm()).toBeTrue();
  }));

  it('shows the impact by expense period, payment period and full range for different months, with both dates', fakeAsync(() => {
    const fixture = create();
    flushMicrotasks();
    store.previewReconciliation.and.returnValue(of(preview({
      impact: {
        periods: [
          { period: '2026-06', cashBefore: 1699800, cashAfter: 1699800, conceptualBefore: 1699800, conceptualAfter: 0 },
          { period: '2026-07', cashBefore: 1700000, cashAfter: 200, conceptualBefore: 1700000, conceptualAfter: 1700000 }
        ],
        range: { cashBefore: 3399800, cashAfter: 1700000, conceptualBefore: 3399800, conceptualAfter: 1700000 },
        paymentCashDate: '2026-06-28', excessCashDate: '2026-07-02', expensePeriod: '2026-07', paymentPeriod: '2026-06',
        budget: { changes: false, executionAmount: 1700000, categoryId: 3, participantId: 7, period: '2026-07', note: '' }
      },
      differenceTreatment: 'PAYMENT_PLUS_EXCESS',
      amounts: { coveredAmount: 1699800, cashOutflowAmount: 1699800, excessCashAmount: 200, recordDifferenceAmount: 0, paymentAboveExpenseAmount: 0, cashDuplicateRemovedAmount: 1699800 }
    })));

    fixture.componentInstance.selectCandidate(candidate(expense(21, 1700000)));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('2026-06 (periodo del pago)');
    expect(text).toContain('2026-07 (periodo del gasto)');
    expect(text).toContain('Rango completo');
    expect(text).toContain('el 2026-06-28');
    expect(text).toContain('el 2026-07-02');
  }));

  it('re-requests the preview and discards confirmations when the treatment changes', fakeAsync(() => {
    const fixture = create();
    flushMicrotasks();
    const component = fixture.componentInstance;
    component.selectCandidate(candidate(expense(21, 1699633)));
    component.toggleAcknowledgement('AMOUNT');

    component.chooseTreatment('PAYMENT_PLUS_EXCESS');

    expect(store.previewReconciliation).toHaveBeenCalledTimes(2);
    expect(store.previewReconciliation.calls.mostRecent().args[3]).toEqual({ expenseId: 21, differenceTreatment: 'PAYMENT_PLUS_EXCESS' });
    expect(component.acknowledged().size).toBe(0);
  }));

  it('confirms with the preview fingerprint, trimmed reason, treatment and acknowledged differences', fakeAsync(() => {
    const fixture = create();
    flushMicrotasks();
    const component = fixture.componentInstance;
    const reconciled = jasmine.createSpy('reconciled');
    component.reconciled.subscribe(reconciled);
    component.selectCandidate(candidate(expense(21, 1699633)));
    component.chooseTreatment('PAYMENT_ONLY');
    component.toggleAcknowledgement('AMOUNT');
    component.reason.set('  La diferencia es solo de registro  ');

    expect(component.canConfirm()).toBeTrue();
    component.confirm();

    expect(store.reconcilePayment).toHaveBeenCalledWith(1, 1, 2, {
      expenseId: 21,
      reason: 'La diferencia es solo de registro',
      differenceTreatment: 'PAYMENT_ONLY',
      acknowledgedDifferences: ['AMOUNT'],
      previewFingerprint: 'fp-1'
    });
    expect(reconciled).toHaveBeenCalled();
  }));

  it('does not confirm without a valid reason or with missing acknowledgements', fakeAsync(() => {
    const fixture = create();
    flushMicrotasks();
    const component = fixture.componentInstance;
    component.selectCandidate(candidate(expense(21, 1699633)));
    component.chooseTreatment('PAYMENT_ONLY');

    component.reason.set('abc');
    component.toggleAcknowledgement('AMOUNT');
    expect(component.canConfirm()).toBeFalse();

    component.reason.set('Motivo suficiente');
    component.toggleAcknowledgement('AMOUNT'); // un-check
    expect(component.canConfirm()).toBeFalse();
    component.confirm();
    expect(store.reconcilePayment).not.toHaveBeenCalled();
  }));

  it('on a stale preview (409) shows the review message, discards confirmations and asks for a new preview', fakeAsync(() => {
    const fixture = create();
    flushMicrotasks();
    const component = fixture.componentInstance;
    component.selectCandidate(candidate(expense(21, 1699633)));
    component.chooseTreatment('PAYMENT_ONLY');
    component.toggleAcknowledgement('AMOUNT');
    component.reason.set('Motivo suficiente');
    store.reconcilePayment.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'RECONCILIATION_PREVIEW_STALE', message: 'stale' } })));
    store.previewReconciliation.calls.reset();

    component.confirm();
    fixture.detectChanges();

    expect(store.previewReconciliation).toHaveBeenCalledTimes(1);
    expect(component.acknowledged().size).toBe(0);
    expect(component.canConfirm()).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Los datos cambiaron, revise nuevamente');
  }));

  it('shows a mapped message when the backend rejects the link', fakeAsync(() => {
    const fixture = create();
    flushMicrotasks();
    const component = fixture.componentInstance;
    component.selectCandidate(candidate(expense(21, 1699633)));
    component.chooseTreatment('PAYMENT_ONLY');
    component.toggleAcknowledgement('AMOUNT');
    component.reason.set('Motivo suficiente');
    store.reconcilePayment.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'EXPENSE_ALREADY_RECONCILED', message: 'x' } })));

    component.confirm();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Este gasto ya está conciliado con un pago');
  }));

  it('registration flow: uses the server candidates (no local eligibility), previews with the proposed payment and emits the selection without persisting', fakeAsync(() => {
    const fixture = create({ proposed: true, payment: null });
    flushMicrotasks();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const selected = jasmine.createSpy('selected');
    component.selected.subscribe(selected);

    expect(store.listProposedPaymentReconciliationCandidates).toHaveBeenCalledWith(1, 1, {
      paymentDate: '2026-08-22', capitalAmount: 394111, interestAmount: 1305331, paymentType: 'INSTALLMENT', participantId: 7, from: '2026-08-12', to: '2026-09-01'
    });
    expect(store.listReconciliationCandidates).not.toHaveBeenCalled();
    const candidates = component.candidates();
    expect(candidates.find((item) => item.expense.id === 22)?.eligible).toBeFalse();

    component.selectCandidate(candidates[0]);
    expect(store.previewDebtReconciliation).toHaveBeenCalledWith(1, 1, jasmine.objectContaining({ expenseId: 21, proposedPayment: jasmine.objectContaining({ capitalAmount: 394111, interestAmount: 1305331 }) }));
    component.chooseTreatment('PAYMENT_ONLY');
    component.toggleAcknowledgement('AMOUNT');
    component.reason.set('Misma cuota ya digitada');
    component.confirm();

    expect(store.reconcilePayment).not.toHaveBeenCalled();
    expect(selected).toHaveBeenCalledWith(jasmine.objectContaining({ expenseId: 21, previewFingerprint: 'fp-1', differenceTreatment: 'PAYMENT_ONLY' }));
  }));

  it('lets the user widen the range and reloads with the chosen range', fakeAsync(() => {
    const fixture = create({ proposed: true, payment: null });
    flushMicrotasks();
    const component = fixture.componentInstance;
    store.listProposedPaymentReconciliationCandidates.calls.reset();

    component.widenRange();

    expect(store.listProposedPaymentReconciliationCandidates).toHaveBeenCalledTimes(1);
    expect(store.listProposedPaymentReconciliationCandidates.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ from: '2026-08-02', to: '2026-09-11' }));
  }));

  it('blocks selection when the payment itself cannot be reconciled', fakeAsync(() => {
    const fixture = create();
    flushMicrotasks();
    store.listReconciliationCandidates.and.returnValue(of({ paymentBlockingReasons: ['DEBT_PAYMENT_RECONCILIATION_PAYMENT_NOT_CASH_OUTFLOW'], from: '', to: '', candidates: [candidate(expense(21, 1699633))] }));
    fixture.componentInstance.search();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Un pago ya descontado de los ingresos no se puede conciliar');
    const button = fixture.nativeElement.querySelector('.candidate button') as HTMLButtonElement;
    expect(button.disabled).toBeTrue();
  }));
});
