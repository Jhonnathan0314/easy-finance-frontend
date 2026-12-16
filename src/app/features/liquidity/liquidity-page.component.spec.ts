import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { PeriodStore } from '../../core/periods/period.store';
import { allAccounts, liquidityProviders, liquidityView } from './liquidity.fixtures';
import { LiquidityPageComponent } from './liquidity-page.component';

describe('LiquidityPageComponent (EF-08)', () => {
  let fixture: ComponentFixture<LiquidityPageComponent>;
  const q = (testid: string) => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  function setup(view = liquidityView, options: Parameters<typeof liquidityProviders>[0] = {}) {
    const ctx = liquidityProviders(options);
    ctx.api.getLiquidity.and.returnValue(of(view));
    TestBed.configureTestingModule({
      imports: [LiquidityPageComponent],
      providers: [
        provideRouter([]),
        ...ctx.providers,
        { provide: PeriodStore, useValue: { usesCycles: () => false, labelForToday: () => ({ year: 2026, month: 12 }), entries: () => [], resolveDefault: () => null } }
      ]
    });
    fixture = TestBed.createComponent(LiquidityPageComponent);
    fixture.detectChanges();
    return ctx.api;
  }

  it('queries the family view at today and renders totals', () => {
    const api = setup();
    expect(api.getLiquidity).toHaveBeenCalledTimes(1);
    const query = api.getLiquidity.calls.mostRecent().args[1]!;
    expect(query.view).toBe('FAMILY');
    expect(query.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(q('liquid-total')?.textContent).toContain('1.250.000');
  });

  it('keeps funds and data-quality out of the primary navigation', () => {
    setup();
    expect(fixture.nativeElement.querySelector('[data-testid="nav-funds-availability"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="nav-data-quality"]')).toBeNull();
  });

  it('keeps credit card debt apart: not added to liquidity, shown with its own total and the net position', () => {
    setup();
    expect(q('liability-total')?.textContent).toContain('300.000');
    expect(q('net-position')?.textContent).toContain('950.000');
    expect(q('net-position')?.parentElement?.textContent).toContain('Liquidez neta (liquidez − tarjetas)');
    expect(q('net-position')?.parentElement?.textContent).not.toContain('Patrimonio financiero');
    // la tarjeta solo aparece en su bloque, no entre las cuentas líquidas
    expect(q('liquid-accounts')?.textContent).not.toContain('Visa');
    expect(q('card-liabilities')?.textContent).toContain('Visa');
    expect(q('card-liabilities')?.textContent).toContain('no mueve tu liquidez');
    expect(q('liability-total')?.parentElement?.textContent).toContain('no se suma a la liquidez');
  });

  it('EF-11: labels the card liability with its basis (all card charges regardless of payment state)', () => {
    setup();
    expect(q('liability-basis')?.textContent).toContain('todos los cargos de tarjeta no cancelados');
  });

  it('shows the Hogar block separately from accounts with an owner', () => {
    setup();
    expect(q('household-block')?.textContent).toContain('Caja hogar');
    expect(q('liquid-accounts')?.textContent).not.toContain('Caja hogar');
    expect(q('liquid-accounts')?.textContent).toContain('Bancolombia');
    expect(q('household-total')?.textContent).toContain('50.000');
  });

  it('renders coverage (PARTIAL with limitations) and data warnings as different blocks plus the unassigned bucket with a link; no «pendiente de EF-09»', () => {
    setup();
    expect(q('warning-coverage-partial')?.textContent).toContain('Cobertura parcial');
    expect(q('limitation-UNASSIGNED_MOVEMENTS')?.textContent).toContain('sin cuenta financiera asignada');
    expect(q('warning-structural')).toBeNull();
    expect(text()).not.toContain('EF-09 pendiente');
    expect(text()).not.toContain('pendiente de EF-09');
    expect(q('warning-data')?.textContent).toContain('3 movimientos sin cuenta asignada');
    expect(q('unassigned-liquidity')?.textContent).toContain('3 movimientos sin cuenta asignada');
    expect(q('unassigned-link')).not.toBeNull();
  });

  it('keeps the coverage block even when nothing is unassigned (and vice versa)', () => {
    setup({ ...liquidityView, unassigned: { count: 0, amount: 0 }, dataWarnings: [], limitations: [{ code: 'ACCOUNT_NOT_INITIALIZED' }] });
    expect(q('warning-coverage-partial')).not.toBeNull();
    expect(q('limitation-ACCOUNT_NOT_INITIALIZED')).not.toBeNull();
    expect(q('warning-data')).toBeNull();
    expect(q('unassigned-bucket')?.textContent).toContain('No hay movimientos sin cuenta asignada');
  });

  it('requests the individual view for a participant and a period instead of asOf', () => {
    const api = setup();
    fixture.componentInstance.setView('INDIVIDUAL');
    fixture.componentInstance.participantId.set(9);
    fixture.componentInstance.dateMode.set('PERIOD');
    fixture.componentInstance.selection.set({ periodType: 'FINANCIAL_CYCLE', year: 2027, month: 1, cycleStartDay: 15 });
    fixture.componentInstance.load();
    expect(api.getLiquidity.calls.mostRecent().args[1]).toEqual({
      view: 'INDIVIDUAL',
      participantId: 9,
      periodType: 'FINANCIAL_CYCLE',
      year: 2027,
      month: 1,
      cycleStartDay: null
    });
  });

  it('shows NOT_INITIALIZED accounts without inventing a balance and an empty state when there are no accounts', () => {
    setup({
      ...liquidityView,
      liquid: [{ ...liquidityView.liquid[0], status: 'NOT_INITIALIZED', balance: null, balanceDate: null }],
      household: [],
      cardLiabilities: []
    });
    expect(q('account-row-11')?.textContent).toContain('Sin saldo de apertura');
    TestBed.resetTestingModule();
    setup({ ...liquidityView, liquid: [], household: [], cardLiabilities: [], liquidTotal: 0, liabilityTotal: 0, liquidNetPosition: 0 });
    expect(q('liquidity-empty')?.textContent).toContain('Crear cuentas financieras');
    expect(allAccounts.length).toBeGreaterThan(0);
  });

  it('hides the create call-to-action from MEMBER in the empty state', () => {
    setup({ ...liquidityView, liquid: [], household: [], cardLiabilities: [] }, { role: 'ACCOUNT_MEMBER' });
    expect(q('liquidity-empty')?.textContent).toContain('administrador');
    expect(q('liquidity-empty')?.textContent).not.toContain('Crear cuentas financieras');
  });

  it('shows Spanish messages by code for 422 and a generic one for 5xx, with retry', () => {
    const ctx = liquidityProviders();
    ctx.api.getLiquidity.and.returnValue(throwError(() => ({ status: 422, error: { code: 'ASOF_IN_FUTURE', message: 'English' } })));
    TestBed.configureTestingModule({
      imports: [LiquidityPageComponent],
      providers: [provideRouter([]), ...ctx.providers, { provide: PeriodStore, useValue: { usesCycles: () => false, labelForToday: () => ({ year: 2026, month: 12 }), entries: () => [] } }]
    });
    fixture = TestBed.createComponent(LiquidityPageComponent);
    fixture.detectChanges();
    expect(q('liquidity-error')?.textContent).toContain('no puede ser futura');
    expect(text()).not.toContain('English');
    ctx.api.getLiquidity.and.returnValue(throwError(() => ({ status: 500 })));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(q('liquidity-error')?.textContent).toContain('El servidor tuvo un problema');
  });
});
