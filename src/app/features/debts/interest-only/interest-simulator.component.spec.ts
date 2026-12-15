import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';

import { DebtsApiService } from '../../../core/debts/debts-api.service';
import { DebtsStore } from '../../../core/debts/debts.store';
import { AnalyticsStore } from '../../../core/analytics/analytics.store';
import { InterestSimulatorComponent } from './interest-simulator.component';
import { InterestProjectionResponse } from '../../../shared/models';
import { interestOnlyDebt } from './interest-only.fixtures';

describe('InterestSimulatorComponent', () => {
  let api: jasmine.SpyObj<DebtsApiService>;
  let fixture: ComponentFixture<InterestSimulatorComponent>;

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    localStorage.clear();
    api = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', ['getInterestProjection', 'registerPayment', 'createCapitalMovement']);
    TestBed.configureTestingModule({
      providers: [DebtsStore, { provide: DebtsApiService, useValue: api }, { provide: AnalyticsStore, useValue: { clear: () => undefined } }]
    });
    fixture = TestBed.createComponent(InterestSimulatorComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('debt', interestOnlyDebt);
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('shows resulting balance, monthly interest and saving without registering anything', () => {
    api.getInterestProjection.and.returnValue(
      of({ currentBalance: 50000000, periodicInterestRate: 0.01, expectedInterest: 500000, extraCapital: 10000000, balanceAfter: 40000000, expectedInterestAfter: 400000, monthlySaving: 100000 })
    );
    fixture.componentInstance.extra.setValue(10000000);

    fixture.componentInstance.simulate();
    fixture.detectChanges();

    expect(api.getInterestProjection).toHaveBeenCalledWith(1, 5, 10000000);
    const content = text();
    expect(content).toContain('$\u00a040.000.000');
    expect(content).toContain('$\u00a0400.000');
    expect(content).toContain('Ahorro mensual');
    expect(content).toContain('$\u00a0100.000');
    expect(content).toContain('no se registró ningún movimiento');
    expect(content).not.toContain('liquidación');
    expect(content).not.toContain('cuotas');
    expect(api.registerPayment).not.toHaveBeenCalled();
    expect(api.createCapitalMovement).not.toHaveBeenCalled();
  });

  it('simulates from the real Simular button without a native form submission', () => {
    api.getInterestProjection.and.returnValue(of({ currentBalance: 50000000, periodicInterestRate: 0.01, expectedInterest: 500000, balanceAfter: 1, expectedInterestAfter: 1, monthlySaving: 1 }));
    fixture.componentInstance.extra.setValue(10);
    const form = (fixture.nativeElement as HTMLElement).querySelector('form') as HTMLFormElement;
    const event = new Event('submit', { cancelable: true });

    form.dispatchEvent(event);

    expect(event.defaultPrevented).toBeTrue();
    expect(api.getInterestProjection).toHaveBeenCalledWith(1, 5, 10);
  });

  it('rejects empty, non-positive and above-balance amounts locally', () => {
    fixture.componentInstance.simulate();
    expect(fixture.componentInstance.error()).toBe('Ingresa un abono mayor a cero.');

    fixture.componentInstance.extra.setValue(-5);
    fixture.componentInstance.simulate();
    expect(fixture.componentInstance.error()).toBe('Ingresa un abono mayor a cero.');

    fixture.componentInstance.extra.setValue(50000001);
    fixture.componentInstance.simulate();
    expect(fixture.componentInstance.error()).toBe('El abono no puede superar el saldo pendiente.');
    expect(api.getInterestProjection).not.toHaveBeenCalled();
  });

  it('shows the translated Spanish message on a 422', () => {
    api.getInterestProjection.and.returnValue(throwError(() => ({ status: 422, error: { code: 'INTEREST_PROJECTION_EXTRA_CAPITAL_INVALID', message: 'Extra capital is invalid.' } })));
    fixture.componentInstance.extra.setValue(100);

    fixture.componentInstance.simulate();
    fixture.detectChanges();

    expect(text()).toContain('El abono extra debe ser mayor a cero y no superar el saldo pendiente.');
    expect(text()).not.toContain('Extra capital is invalid.');
    expect(fixture.componentInstance.result()).toBeNull();
  });

  it('drops a previous result when the debt changes', () => {
    api.getInterestProjection.and.returnValue(of({ currentBalance: 50000000, periodicInterestRate: 0.01, expectedInterest: 500000, balanceAfter: 1, expectedInterestAfter: 1, monthlySaving: 1 }));
    fixture.componentInstance.extra.setValue(10);
    fixture.componentInstance.simulate();
    expect(fixture.componentInstance.result()).not.toBeNull();

    fixture.componentRef.setInput('debt', { ...interestOnlyDebt, remainingAmount: 40000000 });
    fixture.detectChanges();

    expect(fixture.componentInstance.result()).toBeNull();
  });
});

describe('InterestSimulatorComponent keyboard and states', () => {
  let fixture: ComponentFixture<InterestSimulatorComponent>;
  let api: jasmine.SpyObj<DebtsApiService>;

  beforeEach(() => {
    localStorage.clear();
    api = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', ['getInterestProjection']);
    TestBed.configureTestingModule({
      providers: [DebtsStore, { provide: DebtsApiService, useValue: api }, { provide: AnalyticsStore, useValue: { clear: () => undefined } }]
    });
    fixture = TestBed.createComponent(InterestSimulatorComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('debt', interestOnlyDebt);
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('shows «Simulando…» and disables the button while the request is in flight', () => {
    const pending = new Subject<InterestProjectionResponse>();
    api.getInterestProjection.and.returnValue(pending);
    fixture.componentInstance.extra.setValue(10);
    fixture.componentInstance.simulate();
    fixture.detectChanges();

    const submit = (fixture.nativeElement as HTMLElement).querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(submit.textContent?.trim()).toBe('Simulando…');
    expect(submit.disabled).toBeTrue();
    pending.complete();
  });

  it('Escape clears the result and the error', () => {
    fixture.componentInstance.extra.setValue(-1);
    fixture.componentInstance.simulate();
    fixture.detectChanges();
    expect(fixture.componentInstance.error()).not.toBeNull();

    const form = (fixture.nativeElement as HTMLElement).querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(fixture.componentInstance.error()).toBeNull();
    expect(fixture.componentInstance.result()).toBeNull();
  });

  it('Enter submits the simulation and the result is announced politely', () => {
    api.getInterestProjection.and.returnValue(of({ currentBalance: 50000000, periodicInterestRate: 0.01, expectedInterest: 500000, balanceAfter: 40000000, expectedInterestAfter: 400000, monthlySaving: 100000 }));
    fixture.componentInstance.extra.setValue(10000000);
    const form = (fixture.nativeElement as HTMLElement).querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(api.getInterestProjection).toHaveBeenCalledWith(1, 5, 10000000);
    expect((fixture.nativeElement as HTMLElement).querySelector('dl[aria-live="polite"]')).toBeTruthy();
  });
});
