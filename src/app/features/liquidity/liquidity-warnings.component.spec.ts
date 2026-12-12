import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { liquidityProviders } from './liquidity.fixtures';
import { LiquidityWarningsComponent } from './liquidity-warnings.component';

describe('LiquidityWarningsComponent (EF-08)', () => {
  let fixture: ComponentFixture<LiquidityWarningsComponent>;
  const q = (testid: string) => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [LiquidityWarningsComponent], providers: [provideRouter([]), ...liquidityProviders().providers] });
    fixture = TestBed.createComponent(LiquidityWarningsComponent);
  });

  function set(inputs: Record<string, unknown>): void {
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  it('shows ONLY the structural warning when the balance is partial and nothing is unassigned', () => {
    set({ completeness: 'PARTIAL_EF09_PENDING', structuralWarnings: [{ code: 'BALANCE_PARTIAL_EF09_PENDING' }], unassigned: { count: 0, amount: 0 }, dataWarnings: [] });
    expect(q('warning-structural')?.textContent).toContain('Saldo parcial: no incluye préstamos recibidos ni cobros de cuentas por cobrar (EF-09 pendiente)');
    expect(q('warning-data')).toBeNull();
  });

  it('shows ONLY the data warning with count and amount when the response is not structural', () => {
    set({ completeness: 'COMPLETE', structuralWarnings: [], unassigned: { count: 3, amount: -45000, inflows: 0, outflows: -45000 }, dataWarnings: [{ code: 'UNASSIGNED_MOVEMENTS' }] });
    expect(q('warning-structural')).toBeNull();
    expect(q('warning-data')?.textContent).toMatch(/3 movimientos sin cuenta asignada por .*45\.000/);
  });

  it('shows both as two distinct blocks when both apply, and the link to data quality', () => {
    set({ completeness: 'PARTIAL_EF09_PENDING', unassigned: { count: 2, amount: 100 }, dataWarnings: [] });
    const structural = q('warning-structural');
    const data = q('warning-data');
    expect(structural).not.toBeNull();
    expect(data).not.toBeNull();
    expect(structural).not.toBe(data);
    expect(structural?.textContent).not.toContain('sin cuenta asignada por');
    expect(data?.textContent).not.toContain('EF-09');
    expect(q('warning-data-link')).not.toBeNull();
  });
});
