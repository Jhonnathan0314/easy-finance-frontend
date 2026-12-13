import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { copText } from '../../core/net-worth/net-worth.utils';
import { httpError } from '../assets/assets.fixtures';
import { NetWorthChangesComponent } from './net-worth-changes.component';
import { changes, netWorthProviders } from './net-worth.fixtures';

describe('NetWorthChangesComponent (EF-12)', () => {
  let fixture: ComponentFixture<NetWorthChangesComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const norm = (value: string | null | undefined) => (value ?? '').replace(/[ \t\r\n]+/g, ' ').trim();

  function setup(configure: (ctx: ReturnType<typeof netWorthProviders>) => void = () => undefined) {
    const ctx = netWorthProviders();
    configure(ctx);
    TestBed.configureTestingModule({ imports: [NetWorthChangesComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(NetWorthChangesComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.detectChanges();
    return ctx;
  }
  afterEach(() => TestBed.resetTestingModule());

  it('queries the selected period (clamped to today) and shows the range', () => {
    const { nwApi } = setup();
    const [id, from, to] = nwApi.changes.calls.mostRecent().args;
    expect(id).toBe(1);
    expect(from).toMatch(/^\d{4}-\d{2}-01$/);
    expect(to >= from).toBeTrue();
    expect(q('changes-range')?.textContent).toContain('2026-12-01');
  });

  it('separates financial flows (with capitalized investment) from valuation changes and never shows an «adjustment» line', () => {
    setup();
    expect(norm(q('flow-capitalizedInvestment')?.querySelector('dd')?.textContent)).toBe(copText(-8_000_000));
    expect(q('flow-economicConsumption')?.textContent).toContain('Consumo económico');
    expect(norm(q('val-revaluation')?.querySelector('dd')?.textContent)).toBe(copText(20_000_000));
    expect(norm(q('val-ownershipAdjustment')?.querySelector('dd')?.textContent)).toBe(copText(-2_000_000));
    expect(q('val-recognition')).not.toBeNull();
    expect(q('val-disposal')).not.toBeNull();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toMatch(/\bajuste\b(?! de participación)/i);
  });

  it('shows snapshots and the explained difference; a zero difference says there is nothing to explain', () => {
    setup();
    expect(norm(q('snapshot-delta')?.textContent)).toBe(copText(12_140_000));
    expect(q('no-difference')).not.toBeNull();
    TestBed.resetTestingModule();
    setup((ctx) => ctx.nwApi.changes.and.returnValue(of(changes({ difference: 10_000, explanations: [{ code: 'UNASSIGNED_MOVEMENTS', amount: 8_000 }, { code: 'NON_CASH_MOVEMENTS', amount: 2_000 }] }))));
    expect(q('changes-difference')?.textContent).toContain(copText(10_000));
    expect(q('explanation-UNASSIGNED_MOVEMENTS')?.textContent).toContain('sin cuenta financiera');
    expect(q('explanation-NON_CASH_MOVEMENTS')?.textContent).toContain(copText(2_000));
    expect(q('no-difference')).toBeNull();
  });

  it('explains when snapshots are unavailable and flags partial coverage with its limitations', () => {
    setup((ctx) => ctx.nwApi.changes.and.returnValue(of(changes({ bySnapshots: null, difference: null, completeness: 'PARTIAL', limitations: [{ code: 'LIQUIDITY_NOT_COMPUTABLE' }] }))));
    expect(q('changes-no-snapshots')).not.toBeNull();
    expect(q('changes-difference')).toBeNull();
    expect(q('changes-partial')?.textContent).toContain('Cobertura parcial');
  });

  it('shows a Spanish error when the request fails and re-queries on demand', () => {
    const ctx = setup((c) => c.nwApi.changes.and.returnValue(throwError(() => httpError(422, 'TO_IN_FUTURE'))));
    expect(q('changes-error')?.textContent).toContain('no puede ser futura');
    ctx.nwApi.changes.and.returnValue(of(changes()));
    (q('changes-load') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(ctx.nwApi.changes).toHaveBeenCalledTimes(2);
    expect(q('changes-financial')).not.toBeNull();
  });
});
