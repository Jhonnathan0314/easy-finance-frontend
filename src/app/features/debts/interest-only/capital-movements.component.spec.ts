import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { DebtsApiService } from '../../../core/debts/debts-api.service';
import { DebtsStore } from '../../../core/debts/debts.store';
import { AnalyticsStore } from '../../../core/analytics/analytics.store';
import { CapitalMovementsComponent } from './capital-movements.component';
import { additionalMovement, initialMovement, interestOnlyDebt } from './interest-only.fixtures';

describe('CapitalMovementsComponent', () => {
  let api: jasmine.SpyObj<DebtsApiService>;
  let fixture: ComponentFixture<CapitalMovementsComponent>;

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
    localStorage.clear();
    api = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', ['listCapitalMovements', 'createCapitalMovement', 'cancelCapitalMovement', 'getDebt', 'listDebts']);
    api.listCapitalMovements.and.returnValue(of([initialMovement, additionalMovement]));
    api.getDebt.and.returnValue(of(interestOnlyDebt));
    TestBed.configureTestingModule({
      providers: [DebtsStore, { provide: DebtsApiService, useValue: api }, { provide: AnalyticsStore, useValue: { clear: () => undefined } }]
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
    expect(content).toContain('Fecha aproximada: 2025-12-01');
    expect(content).toContain('Diciembre 2025');
    expect(content).toContain('Activo');
    expect(content).toContain('no genera ingreso ni movimiento de caja');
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
    expect(text()).toContain('no genera ingreso ni movimiento de caja');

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

  it('never offers CASH_INFLOW and ignores the date when it is unknown', () => {
    api.createCapitalMovement.and.returnValue(of({ movement: additionalMovement, debt: interestOnlyDebt }));
    click('Registrar ampliación de capital');
    expect(fixture.nativeElement.innerHTML).not.toContain('CASH_INFLOW');
    fixture.componentInstance.form.patchValue({ amount: 5, datePrecision: 'UNKNOWN', movementDate: '2026-01-01' });
    fixture.detectChanges();
    click('Continuar');
    click('Confirmar ampliación');

    const body = api.createCapitalMovement.calls.mostRecent().args[2];
    expect(body.movementDate).toBeNull();
    expect(body.cashEffect).toBe('NONE');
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
