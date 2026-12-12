import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { DataQualityComponent } from './data-quality.component';
import { dataQualityView, liquidityProviders } from './liquidity.fixtures';

describe('DataQualityComponent (EF-08)', () => {
  let fixture: ComponentFixture<DataQualityComponent>;
  const q = (testid: string) => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;

  function setup(view = dataQualityView, error?: unknown) {
    const ctx = liquidityProviders();
    ctx.api.getDataQuality.and.returnValue(error ? throwError(() => error) : of(view));
    TestBed.configureTestingModule({ imports: [DataQualityComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(DataQualityComponent);
    fixture.detectChanges();
  }

  it('shows unassigned movements, unlinked methods, incomes without destination and possible withdrawals', () => {
    setup();
    expect(q('dq-unassigned')?.textContent).toContain('Mercado');
    expect(q('dq-unlinked')?.textContent).toContain('Visa crédito');
    expect(q('dq-incomes')?.textContent).toContain('2 ingresos');
    expect(q('dq-withdrawals')?.textContent).toContain('Cajero');
    expect(q('dq-withdrawals')?.textContent).toContain('No se convierten');
  });

  it('shows structural and data warnings separately and never offers actions that reinterpret history', () => {
    setup();
    expect(q('warning-coverage-partial')).not.toBeNull();
    expect(q('limitation-UNDATED_FINANCING_MOVEMENTS')?.textContent).toContain('sin fecha exacta');
    expect(q('warning-structural')).toBeNull();
    expect(q('warning-data')).not.toBeNull();
    expect(q('dq-no-reinterpret')?.textContent).toContain('No reinterpreta el histórico');
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).map((b) => b.textContent?.trim());
    expect(buttons.every((label) => label === 'Consultar')).toBeTrue();
  });

  it('shows empty states and Spanish errors', () => {
    setup({ ...dataQualityView, unassigned: { count: 0, amount: 0 }, unassignedMovements: [], unlinkedPaymentMethods: [], incomesWithoutDestination: { count: 0, amount: 0 }, possibleWithdrawalsRegisteredAsExpense: [] });
    expect(q('dq-unassigned-empty')).not.toBeNull();
    expect(q('warning-data')).toBeNull();
    TestBed.resetTestingModule();
    setup(dataQualityView, { status: 500 });
    expect(q('dq-error')?.textContent).toContain('El servidor tuvo un problema');
  });
});
