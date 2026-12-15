import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { copText } from '../../core/assets/assets.utils';
import { AssetsPageComponent } from './assets-page.component';
import { asset, assetsProviders, httpError } from './assets.fixtures';

describe('AssetsPageComponent (EF-12)', () => {
  let fixture: ComponentFixture<AssetsPageComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const norm = (value: string | null | undefined) => (value ?? '').replace(/[ \t\r\n]+/g, ' ').trim();

  function setup(options: Parameters<typeof assetsProviders>[0] = {}, configure: (ctx: ReturnType<typeof assetsProviders>) => void = () => undefined) {
    const ctx = assetsProviders(options);
    configure(ctx);
    TestBed.configureTestingModule({ imports: [AssetsPageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(AssetsPageComponent);
    fixture.detectChanges();
    return ctx;
  }
  afterEach(() => TestBed.resetTestingModule());

  it('shows the last declared valuation x ownership as the value, with date, ownership, linked debt and equity', () => {
    setup();
    const row = q('asset-row-1')!;
    expect(norm(row.querySelector('[data-testid="asset-value"]')?.textContent)).toContain(copText(250_000_000));
    expect(row.textContent).toContain('01/06/2026');
    expect(row.textContent).toContain('50 %');
    expect(row.textContent).toContain('Hipoteca');
    expect(row.textContent).toContain(copText(120_000_000));
    expect(row.textContent).toContain(copText(130_000_000));
    expect(row.textContent).toContain('Reconocido');
    expect(q('stale-badge')).toBeNull();
  });

  it('never adds improvements to the value: investmentNotYetValued is a separate note', () => {
    setup({}, (ctx) => ctx.api.list.and.returnValue(of([asset({ investmentNotYetValued: 15_000_000, improvementsSinceValuation: 8_000_000 })])));
    expect(norm(q('asset-value')!.firstChild?.textContent)).toBe(copText(250_000_000));
    expect(q('not-yet-valued')?.textContent).toContain(copText(15_000_000));
    expect(q('not-yet-valued')?.textContent).toContain('no incluida en el valor');
    expect(q('value-note')?.textContent).toContain('NO lo suben');
  });

  it('flags stale valuations and explains NOT_RECOGNIZED and DISPOSED instead of showing zero', () => {
    setup({}, (ctx) =>
      ctx.api.list.and.returnValue(
        of([
          asset({ id: 1, commercialValue: { amount: 1, valuationId: 1, valuationDate: '2024-01-01', method: 'APPRAISAL', basis: 'DECLARED', ageMonths: 35, stale: true } }),
          asset({ id: 2, recognition: 'NOT_RECOGNIZED', commercialValue: null, attributableValue: null, equity: null, linkedDebt: null }),
          asset({ id: 3, recognition: 'DISPOSED', state: 'DISPOSED', attributableValue: null, ownershipPercent: 0 })
        ])
      )
    );
    expect(q('asset-row-1')?.querySelector('[data-testid="stale-badge"]')).not.toBeNull();
    expect(norm(q('asset-row-2')?.querySelector('[data-testid="asset-value"]')?.textContent)).toContain('No es un valor cero');
    expect(q('asset-row-2')?.textContent).toContain('Sin reconocer');
    expect(q('asset-row-3')?.textContent).toContain('Vendido');
  });

  it('shows the empty state and a Spanish error with retry', () => {
    setup({}, (ctx) => ctx.api.list.and.returnValue(of([])));
    expect(q('assets-empty')).not.toBeNull();
    expect(q('assets-table')).toBeNull();
    TestBed.resetTestingModule();
    const ctx = setup({}, (c) => c.api.list.and.returnValue(throwError(() => httpError(403, 'ASSET_OPERATION_NOT_ALLOWED'))));
    expect(q('assets-error')?.textContent).toContain('No tienes permiso');
    expect(q('assets-error')?.textContent).not.toContain('English');
    expect(ctx.api.list).toHaveBeenCalled();
  });

  it('applies the filters to the list request', () => {
    const { api } = setup();
    const kind = q('filter-kind') as HTMLSelectElement;
    kind.value = 'VEHICLE';
    kind.dispatchEvent(new Event('change'));
    (q('filter-apply') as HTMLButtonElement).click();
    expect(api.list.calls.mostRecent().args).toEqual([1, { kind: 'VEHICLE', scope: null, state: null }]);
  });

  it('ADMIN and MEMBER can create; archived accounts are read-only', () => {
    setup();
    expect(q('create-asset')).not.toBeNull();
    expect(q('member-note')).toBeNull();
    TestBed.resetTestingModule();
    setup({ role: 'ACCOUNT_MEMBER' });
    expect(q('create-asset')).not.toBeNull();
    expect(q('member-note')).not.toBeNull();
    TestBed.resetTestingModule();
    setup({ archived: true });
    expect(q('create-asset')).toBeNull();
    expect(q('archived-note')).not.toBeNull();
  });
});
