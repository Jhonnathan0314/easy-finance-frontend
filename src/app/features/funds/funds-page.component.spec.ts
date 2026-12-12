import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { fund, fundsProviders, httpError, MEMBER_PARTICIPANT } from './funds.fixtures';
import { FundsPageComponent } from './funds-page.component';

describe('FundsPageComponent (EF-10)', () => {
  let fixture: ComponentFixture<FundsPageComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function setup(options: Parameters<typeof fundsProviders>[0] = {}) {
    const ctx = fundsProviders(options);
    TestBed.configureTestingModule({ imports: [FundsPageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(FundsPageComponent);
    fixture.detectChanges();
    return ctx;
  }

  it('lists balance, target, shortfall, coverage, state, scope and suggested contribution', () => {
    setup();
    const row = q('fund-row-1')!;
    expect(row.textContent).toContain('SOAT 2027');
    expect(row.textContent).toContain('Familiar');
    expect(row.textContent).toContain('Activo');
    expect(row.textContent).toMatch(/300\.000/);
    expect(row.textContent).toMatch(/1\.200\.000/);
    expect(row.textContent).toMatch(/900\.000/);
    expect(row.textContent).toContain('25 %');
    expect(row.textContent).toMatch(/225\.000.*ciclo/);
    expect(q('funds-summary')?.textContent).toMatch(/225\.000/);
  });

  it('shows the summary as a range when there are approximate dates', () => {
    const ctx = fundsProviders();
    ctx.api.summary.and.returnValue(of({ asOf: '2026-12-12', funds: [], totalPerCycleMin: 100_000, totalPerCycleMax: 150_000, totalPerCycle: 150_000, fundsWithoutSuggestion: 2 }));
    TestBed.configureTestingModule({ imports: [FundsPageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(FundsPageComponent);
    fixture.detectChanges();
    expect(q('summary-total')?.textContent).toMatch(/Entre .*100\.000.* y .*150\.000/);
    expect(q('summary-without')?.textContent).toContain('2 fondos no tienen');
  });

  it('marks over-funded funds and rows with warnings; presence-based, never null', () => {
    const ctx = fundsProviders();
    ctx.api.list.and.returnValue(of([fund({ coverage: 1.4, overFunded: true, shortfall: undefined, target: undefined, suggestedContribution: undefined, dataWarnings: [{ code: 'FUND_REFERENCE_EXCEEDS_RECORD' }] })]));
    TestBed.configureTestingModule({ imports: [FundsPageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(FundsPageComponent);
    fixture.detectChanges();
    const row = q('fund-row-1')!;
    expect(row.textContent).toContain('Sobrefinanciado');
    expect(row.textContent).toContain('140 %');
    expect(row.textContent).toContain('Sin objetivo');
    expect(q('row-warning')).not.toBeNull();
  });

  it('shows the empty state', () => {
    const ctx = fundsProviders();
    ctx.api.list.and.returnValue(of([]));
    TestBed.configureTestingModule({ imports: [FundsPageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(FundsPageComponent);
    fixture.detectChanges();
    expect(q('funds-empty')).not.toBeNull();
    expect(q('funds-table')).toBeNull();
  });

  it('shows a Spanish error with retry when the list fails', () => {
    const ctx = fundsProviders();
    ctx.api.list.and.returnValue(throwError(() => httpError(500, 'INTERNAL')));
    TestBed.configureTestingModule({ imports: [FundsPageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(FundsPageComponent);
    fixture.detectChanges();
    expect(q('funds-error')?.textContent).toContain('servidor tuvo un problema');
  });

  it('applies the filters to the request', () => {
    const { api } = setup();
    (q('filter-scope') as HTMLSelectElement).value = 'FAMILY';
    q('filter-scope')!.dispatchEvent(new Event('change'));
    (q('filter-state') as HTMLSelectElement).value = 'ACTIVE';
    q('filter-state')!.dispatchEvent(new Event('change'));
    (q('filter-apply') as HTMLButtonElement).click();
    expect(api.list).toHaveBeenCalledWith(1, { kind: null, scope: 'FAMILY', state: 'ACTIVE' });
  });

  it('ADMIN can open the create form with the FAMILY scope', () => {
    setup();
    (q('create-fund') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(q('fund-form')).not.toBeNull();
    expect(Array.from((q('fund-scope') as HTMLSelectElement).options).map((o) => o.value)).toEqual(['FAMILY', 'INDIVIDUAL']);
  });

  it('MEMBER only sees the individual scope when creating, with its own held accounts', () => {
    setup({ role: 'ACCOUNT_MEMBER' });
    expect(q('member-note')).not.toBeNull();
    (q('create-fund') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(Array.from((q('fund-scope') as HTMLSelectElement).options).map((o) => o.value)).toEqual(['INDIVIDUAL']);
    expect(q('fund-owner')).toBeNull();
    expect(q('member-held-note')).not.toBeNull();
    const held = Array.from((q('fund-held') as HTMLSelectElement).options).map((o) => o.textContent?.trim());
    expect(held.join('|')).toContain('Nequi');
    expect(held.join('|')).not.toContain('Bancolombia');
    expect(MEMBER_PARTICIPANT).toBe(9);
  });

  it('archived account is read-only: no create button', () => {
    setup({ archived: true });
    expect(q('create-fund')).toBeNull();
    expect(q('archived-note')).not.toBeNull();
  });

  it('shows the account cycle, its source and the short-transition note in the summary and the list', () => {
    const ctx = fundsProviders();
    ctx.api.summary.and.returnValue(of({ asOf: '2026-12-12', periodType: 'FINANCIAL_CYCLE', currentCycleLabel: '2026-12', currentCycleStart: '2026-12-01', currentCycleEnd: '2026-12-14', cycleSource: 'ACCOUNT_CONFIG', cycleTransition: true, funds: [], totalPerCycle: 1, fundsWithoutSuggestion: 0 }));
    ctx.api.list.and.returnValue(of([fund({ suggestedContribution: { status: 'OK', perCycle: 1, remainingCycles: 1, approximate: false, cycleTransition: true } })]));
    TestBed.configureTestingModule({ imports: [FundsPageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(FundsPageComponent);
    fixture.detectChanges();
    expect(q('summary-cycle')?.textContent).toMatch(/2026-12.*2026-12-14.*configurado en la cuenta/);
    expect(q('summary-transition')?.textContent).toContain('Ciclo corto de transición');
    expect(q('row-transition')).not.toBeNull();
    expect(ctx.api.summary).toHaveBeenCalledWith(1);
  });
});
