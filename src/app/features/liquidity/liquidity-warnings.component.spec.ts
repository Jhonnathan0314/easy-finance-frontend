import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { liquidityProviders } from './liquidity.fixtures';
import { LiquidityWarningsComponent } from './liquidity-warnings.component';

describe('LiquidityWarningsComponent (EF-08, EF-09)', () => {
  let fixture: ComponentFixture<LiquidityWarningsComponent>;
  const q = (testid: string) => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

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

  it('shows a COMPLETE badge and nothing else when the balance is complete', () => {
    set({ completeness: 'COMPLETE', structuralWarnings: [], limitations: [], unassigned: { count: 0, amount: 0 }, dataWarnings: [] });
    expect(q('warning-coverage-complete')?.textContent).toContain('Cobertura completa');
    expect(q('warning-coverage-partial')).toBeNull();
    expect(q('warning-structural')).toBeNull();
    expect(q('warning-data')).toBeNull();
    expect(text()).not.toContain('pendiente');
  });

  it('never declares a PARTIAL balance complete and lists each limitation with its Spanish text', () => {
    set({
      completeness: 'PARTIAL',
      limitations: [
        { code: 'UNASSIGNED_MOVEMENTS', details: { count: 2, net: -100000 } },
        { code: 'ACCOUNT_NOT_INITIALIZED' },
        { code: 'UNDATED_FINANCING_MOVEMENTS', details: { count: 1, amount: 50000000 } },
        { code: 'COVERAGE_BEFORE_OPENING' }
      ]
    });
    expect(q('warning-coverage-complete')).toBeNull();
    expect(q('warning-coverage-partial')?.textContent).toContain('no se puede declarar completo');
    expect(q('limitation-UNASSIGNED_MOVEMENTS')?.textContent).toContain('sin cuenta financiera asignada');
    expect(q('limitation-UNASSIGNED_MOVEMENTS')?.textContent).toContain('2 movimientos');
    expect(q('limitation-ACCOUNT_NOT_INITIALIZED')?.textContent).toContain('sin saldo de apertura');
    expect(q('limitation-UNDATED_FINANCING_MOVEMENTS')?.textContent).toContain('sin fecha exacta');
    expect(q('limitation-UNDATED_FINANCING_MOVEMENTS')?.textContent).toMatch(/50\.000\.000/);
    expect(q('limitation-COVERAGE_BEFORE_OPENING')?.textContent).toContain('anterior a la apertura');
  });

  it('treats the legacy PARTIAL_EF09_PENDING value as partial without the old «pendiente» wording', () => {
    set({ completeness: 'PARTIAL_EF09_PENDING', limitations: [] });
    expect(q('warning-coverage-partial')).not.toBeNull();
    expect(text()).toContain('anterior a la actualización de flujos financieros');
    expect(text()).not.toContain('pendiente');
  });

  it('shows the data warning with count and amount and the informative historical warning separately, without degrading coverage', () => {
    set({
      completeness: 'COMPLETE',
      unassigned: { count: 3, amount: -45000, inflows: 0, outflows: -45000 },
      dataWarnings: [{ code: 'UNASSIGNED_MOVEMENTS' }, { code: 'HISTORICAL_MOVEMENTS_WITHOUT_CASH_EFFECT' }]
    });
    expect(q('warning-data')?.textContent).toMatch(/3 movimientos sin cuenta asignada por .*45\.000/);
    expect(q('informative-HISTORICAL_MOVEMENTS_WITHOUT_CASH_EFFECT')?.textContent).toContain('Informativo');
    expect(q('warning-data')?.textContent).not.toContain('históricos');
    expect(q('warning-coverage-complete')).not.toBeNull();
    expect(q('warning-data-link')).not.toBeNull();
  });

  it('shows only the informative block when the only data warning is HISTORICAL_MOVEMENTS_WITHOUT_CASH_EFFECT', () => {
    set({ completeness: 'COMPLETE', unassigned: { count: 0, amount: 0 }, dataWarnings: [{ code: 'HISTORICAL_MOVEMENTS_WITHOUT_CASH_EFFECT' }] });
    expect(q('warning-data')).toBeNull();
    expect(q('warning-informative')).not.toBeNull();
  });

  it('renders structural warnings only when the backend sends them, as a block distinct from data', () => {
    set({ completeness: 'COMPLETE', structuralWarnings: [{ code: 'NON_FINANCIAL_ASSETS_NOT_INCLUDED_EF12' }], unassigned: { count: 2, amount: 100 } });
    expect(q('warning-structural')?.textContent).toContain('patrimonio financiero');
    expect(q('warning-structural')).not.toBe(q('warning-data'));
    expect(q('warning-structural')?.textContent).not.toContain('sin cuenta asignada por');
  });
});
