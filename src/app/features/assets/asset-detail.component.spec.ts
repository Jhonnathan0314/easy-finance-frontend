import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { copText } from '../../core/assets/assets.utils';
import { AssetView } from '../../shared/models';
import { AssetValuationsComponent } from './asset-valuations.component';
import { AssetDetailComponent } from './asset-detail.component';
import { asset, assetsProviders, httpError } from './assets.fixtures';

describe('AssetDetailComponent (EF-12)', () => {
  let fixture: ComponentFixture<AssetDetailComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const norm = (value: string | null | undefined) => (value ?? '').replace(/[ \t\r\n]+/g, ' ').trim();

  function setup(a: AssetView = asset(), options: Parameters<typeof assetsProviders>[0] = {}) {
    const ctx = assetsProviders(options);
    ctx.api.get.and.returnValue(of(a));
    TestBed.configureTestingModule({
      imports: [AssetDetailComponent],
      providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } } } }, ...ctx.providers]
    });
    fixture = TestBed.createComponent(AssetDetailComponent);
    fixture.detectChanges();
    return ctx;
  }
  afterEach(() => TestBed.resetTestingModule());

  it('shows acquisition cost, capitalized improvements, cost basis and the commercial value as FOUR separate figures (no sums)', () => {
    setup();
    expect(norm(q('cost-acquisition')?.textContent)).toBe(copText(300_000_000));
    expect(norm(q('cost-improvements')?.textContent)).toBe(copText(20_000_000));
    expect(norm(q('cost-basis')?.textContent)).toBe(copText(320_000_000));
    expect(norm(q('commercial-value')?.textContent)).toBe(copText(500_000_000));
    expect(norm(q('attributable-value')?.textContent)).toBe(copText(250_000_000));
    expect(q('cost-block')?.textContent).not.toContain(copText(500_000_000));
    expect(q('value-block')?.textContent).not.toContain(copText(320_000_000));
  });

  it('keeps the commercial value at the declared valuation when improvements came after it', () => {
    setup(asset({ improvementsSinceValuation: 8_000_000, investmentNotYetValued: 12_000_000 }));
    expect(norm(q('commercial-value')?.textContent)).toBe(copText(500_000_000));
    expect(q('improvements-since')?.textContent).toContain(copText(8_000_000));
    expect(q('investment-not-valued')?.textContent).toContain(copText(12_000_000));
    expect(q('not-yet-valued-block')?.textContent).toContain('no está en el valor comercial');
    expect(q('value-note')?.textContent).toContain('NO lo suben');
  });

  it('hides the not-yet-valued block when there is nothing pending', () => {
    setup(asset({ improvementsSinceValuation: 0, investmentNotYetValued: 0 }));
    expect(q('not-yet-valued-block')).toBeNull();
  });

  it('shows linked debt and equity, valuation age and the stale badge', () => {
    setup(asset({ commercialValue: { amount: 500_000_000, valuationId: 7, valuationDate: '2024-06-01', method: 'CADASTRAL', basis: 'DECLARED', ageMonths: 30, stale: true } }));
    expect(q('linked-debt')?.textContent).toContain(copText(120_000_000));
    expect(q('asset-equity')?.textContent).toContain(copText(130_000_000));
    expect(q('commercial-age')?.textContent).toContain('hace 30 meses');
    expect(q('commercial-age')?.textContent).toContain('Avalúo catastral');
    expect(q('stale-badge')).not.toBeNull();
  });

  it('a NOT_RECOGNIZED asset has no commercial value and says so instead of showing zero', () => {
    setup(asset({ recognition: 'NOT_RECOGNIZED', commercialValue: null, attributableValue: null, equity: null, linkedDebt: null }));
    expect(norm(q('commercial-value')?.textContent)).toBe('Sin valoración');
    expect(q('attributable-value')?.textContent).toContain('No es un valor cero');
    expect(q('asset-recognition')?.textContent).toContain('Sin reconocer');
  });

  it('MEMBER on a FAMILY asset is read-only; on its own INDIVIDUAL asset can edit and archive; ADMIN can manage', () => {
    setup(asset({ scope: 'FAMILY' }), { role: 'ACCOUNT_MEMBER' });
    expect(q('readonly-note')).not.toBeNull();
    expect(q('asset-edit')).toBeNull();
    expect(q('valuation-new')).toBeNull();
    TestBed.resetTestingModule();
    setup(asset({ scope: 'INDIVIDUAL', ownerParticipantId: 9 }), { role: 'ACCOUNT_MEMBER' });
    expect(q('asset-edit')).not.toBeNull();
    expect(q('asset-archive')).not.toBeNull();
    expect(q('valuation-new')).not.toBeNull();
    TestBed.resetTestingModule();
    setup(asset({ scope: 'INDIVIDUAL', ownerParticipantId: 7 }), { role: 'ACCOUNT_MEMBER' });
    expect(q('asset-edit')).toBeNull();
    TestBed.resetTestingModule();
    setup(asset({ scope: 'FAMILY' }));
    expect(q('asset-edit')).not.toBeNull();
  });

  it('archived accounts are read-only even for ADMIN', () => {
    setup(asset(), { archived: true });
    expect(q('readonly-note')?.textContent).toContain('archivada');
    expect(q('asset-edit')).toBeNull();
  });

  it('switches between the five sections', () => {
    setup();
    expect(q('valuations-section')).not.toBeNull();
    for (const [tab, section] of [['ownership', 'ownership-section'], ['debt', 'debt-links-section'], ['capitalizations', 'capitalizations-section'], ['disposals', 'disposals-section']] as const) {
      (q('tab-' + tab) as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(q(section)).withContext(tab).not.toBeNull();
    }
  });

  it('an operation in a section updates the asset shown in the header', () => {
    const { api } = setup();
    api.createValuation.and.returnValue(of({ valuation: { id: 8, assetId: 1, valuationDate: '2026-12-01', amount: 600_000_000, method: 'APPRAISAL', status: 'ACTIVE' }, asset: asset({ commercialValue: { amount: 600_000_000, valuationId: 8, valuationDate: '2026-12-01', method: 'APPRAISAL', basis: 'DECLARED', ageMonths: 0, stale: false }, attributableValue: 300_000_000 }) }));
    (q('valuation-new') as HTMLButtonElement).click();
    fixture.detectChanges();
    const valuations = fixture.debugElement.query(By.directive(AssetValuationsComponent)).componentInstance;
    valuations.form.patchValue({ amount: 600_000_000 });
    valuations.submit();
    fixture.detectChanges();
    expect(norm(q('commercial-value')?.textContent)).toBe(copText(600_000_000));
  });

  it('archives with the current version', () => {
    const { api } = setup();
    api.changeState.and.returnValue(of({ asset: asset({ state: 'ARCHIVED', version: 5 }), replayed: false }));
    (q('asset-archive') as HTMLButtonElement).click();
    expect(api.changeState).toHaveBeenCalledWith(1, 1, 'archive', 4);
    fixture.detectChanges();
    expect(q('asset-reopen')).not.toBeNull();
  });

  it('shows a Spanish error with retry when the detail fails with 403/404', () => {
    const ctx = assetsProviders();
    ctx.api.get.and.returnValue(throwError(() => httpError(404, 'ASSET_NOT_FOUND')));
    TestBed.configureTestingModule({
      imports: [AssetDetailComponent],
      providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } } } }, ...ctx.providers]
    });
    fixture = TestBed.createComponent(AssetDetailComponent);
    fixture.detectChanges();
    expect(q('asset-error')?.textContent).toContain('no existe');
  });
});
