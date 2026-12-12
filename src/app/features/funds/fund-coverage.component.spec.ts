import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { FundCoverageComponent } from './fund-coverage.component';
import { coverage, fundsProviders, httpError } from './funds.fixtures';

describe('FundCoverageComponent (EF-10)', () => {
  let fixture: ComponentFixture<FundCoverageComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function setup(view = coverage()) {
    const ctx = fundsProviders();
    ctx.api.expenseCoverage.and.returnValue(of(view));
    TestBed.configureTestingModule({ imports: [FundCoverageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(FundCoverageComponent);
    fixture.componentRef.setInput('expenseId', 5);
    fixture.detectChanges();
    return ctx;
  }

  it('does not query until the user asks (no N+1 on the expenses list)', () => {
    const { api } = setup();
    expect(api.expenseCoverage).not.toHaveBeenCalled();
    (q('coverage-load') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(api.expenseCoverage).toHaveBeenCalledWith(1, 5);
  });

  it('shows «cubierto por fondo» with covered, pending and the visible funds', () => {
    setup();
    (q('coverage-load') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(q('coverage-badge')?.textContent).toContain('Cubierto por fondo');
    expect(q('coverage-result')?.textContent).toMatch(/150\.000.*400\.000.*pendiente.*250\.000/);
    expect(q('coverage-result')?.textContent).toContain('SOAT 2027');
    expect(q('coverage-result')?.textContent).toContain('conserva su categoría');
  });

  it('hiddenCovered is shown only as an amount, without naming other members funds', () => {
    setup(coverage({ funds: [], covered: 100_000, hiddenCovered: 100_000, uncovered: 300_000 }));
    (q('coverage-load') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(q('coverage-hidden')?.textContent).toMatch(/100\.000.*otros miembros \(sin detalle\)/);
    expect(q('coverage-result')?.querySelector('a')).toBeNull();
  });

  it('says so when no fund covers the expense, and maps errors to Spanish', () => {
    setup(coverage({ covered: 0, uncovered: 400_000, funds: [] }));
    (q('coverage-load') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(q('coverage-none')).not.toBeNull();
    TestBed.resetTestingModule();
    const ctx = fundsProviders();
    ctx.api.expenseCoverage.and.returnValue(throwError(() => httpError(404, 'EXPENSE_NOT_FOUND')));
    TestBed.configureTestingModule({ imports: [FundCoverageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(FundCoverageComponent);
    fixture.componentRef.setInput('expenseId', 5);
    fixture.detectChanges();
    (q('coverage-load') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(q('coverage-error')?.textContent).toContain('no existe');
  });
});
