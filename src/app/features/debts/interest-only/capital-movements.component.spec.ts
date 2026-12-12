import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { DebtsApiService } from '../../../core/debts/debts-api.service';
import { DebtsStore } from '../../../core/debts/debts.store';
import { LiquidityStore } from '../../../core/liquidity/liquidity.store';
import { AnalyticsStore } from '../../../core/analytics/analytics.store';
import { CapitalMovementsComponent } from './capital-movements.component';
import { additionalMovement, initialMovement, interestOnlyDebt } from './interest-only.fixtures';

describe('CapitalMovementsComponent', () => {
  let api: jasmine.SpyObj<DebtsApiService>;
  let fixture: ComponentFixture<CapitalMovementsComponent>;
  const foreignIds: number[] = [];

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function click(label: string): void {
    const button = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.trim() === label);
    expect(button).withContext(`botón «${label}»`).toBeTruthy();
    button!.click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    foreignIds.length = 0;
    localStorage.clear();
    api = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', ['listCapitalMovements', 'createCapitalMovement', 'cancelCapitalMovement', 'getDebt', 'listDebts']);
    api.listCapitalMovements.and.returnValue(of([initialMovement, additionalMovement]));
    api.getDebt.and.returnValue(of(interestOnlyDebt));
    TestBed.configureTestingModule({
      providers: [DebtsStore, { provide: LiquidityStore, useValue: { isMethodForeign: (id: number | null | undefined) => !!id && foreignIds.includes(id), loadMethodAccess: () => undefined } }, { provide: DebtsApiService, useValue: api }, { provide: AnalyticsStore, useValue: { clear: () => undefined } }]
    });
    fixture = TestBed.createComponent(CapitalMovementsComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('debt', interestOnlyDebt);
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('lists movements with type, amount, date by precision, status and notes', () => {
    expect(api.listCapitalMovements).toHaveBeenCalledWith(1, 5);
    const content = text();
    expect(content).toContain('Capital inicial');
    expect(content).toContain('Fecha desconocida');
    expect(content).toContain('Ampliación de capital');
    expect(content).toContain('Aprox. dic 2025');
    expect(content).toContain('Diciembre 2025');
    expect(content).toContain('Activo');
    expect(content).toContain('no genera movimiento de caja');
  });

  it('offers cancellation only for active additional disbursements', () => {
    const cancelButtons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Anular');
    expect(cancelButtons.length).toBe(1);

    api.listCapitalMovements.and.returnValue(of([initialMovement, { ...additionalMovement, status: 'CANCELLED' }]));
    fixture.componentRef.setInput('debt', { ...interestOnlyDebt, id: 6 });
    fixture.detectChanges();
    expect(Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).some((b) => b.textContent?.trim() === 'Anular')).toBeFalse();
    expect(text()).toContain('Anulado');
  });

  it('hides write actions when the account cannot write', () => {
    fixture.componentRef.setInput('canWrite', false);
    fixture.detectChanges();

    expect(text()).not.toContain('Registrar ampliación de capital');
    expect(text()).not.toContain('Anular');
  });

  it('registers an additional disbursement with cash effect NONE after confirmation', () => {
    api.createCapitalMovement.and.returnValue(of({ movement: { ...additionalMovement, id: 3 }, debt: { ...interestOnlyDebt, totalAmount: 60000000, remainingAmount: 60000000 } }));
    click('Registrar ampliación de capital');
    const component = fixture.componentInstance;
    component.form.patchValue({ amount: 10000000, datePrecision: 'APPROXIMATE', movementDate: '2026-06-01', notes: ' prueba ' });
    fixture.detectChanges();

    click('Continuar');
    expect(api.createCapitalMovement).not.toHaveBeenCalled();
    expect(text()).toContain('no genera movimiento de caja');

    click('Confirmar ampliación');

    expect(api.createCapitalMovement).toHaveBeenCalledWith(1, 5, {
      movementType: 'ADDITIONAL_DISBURSEMENT',
      amount: 10000000,
      movementDate: '2026-06-01',
      datePrecision: 'APPROXIMATE',
      cashEffect: 'NONE',
      notes: 'prueba',
      idempotencyKey: jasmine.stringMatching(/^.{8,100}$/)
    });
    expect(text()).toContain('Ampliación registrada');
    expect(component.showForm()).toBeFalse();
  });

  it('defaults to NONE (historical) and ignores the date when it is unknown', () => {
    api.createCapitalMovement.and.returnValue(of({ movement: additionalMovement, debt: interestOnlyDebt }));
    click('Registrar ampliación de capital');
    expect(fixture.componentInstance.form.controls.cashEffect.value).toBe('NONE');
    expect(fixture.nativeElement.querySelector('[data-testid="cash-method"]')).toBeNull();
    fixture.componentInstance.form.patchValue({ amount: 5, datePrecision: 'UNKNOWN', movementDate: '2026-01-01' });
    fixture.detectChanges();
    click('Continuar');
    click('Confirmar ampliación');

    const body = api.createCapitalMovement.calls.mostRecent().args[2];
    expect(body.movementDate).toBeNull();
    expect(body.cashEffect).toBe('NONE');
  });

  describe('EF-09: cash effect', () => {
    const methods = [
      { id: 101, accountId: 1, name: 'Débito Bancolombia', description: null, type: 'DEBIT_CARD', status: 'ACTIVE', createdAt: '', updatedAt: '' },
      { id: 102, accountId: 1, name: 'Visa crédito', description: null, type: 'CREDIT_CARD', status: 'ACTIVE', createdAt: '', updatedAt: '' }
    ] as never;
    const members = [
      { participantId: 7, email: 'a@e.com', displayName: 'Admin', role: 'ACCOUNT_ADMIN', status: 'ACTIVE', joinedAt: '' },
      { participantId: 9, email: 'b@e.com', displayName: 'Inactiva', role: 'ACCOUNT_MEMBER', status: 'INACTIVE', joinedAt: '' }
    ] as never;
    const q = (id: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

    function openInflow(): void {
      fixture.componentRef.setInput('paymentMethods', methods);
      fixture.componentRef.setInput('members', members);
      fixture.detectChanges();
      click('Registrar ampliación de capital');
      fixture.componentInstance.form.controls.cashEffect.setValue('CASH_INFLOW');
      fixture.detectChanges();
    }

    it('offers the cash effect with method (no credit cards) and active participants, forcing an exact date', () => {
      openInflow();
      expect(fixture.componentInstance.form.controls.datePrecision.value).toBe('EXACT');
      const methodOptions = Array.from(q('cash-method')!.querySelectorAll('option')).map((o) => o.textContent?.trim());
      expect(methodOptions).toContain('Débito Bancolombia');
      expect(methodOptions).not.toContain('Visa crédito');
      const participantOptions = Array.from(q('cash-participant')!.querySelectorAll('option')).map((o) => o.textContent?.trim());
      expect(participantOptions).toContain('Admin');
      expect(participantOptions).not.toContain('Inactiva');
      expect(q('cash-inflow-hint')?.textContent).toContain('no es un ingreso');
    });

    it('D3: shows the text of the chosen cash effect, never the contradictory one', () => {
      openInflow();
      expect(q('effect-text-inflow')?.textContent).toContain('Préstamo recibido: entra a la liquidez de la cuenta del medio de pago, no es ingreso');
      expect(q('effect-text-none')).toBeNull();
      expect(q('cash-effect-fieldset')?.closest('form')?.textContent).not.toContain('Ampliación histórica');

      fixture.componentInstance.form.controls.cashEffect.setValue('NONE');
      fixture.detectChanges();
      expect(q('effect-text-none')?.textContent).toContain('Ampliación histórica: no genera movimiento de caja');
      expect(q('effect-text-inflow')).toBeNull();
    });

    it('D4: disables methods of a foreign account with a warning; a method without account stays enabled', () => {
      foreignIds.push(101);
      openInflow();
      const option = Array.from(q('cash-method')!.querySelectorAll('option')).find((o) => o.textContent?.includes('Débito Bancolombia')) as HTMLOptionElement;
      expect(option.disabled).toBeTrue();
      expect(option.textContent).toContain('cuenta ajena');
      expect(q('foreign-method-note')?.textContent).toContain('de las que eres titular');
    });

    it('D4: translates the 403 DEBT_FINANCIAL_ACCOUNT_NOT_ALLOWED next to the form', () => {
      api.createCapitalMovement.and.returnValue(throwError(() => ({ status: 403, error: { code: 'DEBT_FINANCIAL_ACCOUNT_NOT_ALLOWED', message: 'English server text.' } })));
      openInflow();
      fixture.componentInstance.form.patchValue({ amount: 5_000_000, movementDate: '2026-12-10', paymentMethodId: 101, participantId: 7 });
      fixture.detectChanges();
      click('Continuar');
      click('Confirmar ampliación');
      expect(text()).toContain('Solo puedes mover cuentas financieras de las que eres titular');
      expect(text()).not.toContain('English server text.');
    });

    it('D4: warns and blocks cancelling a CASH_INFLOW movement of a foreign account', () => {
      foreignIds.push(101);
      api.listCapitalMovements.and.returnValue(of([{ ...additionalMovement, id: 8, cashEffect: 'CASH_INFLOW', movementDate: '2026-12-10', datePrecision: 'EXACT', paymentMethodId: 101, participantId: 7 }]));
      fixture.componentRef.setInput('debt', { ...interestOnlyDebt, id: 78 });
      fixture.detectChanges();
      click('Anular');
      expect(q('cancel-foreign-note')?.textContent).toContain('solo su titular');
      const confirm = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Confirmar anulación') as HTMLButtonElement;
      expect(confirm.disabled).toBeTrue();
    });

    it('D5: shows the already-registered message when the response is a replay, and reads cashReference', () => {
      api.createCapitalMovement.and.returnValue(of({ movement: { ...additionalMovement, cashEffect: 'CASH_INFLOW' }, debt: interestOnlyDebt, replayed: true }));
      openInflow();
      fixture.componentInstance.form.patchValue({ amount: 5_000_000, movementDate: '2026-12-10', paymentMethodId: 101, participantId: 7 });
      fixture.detectChanges();
      click('Continuar');
      click('Confirmar ampliación');
      expect(text()).toContain('ya estaba registrado');
      expect(text()).not.toContain('Préstamo recibido registrado');

      api.listCapitalMovements.and.returnValue(of([{ ...additionalMovement, id: 9, cashNoneReason: 'ALREADY_RECORDED_ELSEWHERE', cashReference: { kind: 'EF_INCOME', id: 33 } }]));
      fixture.componentRef.setInput('debt', { ...interestOnlyDebt, id: 79 });
      fixture.detectChanges();
      expect(q('movement-none-reason')?.textContent).toContain('ingreso #33');
    });

    it('blocks the submit until date, method and participant are set and rejects future dates', () => {
      openInflow();
      fixture.componentInstance.form.patchValue({ amount: 5_000_000 });
      fixture.componentInstance.submitForm();
      fixture.detectChanges();
      expect(q('cash-not-ready')).not.toBeNull();
      expect(fixture.componentInstance.confirming()).toBeFalse();

      fixture.componentInstance.form.patchValue({ movementDate: '2999-01-01', paymentMethodId: 101, participantId: 7 });
      fixture.componentInstance.submitForm();
      fixture.detectChanges();
      expect(q('cash-date-future')).not.toBeNull();
      expect(fixture.componentInstance.confirming()).toBeFalse();
    });

    it('sends CASH_INFLOW with paymentMethodId, participantId and an exact date after confirming', () => {
      api.createCapitalMovement.and.returnValue(of({ movement: { ...additionalMovement, cashEffect: 'CASH_INFLOW' }, debt: interestOnlyDebt }));
      openInflow();
      fixture.componentInstance.form.patchValue({ amount: 5_000_000, movementDate: '2026-12-10', paymentMethodId: 101, participantId: 7, notes: 'Préstamo' });
      fixture.detectChanges();
      click('Continuar');
      expect(text()).toContain('entra a la liquidez');
      click('Confirmar ampliación');

      expect(api.createCapitalMovement).toHaveBeenCalledWith(1, 5, {
        movementType: 'ADDITIONAL_DISBURSEMENT',
        amount: 5_000_000,
        movementDate: '2026-12-10',
        datePrecision: 'EXACT',
        cashEffect: 'CASH_INFLOW',
        notes: 'Préstamo',
        paymentMethodId: 101,
        participantId: 7,
        idempotencyKey: jasmine.stringMatching(/^.{8,100}$/)
      });
      expect(text()).toContain('Préstamo recibido registrado');
    });

    it('sends NONE with a reason and the income reference only for ALREADY_RECORDED_ELSEWHERE', () => {
      api.createCapitalMovement.and.returnValue(of({ movement: additionalMovement, debt: interestOnlyDebt }));
      click('Registrar ampliación de capital');
      fixture.componentInstance.form.patchValue({ amount: 100, cashNoneReason: 'ALREADY_RECORDED_ELSEWHERE', cashReferenceIncomeId: 33 });
      fixture.detectChanges();
      click('Continuar');
      click('Confirmar ampliación');
      const body = api.createCapitalMovement.calls.mostRecent().args[2];
      expect(body.cashEffect).toBe('NONE');
      expect(body.cashNoneReason).toBe('ALREADY_RECORDED_ELSEWHERE');
      expect(body.cashReference).toEqual({ kind: 'EF_INCOME', id: 33 });
      expect(body.paymentMethodId).toBeUndefined();
    });

    for (const [code, fragment] of [
      ['CAPITAL_MOVEMENT_CASH_NOT_READY', 'fecha exacta, medio de pago y participante'],
      ['CAPITAL_MOVEMENT_CASH_BEFORE_OPENING', 'saldo de apertura'],
      ['CAPITAL_MOVEMENT_PAYMENT_METHOD_INVALID', 'no ser una tarjeta de crédito'],
      ['CAPITAL_MOVEMENT_PARTICIPANT_INVALID', 'participante activo'],
      ['CAPITAL_MOVEMENT_DATE_IN_FUTURE', 'no puede ser futura'],
      ['CAPITAL_MOVEMENT_CASH_REFERENCE_INVALID', 'ingreso de referencia'],
      ['CAPITAL_MOVEMENT_CASH_DATA_NOT_ALLOWED', 'solo se usan']
    ]) {
      it(`translates ${code} next to the form without the English server text`, () => {
        api.createCapitalMovement.and.returnValue(throwError(() => ({ status: 422, error: { code, message: 'English server text.' } })));
        openInflow();
        fixture.componentInstance.form.patchValue({ amount: 5, movementDate: '2026-12-10', paymentMethodId: 101, participantId: 7 });
        fixture.detectChanges();
        click('Continuar');
        click('Confirmar ampliación');
        expect(text()).toContain(fragment);
        expect(text()).not.toContain('English server text.');
        expect(text()).not.toContain(code);
      });
    }

    it('lists an existing CASH_INFLOW movement as a loan received, not as an operating income', () => {
      api.listCapitalMovements.and.returnValue(of([{ ...additionalMovement, id: 8, cashEffect: 'CASH_INFLOW', movementDate: '2026-12-10', datePrecision: 'EXACT', paymentMethodId: 101, participantId: 7 }]));
      fixture.componentRef.setInput('debt', { ...interestOnlyDebt, id: 77 });
      fixture.detectChanges();
      expect(q('movement-cash-inflow')?.textContent).toContain('Préstamo recibido con efecto de caja');
      expect(text()).not.toContain('Ampliación histórica: no genera ingreso');
    });
  });

  it('validates amount and exact date before confirming', () => {
    click('Registrar ampliación de capital');
    fixture.componentInstance.form.patchValue({ amount: 0 });
    fixture.componentInstance.submitForm();
    fixture.detectChanges();
    expect(text()).toContain('El monto debe ser mayor a cero.');
    expect(fixture.componentInstance.confirming()).toBeFalse();

    fixture.componentInstance.form.patchValue({ amount: 10, datePrecision: 'EXACT', movementDate: '' });
    fixture.componentInstance.submitForm();
    fixture.detectChanges();
    expect(text()).toContain('Si la fecha es exacta, indica cuál es.');
  });

  it('shows a Spanish message (never the English server text) when creation is rejected with 422', () => {
    api.createCapitalMovement.and.returnValue(throwError(() => ({ status: 422, error: { code: 'CAPITAL_MOVEMENT_DEBT_PAID', message: 'English server text.' } })));
    click('Registrar ampliación de capital');
    fixture.componentInstance.form.patchValue({ amount: 10 });
    fixture.detectChanges();
    click('Continuar');
    click('Confirmar ampliación');

    expect(text()).toContain('ya está liquidada');
    expect(text()).not.toContain('English server text.');
    expect(text()).not.toContain('CAPITAL_MOVEMENT_DEBT_PAID');
    expect(fixture.componentInstance.confirming()).toBeFalse();
  });

  it('cancels an additional disbursement after confirmation', () => {
    api.cancelCapitalMovement.and.returnValue(of(undefined));
    click('Anular');
    expect(api.cancelCapitalMovement).not.toHaveBeenCalled();
    expect(text()).toContain('¿Anular la ampliación');

    click('Confirmar anulación');

    expect(api.cancelCapitalMovement).toHaveBeenCalledWith(1, 5, 2);
    expect(text()).toContain('Ampliación anulada.');
  });

  it('keeps the confirmation open and shows the message when cancellation fails with 422', () => {
    api.cancelCapitalMovement.and.returnValue(throwError(() => ({ status: 422, error: { code: 'CAPITAL_MOVEMENT_CANCEL_EXCEEDS_REMAINING_BALANCE', message: 'English.' } })));
    click('Anular');
    click('Confirmar anulación');

    expect(text()).toContain('capital ya amortizado');
    expect(text()).not.toContain('English.');
    expect(fixture.componentInstance.cancelling()).not.toBeNull();
  });

  it('shows an error when the list cannot be loaded', () => {
    api.listCapitalMovements.and.returnValue(throwError(() => ({ status: 500 })));
    fixture.componentRef.setInput('debt', { ...interestOnlyDebt, id: 9 });
    fixture.detectChanges();

    expect(text()).toContain('No se pudieron cargar los movimientos de capital.');
  });
});
