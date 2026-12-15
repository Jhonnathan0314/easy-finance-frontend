import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';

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
    clearError: jasmine.Spy;
    isSaving: ReturnType<typeof signal<boolean>>;
    listReconciliationCandidates: jasmine.Spy;
    listProposedPaymentReconciliationCandidates: jasmine.Spy;
    previewReconciliation: jasmine.Spy;
    previewDebtReconciliation: jasmine.Spy;
    reconcilePayment: jasmine.Spy;
  };

  function create(options: { payment?: DebtPaymentResponseDto | null; proposed?: boolean; candidates?: ReconciliationCandidate[] } = {}): ComponentFixture<ReconcileExpenseDialogComponent> {
    store = {
      clearError: jasmine.createSpy('clearError'),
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
    expect(text).toContain('¿Qué representa la diferencia de importe?');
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
    expect(text).not.toContain('Impacto por período');
    expect(text).not.toContain('Salida de caja conciliada');

    component.chooseTreatment('PAYMENT_ONLY');
    fixture.detectChanges();
    text = fixture.nativeElement.textContent as string;
    expect(text).not.toContain('Impacto provisional');
    expect(text).toContain('Impacto por período');
    expect(text).toContain('Salida de caja conciliada');
  }));

  it('asks no decision when the payment is greater than the expense: fixed explanation and treatment chosen automatically', fakeAsync(() => {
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

    expect(fixture.nativeElement.querySelectorAll('input[type=radio]').length).toBe(0);
    expect(fixture.componentInstance.canConfirm()).toBeFalse(); // only reason/acknowledgements missing
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Pagaste más de lo que registraste como gasto; esa diferencia sigue contando en tu caja y en el servicio de la deuda');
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
    expect(text).toContain('2026-06 (período del pago)');
    expect(text).toContain('2026-07 (período del gasto)');
    expect(text).toContain('Rango completo');
    expect(text).toContain('el 28/06/2026');
    expect(text).toContain('el 02/07/2026');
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

    expect(store.clearError).toHaveBeenCalled();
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

  describe('keyboard and accessibility', () => {
    it('declares dialog semantics and focuses the panel on open', fakeAsync(() => {
      const fixture = create();
      flushMicrotasks();
      fixture.detectChanges();
      const panel = fixture.nativeElement.querySelector('.dlg') as HTMLElement;

      expect(panel.getAttribute('role')).toBe('dialog');
      expect(panel.getAttribute('aria-modal')).toBe('true');
      expect(panel.getAttribute('aria-labelledby')).toBe('reconcile-title');
      expect(fixture.nativeElement.querySelector('#reconcile-title')).toBeTruthy();
      expect(panel.getAttribute('tabindex')).toBe('-1');
    }));

    it('keeps Tab and Shift+Tab inside the dialog', fakeAsync(() => {
      const fixture = create();
      flushMicrotasks();
      fixture.detectChanges();
      document.body.appendChild(fixture.nativeElement);
      const panel = fixture.nativeElement.querySelector('.dlg') as HTMLElement;
      const items = Array.from(panel.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea, select')) as HTMLElement[];
      const first = items[0];
      const last = items[items.length - 1];

      last.focus();
      const forward = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      panel.dispatchEvent(forward);
      expect(forward.defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(first);

      const backward = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
      panel.dispatchEvent(backward);
      expect(backward.defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(last);
      fixture.nativeElement.remove();
    }));

    it('returns focus to the element that opened it when destroyed', fakeAsync(() => {
      const opener = document.createElement('button');
      document.body.appendChild(opener);
      opener.focus();
      const fixture = create();
      flushMicrotasks();

      fixture.destroy();

      expect(document.activeElement).toBe(opener);
      opener.remove();
    }));
  });

  describe('usability redesign', () => {
    it('shows "Global" for an expense without participant and never "Participante null"', fakeAsync(() => {
      const fixture = create({ candidates: [candidate(expense(21, 1699633, { participantId: null as unknown as undefined }))] });
      flushMicrotasks();
      fixture.detectChanges();

      const text = fixture.nativeElement.querySelector('.candidate').textContent as string;
      expect(text).toContain('Global');
      expect(text).not.toContain('Participante null');
      expect(text).not.toContain('Participante undefined');
      expect(fixture.componentInstance.participantName(undefined)).toBe('Global');
    }));

    it('hides technical treatment codes also after confirming with a treatment and in the preview card', fakeAsync(() => {
      const fixture = create();
      flushMicrotasks();
      fixture.componentInstance.selectCandidate(candidate(expense(21, 1699633)));
      fixture.componentInstance.chooseTreatment('PAYMENT_PLUS_EXCESS');
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).not.toMatch(/PAYMENT_(ONLY|PLUS_EXCESS)/);
      expect(fixture.nativeElement.querySelectorAll('[title*=PAYMENT_]').length).toBe(0);
    }));

    it('has a fixed header with a close button, a scrollable body and an always-present footer', fakeAsync(() => {
      const fixture = create();
      flushMicrotasks();
      fixture.detectChanges();
      const panel = fixture.nativeElement.querySelector('.dlg') as HTMLElement;
      const children = Array.from(panel.children).map((child) => child.className);

      expect(children).toEqual(['dlg-header', 'dlg-body', 'dlg-footer']);
      expect(panel.querySelector('.dlg-header button[aria-label="Cerrar"]')).toBeTruthy();
      expect(panel.querySelector('.dlg-footer button')?.textContent).toContain('Cancelar');
    }));

    it('closes with the X button, with Escape and by clicking the backdrop, but not while saving', fakeAsync(() => {
      const fixture = create();
      flushMicrotasks();
      const closed = jasmine.createSpy('closed');
      fixture.componentInstance.closed.subscribe(closed);

      (fixture.nativeElement.querySelector('.dlg-close') as HTMLButtonElement).click();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      (fixture.nativeElement.querySelector('.modal-backdrop') as HTMLElement).click();
      expect(closed).toHaveBeenCalledTimes(3);

      store.isSaving.set(true);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closed).toHaveBeenCalledTimes(3);
    }));

    it('lists eligible candidates first, pages them with a visible counter and never drops any', fakeAsync(() => {
      const many = Array.from({ length: 25 }, (_, index) =>
        index % 5 === 0
          ? candidate(expense(100 + index, 500, { description: `Compra ${index}` }), { eligible: false, blockingReasons: ['EXPENSE_RECONCILIATION_EXPENSE_NOT_PAID'] })
          : candidate(expense(100 + index, 1699442 + index, { description: `Compra ${index}` }))
      );
      const fixture = create({ candidates: many });
      flushMicrotasks();
      fixture.detectChanges();
      const component = fixture.componentInstance;
      const items = () => fixture.nativeElement.querySelectorAll('.candidate').length;

      expect(items()).toBe(10);
      expect(fixture.nativeElement.querySelector('.counter').textContent).toContain('Mostrando 10 de 25');
      expect(component.visibleCandidates().every((item) => item.eligible)).toBeTrue();

      component.showMore();
      component.showMore();
      fixture.detectChanges();
      expect(items()).toBe(25);
      expect(fixture.nativeElement.textContent).not.toContain('Mostrar más');
      const tags = fixture.nativeElement.querySelectorAll('.candidate.ineligible .tag');
      expect(tags.length).toBe(5);
      expect(fixture.nativeElement.querySelector('.candidate.ineligible').textContent).toContain('Solo se concilian gastos pagados');

      component.setFilter('compra 7');
      fixture.detectChanges();
      expect(items()).toBe(1);
      expect(fixture.nativeElement.querySelector('.counter').textContent).toContain('Mostrando 1 de 1 (filtrados de 25)');
      component.setFilter('1699444');
      expect(component.filteredCandidates().length).toBe(1);
      component.setFilter('');
      expect(component.filteredCandidates().length).toBe(25);
    }));

    it('loads the server preview automatically on selection and explains it in everyday language', fakeAsync(() => {
      const fixture = create();
      flushMicrotasks();
      fixture.detectChanges();

      (fixture.nativeElement.querySelector('.candidate button') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(store.previewReconciliation).toHaveBeenCalledTimes(1);
      const card = fixture.nativeElement.querySelector('.preview-card') as HTMLElement;
      const text = card.textContent as string;
      expect(text).toContain('Así quedaría');
      expect(text).toContain('Registraste este gasto por');
      expect(text).toContain('Registraste este pago de deuda por');
      expect(text).toContain('La diferencia es');
      expect(text).toContain('$\u00a0191');
      expect(text).toContain('Qué representa esa diferencia');
    }));

    it('shows before/after money, the net flow improvement, debt and budget notes once the difference is defined', fakeAsync(() => {
      const fixture = create();
      flushMicrotasks();
      store.previewReconciliation.and.returnValue(of(preview({ differenceTreatment: 'PAYMENT_ONLY' })));

      fixture.componentInstance.selectCandidate(candidate(expense(21, 1699633)));
      fixture.detectChanges();

      const text = fixture.nativeElement.querySelector('.preview-card').textContent as string;
      expect(text).toContain('Dinero contabilizado');
      expect(text).toContain('Antes');
      expect(text).toContain('Después');
      expect(text).toContain('Mejora de tu flujo neto: $\u00a01.699.633');
      expect(text).toContain('El saldo y los intereses de la deuda no cambian.');
      expect(text).toContain('Tu presupuesto no cambia.');
    }));

    it('presents the treatments as everyday-language cards and never shows the technical codes (PAYMENT_ONLY / PAYMENT_PLUS_EXCESS) anywhere', fakeAsync(() => {
      const fixture = create();
      flushMicrotasks();

      fixture.componentInstance.selectCandidate(candidate(expense(21, 1699633)));
      fixture.detectChanges();

      const titles = Array.from(fixture.nativeElement.querySelectorAll('.option-card strong')).map((node) => (node as HTMLElement).textContent);
      expect(titles).toEqual(['Diferencia al registrar el movimiento', 'Dinero adicional que sí pagué']);
      expect(fixture.nativeElement.textContent).toContain('error de digitación o de redondeo');
      expect(fixture.nativeElement.textContent).toContain('sí salió de tu cuenta');
      const html = fixture.nativeElement.textContent as string; // visible text (radio value attributes are not shown)
      expect(html).not.toContain('PAYMENT_ONLY');
      expect(html).not.toContain('PAYMENT_PLUS_EXCESS');
      expect(fixture.nativeElement.querySelectorAll('.option-card [title]').length).toBe(0);
    }));

    it('shows an updating state while the server refreshes the preview after a treatment change', fakeAsync(() => {
      const fixture = create();
      flushMicrotasks();
      fixture.componentInstance.selectCandidate(candidate(expense(21, 1699633)));
      const pending = new Subject<ReconciliationPreview>();
      store.previewReconciliation.and.returnValue(pending);

      fixture.componentInstance.chooseTreatment('PAYMENT_PLUS_EXCESS');
      fixture.detectChanges();

      expect(fixture.componentInstance.loadingPreview()).toBeTrue();
      expect(fixture.nativeElement.querySelector('.preview-card').getAttribute('aria-busy')).toBe('true');
      expect(fixture.nativeElement.textContent).toContain('Actualizando');
      expect(fixture.componentInstance.confirmBlockReason()).toContain('Actualizando');

      pending.next(preview({ differenceTreatment: 'PAYMENT_PLUS_EXCESS' }));
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.preview-card').getAttribute('aria-busy')).toBe('false');
    }));

    it('with a single allowed treatment (payment above expense) picks it without asking and refreshes the preview', fakeAsync(() => {
      const fixture = create();
      flushMicrotasks();
      store.previewReconciliation.and.callFake((_a: number, _d: number, _p: number, body: { differenceTreatment?: 'PAYMENT_ONLY' | null }) =>
        of(preview({
          differences: { amountDifference: -191, daysDifference: 0, monthDifferent: false, participantDifferent: false, paymentMethodDifferent: false },
          allowedTreatments: ['PAYMENT_ONLY'], treatmentRequired: true, differenceTreatment: body.differenceTreatment ?? null
        })));
      store.previewReconciliation.calls.reset();

      fixture.componentInstance.selectCandidate(candidate(expense(21, 1699251)));
      fixture.detectChanges();

      expect(store.previewReconciliation).toHaveBeenCalledTimes(2);
      expect(store.previewReconciliation.calls.mostRecent().args[3]).toEqual({ expenseId: 21, differenceTreatment: 'PAYMENT_ONLY' });
      expect(fixture.nativeElement.querySelectorAll('input[type=radio]').length).toBe(0);
    }));

    it('explains in the footer why Confirm is disabled, step by step', fakeAsync(() => {
      const fixture = create();
      flushMicrotasks();
      const component = fixture.componentInstance;
      component.selectCandidate(candidate(expense(21, 1699633)));
      fixture.detectChanges();
      const confirm = () => fixture.nativeElement.querySelector('.dlg-footer .btn-success') as HTMLButtonElement;

      expect(component.confirmBlockReason()).toContain('Falta elegir qué representa la diferencia');
      component.chooseTreatment('PAYMENT_ONLY');
      expect(component.confirmBlockReason()).toContain('Falta confirmar: el gasto y el pago tienen importes distintos');
      component.toggleAcknowledgement('AMOUNT');
      expect(component.confirmBlockReason()).toContain('Falta explicar por qué son el mismo movimiento');
      fixture.detectChanges();
      expect(confirm().disabled).toBeTrue();
      expect(fixture.nativeElement.querySelector('.footer-hint').textContent).toContain('Falta explicar');

      component.reason.set('Es la misma cuota');
      fixture.detectChanges();
      expect(component.confirmBlockReason()).toBeNull();
      expect(confirm().disabled).toBeFalse();
      expect(component.step()).toBe(3);
    }));

    it('uses human wording for the required confirmations', fakeAsync(() => {
      const fixture = create();
      flushMicrotasks();
      fixture.componentInstance.selectCandidate(candidate(expense(21, 1699633)));
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.acknowledgements').textContent).toContain('Entiendo que el gasto y el pago tienen importes distintos.');
      expect(fixture.nativeElement.querySelector('textarea').getAttribute('placeholder')).toContain('Ej.:');
      expect(fixture.nativeElement.textContent).toContain('¿Por qué son el mismo movimiento?');
    }));
  });
});
