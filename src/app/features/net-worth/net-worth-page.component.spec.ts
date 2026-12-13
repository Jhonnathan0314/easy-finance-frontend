import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { copText } from '../../core/net-worth/net-worth.utils';
import { httpError } from '../assets/assets.fixtures';
import { NetWorthPageComponent } from './net-worth-page.component';
import { netWorth, netWorthProviders } from './net-worth.fixtures';

describe('NetWorthPageComponent (EF-12)', () => {
  let fixture: ComponentFixture<NetWorthPageComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const norm = (value: string | null | undefined) => (value ?? '').replace(/[ \t\r\n]+/g, ' ').trim();

  function setup(configure: (ctx: ReturnType<typeof netWorthProviders>) => void = () => undefined, options: Parameters<typeof netWorthProviders>[0] = {}) {
    const ctx = netWorthProviders(options);
    configure(ctx);
    TestBed.configureTestingModule({ imports: [NetWorthPageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(NetWorthPageComponent);
    fixture.detectChanges();
    return ctx;
  }
  afterEach(() => TestBed.resetTestingModule());

  it('shows the composition: liquidity, receivables, non-financial assets, linked and unlinked debts, cards and the total', () => {
    setup();
    expect(norm(q('nw-liquidity')?.textContent)).toBe(copText(10_000_000));
    expect(norm(q('nw-receivables')?.textContent)).toBe(copText(2_000_000));
    expect(norm(q('nw-assets')?.textContent)).toBe(copText(250_000_000));
    expect(norm(q('nw-debts-linked')?.textContent)).toBe(copText(120_000_000));
    expect(norm(q('nw-debts-unlinked')?.textContent)).toBe(copText(5_000_000));
    expect(norm(q('nw-cards')?.textContent)).toBe(copText(1_000_000));
    expect(norm(q('nw-total')?.textContent)).toBe(copText(136_000_000));
    expect(q('nw-excluding-liquidity')).toBeNull();
  });

  it('when totalNetWorth is null it shows «Patrimonio sin liquidez» with its limitation and never a total', () => {
    setup((ctx) => ctx.nwApi.get.and.returnValue(of(netWorth({ totalNetWorth: null, components: { ...netWorth().components, liquidity: null }, financialNetPosition: null, reconciliationToFinancialPosition: null, completeness: 'PARTIAL' }))));
    expect(q('nw-total')).toBeNull();
    expect(norm(q('nw-total-missing')?.textContent)).toBe('No calculable');
    expect(q('nw-excluding-liquidity-block')?.textContent).toContain('Patrimonio sin liquidez');
    expect(norm(q('nw-excluding-liquidity')?.textContent)).toBe(copText(126_000_000));
    expect(q('excluding-liquidity-limitation')?.textContent).toContain('no hay patrimonio total');
    expect(q('nw-liquidity')?.textContent).toContain('No calculable');
    expect(q('reconciliation')).toBeNull();
  });

  it('shows funds only as a note within liquidity, never as a composition line', () => {
    setup();
    expect(q('funds-note')?.textContent).toContain('dentro de la liquidez');
    expect(q('funds-note')?.textContent).toContain(copText(1_500_000));
    expect(q('composition')?.querySelectorAll('.figure').length).toBe(7);
    TestBed.resetTestingModule();
    setup((ctx) => ctx.nwApi.get.and.returnValue(of(netWorth({ fundsReservedWithinLiquidity: null }))));
    expect(q('funds-note')).toBeNull();
  });

  it('reconciles with the financial position', () => {
    setup();
    expect(norm(q('rec-financial')?.textContent)).toBe(`-${copText(114_000_000).replace('-', '')}`.replace('--', '-'));
    expect(norm(q('rec-assets')?.textContent)).toBe(copText(250_000_000));
    expect(norm(q('rec-total')?.textContent)).toBe(copText(136_000_000));
  });

  it('lists assets: recognised value, not-recognised shown as dash, stale badge and the not-yet-valued info apart', () => {
    setup((ctx) =>
      ctx.nwApi.get.and.returnValue(
        of(netWorth({ assets: [{ ...netWorth().assets[0], stale: true, investmentNotYetValued: 4_000_000 }, netWorth().assets[1]] }))
      )
    );
    const a1 = q('nw-asset-1')!;
    expect(a1.textContent).toContain(copText(250_000_000));
    expect(a1.textContent).toContain('Desactualizada');
    expect(a1.textContent).toContain(copText(12_000_000));
    const a2 = q('nw-asset-2')!;
    expect(a2.textContent).toContain('Sin reconocer');
    expect(a2.textContent).not.toContain(copText(0));
  });

  it('shows completeness, limitations, structural and data warnings', () => {
    setup((ctx) =>
      ctx.nwApi.get.and.returnValue(
        of(netWorth({ completeness: 'PARTIAL', limitations: [{ code: 'LIQUIDITY_NOT_COMPUTABLE' }], structuralWarnings: [{ code: 'OTHER_LIABILITIES_NOT_MODELED' }], dataWarnings: [{ code: 'ASSETS_NOT_RECOGNIZED' }] }))
      )
    );
    expect(q('coverage-partial')?.textContent).toContain('no se puede declarar completa');
    expect(q('limitation-LIQUIDITY_NOT_COMPUTABLE')).not.toBeNull();
    expect(q('structural-OTHER_LIABILITIES_NOT_MODELED')?.textContent).toContain('no se modelan');
    expect(q('data-ASSETS_NOT_RECOGNIZED')?.textContent).toContain('no se cuentan como cero');
    expect(q('coverage-complete')).toBeNull();
  });

  it('shows the by-owner breakdown with names and the household', () => {
    setup();
    expect(q('owner-7')?.textContent).toContain('Admin');
    expect(q('owner-7')?.textContent).toContain(copText(100_000_000));
    expect(q('owner-household')?.textContent).toContain('Hogar');
  });

  it('queries a chosen date and shows a Spanish error (403) with retry', () => {
    const ctx = setup();
    const input = q('asof') as HTMLInputElement;
    input.value = '2026-11-30';
    input.dispatchEvent(new Event('change'));
    (q('load-net-worth') as HTMLButtonElement).click();
    expect(ctx.nwApi.get.calls.mostRecent().args).toEqual([1, '2026-11-30']);
    ctx.nwApi.get.and.returnValue(throwError(() => httpError(403, 'FORBIDDEN')));
    (q('load-net-worth') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(q('net-worth-error')?.textContent).toContain('No tienes permiso');
  });
});
