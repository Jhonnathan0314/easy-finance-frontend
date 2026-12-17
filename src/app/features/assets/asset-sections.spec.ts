import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { copText } from '../../core/assets/assets.utils';
import { AssetView } from '../../shared/models';
import { AssetCapitalizationsComponent } from './asset-capitalizations.component';
import { AssetDebtLinksComponent } from './asset-debt-links.component';
import { AssetDisposalsComponent } from './asset-disposals.component';
import { AssetOwnershipComponent } from './asset-ownership.component';
import { AssetValuationsComponent } from './asset-valuations.component';
import { asset, assetsProviders, capitalization, debtLink, disposal, financing, httpError, ownership, valuation } from './assets.fixtures';

type Ctx = ReturnType<typeof assetsProviders>;

function mount<T>(component: Type<T>, options: Parameters<typeof assetsProviders>[0] = {}, a: AssetView = asset(), canManage = true) {
  const ctx = assetsProviders(options);
  TestBed.configureTestingModule({ imports: [component], providers: ctx.providers });
  const fixture = TestBed.createComponent(component) as ComponentFixture<T>;
  fixture.componentRef.setInput('asset', a);
  fixture.componentRef.setInput('canManage', canManage);
  fixture.detectChanges();
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const click = (id: string) => {
    (q(id) as HTMLButtonElement).click();
    fixture.detectChanges();
  };

  return { fixture, ctx, q, click, cmp: fixture.componentInstance };
}

describe('AssetValuationsComponent (EF-12)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('lists valuations with method, date and status', () => {
    const { q } = mount(AssetValuationsComponent);
    expect(q('valuation-row-7')?.textContent).toContain('Avalúo profesional');
    expect(q('valuation-row-7')?.textContent).toContain('01/06/2026');
    expect(q('valuation-row-7')?.textContent).toContain(copText(500_000_000));
  });

  it('creates a valuation with the selected method and an idempotency key, and emits the recalculated asset', () => {
    const { cmp, ctx, click } = mount(AssetValuationsComponent);
    const updated = asset({ attributableValue: 300_000_000 });
    ctx.api.createValuation.and.returnValue(of({ valuation: valuation({ id: 8 }), asset: updated }));
    let emitted: AssetView | null = null;
    cmp.assetChanged.subscribe((a: AssetView) => (emitted = a));
    click('valuation-new');
    cmp.form.patchValue({ date: '2026-12-01', amount: 600_000_000, method: 'CADASTRAL', note: 'catastro' });
    cmp.submit();
    const body = ctx.api.createValuation.calls.mostRecent().args[2];
    expect(body).toEqual(jasmine.objectContaining({ valuationDate: '2026-12-01', amount: 600_000_000, method: 'CADASTRAL', sourceNote: 'catastro' }));
    expect(body.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect((emitted as AssetView | null)?.attributableValue).toBe(300_000_000);
  });

  it('rejects future dates and negative amounts locally; shows the duplicated-date and ownership-not-defined errors', () => {
    const { cmp, ctx, click } = mount(AssetValuationsComponent);
    click('valuation-new');
    cmp.form.patchValue({ date: '2999-01-01', amount: 1 });
    cmp.submit();
    expect(cmp.error()).toContain('futura');
    cmp.form.patchValue({ date: '2026-12-01', amount: -5 });
    cmp.submit();
    expect(cmp.error()).toContain('importe');
    expect(ctx.api.createValuation).not.toHaveBeenCalled();
    cmp.form.patchValue({ amount: 10 });
    ctx.api.createValuation.and.returnValue(throwError(() => httpError(409, 'ASSET_VALUATION_DATE_DUPLICATED')));
    cmp.submit();
    expect(cmp.error()).toContain('Ya existe una valoración');
    ctx.api.createValuation.and.returnValue(throwError(() => httpError(422, 'ASSET_OWNERSHIP_NOT_DEFINED')));
    cmp.submit();
    expect(cmp.error()).toContain('participación vigente');
  });

  it('replace requires a reason and posts the key; cancel posts the reason and refreshes the list', () => {
    const { cmp, ctx, click } = mount(AssetValuationsComponent);
    ctx.api.replaceValuation.and.returnValue(of({ valuation: valuation({ id: 9 }), asset: asset() }));
    click('valuation-replace-7');
    cmp.submit();
    expect(cmp.error()).toContain('motivo');
    cmp.form.patchValue({ amount: 520_000_000, reason: 'Nuevo avalúo' });
    cmp.submit();
    const call = ctx.api.replaceValuation.calls.mostRecent().args;
    expect(call[2]).toBe(7);
    expect(call[3].reason).toBe('Nuevo avalúo');
    ctx.api.cancelValuation.and.returnValue(of({ valuation: valuation({ status: 'CANCELLED' }), asset: asset() }));
    cmp.confirmCancel(valuation(), 'Error de captura');
    expect(ctx.api.cancelValuation).toHaveBeenCalledWith(1, 1, 7, 'Error de captura');
    expect(ctx.api.listValuations).toHaveBeenCalledTimes(3);
  });

  it('keeps the key on a failed retry and renews it after editing; ASSET_HAS_ACTIVE_DISPOSAL on cancel is explained', () => {
    const { cmp, ctx, click } = mount(AssetValuationsComponent);
    click('valuation-new');
    ctx.api.createValuation.and.returnValue(throwError(() => httpError(500, 'X')));
    cmp.form.patchValue({ date: '2026-12-01', amount: 10 });
    cmp.submit();
    cmp.submit();
    const keys = ctx.api.createValuation.calls.allArgs().map((a) => a[2].idempotencyKey);
    expect(keys[0]).toBe(keys[1]);
    cmp.form.patchValue({ amount: 11 });
    cmp.submit();
    expect(ctx.api.createValuation.calls.mostRecent().args[2].idempotencyKey).not.toBe(keys[0]);
    ctx.api.cancelValuation.and.returnValue(throwError(() => httpError(409, 'ASSET_HAS_ACTIVE_DISPOSAL')));
    cmp.confirmCancel(valuation(), 'Motivo largo');
    expect(cmp.cancelError()).toContain('venta vigente');
  });

  it('read-only users see no write buttons', () => {
    const { q } = mount(AssetValuationsComponent, {}, asset(), false);
    expect(q('valuation-new')).toBeNull();
    expect(q('valuation-replace-7')).toBeNull();
    expect(q('valuation-cancel-7')).toBeNull();
  });
});

describe('AssetOwnershipComponent (EF-12)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('adjusts the ownership with percent, date and key; validates 0..100', () => {
    const { cmp, ctx, click } = mount(AssetOwnershipComponent);
    ctx.api.adjustOwnership.and.returnValue(of({ ownership: ownership({ id: 4, origin: 'ADJUSTMENT' }), asset: asset({ ownershipPercent: 40 }) }));
    click('ownership-new');
    cmp.form.patchValue({ from: '2026-12-01', percent: 120 });
    cmp.submit();
    expect(cmp.error()).toContain('0 y 100');
    cmp.form.patchValue({ percent: 40, reason: 'Venta de una parte' });
    cmp.submit();
    expect(ctx.api.adjustOwnership.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ effectiveFrom: '2026-12-01', percent: 40, reason: 'Venta de una parte' }));
  });

  it('DISPOSAL versions cannot be cancelled here; others can be replaced and cancelled', () => {
    const { ctx, q, fixture } = mount(AssetOwnershipComponent);
    ctx.api.listOwnership.and.returnValue(of([ownership(), ownership({ id: 5, origin: 'DISPOSAL', percent: 30, effectiveFrom: '2026-11-01' })]));
    fixture.componentInstance.reload();
    fixture.detectChanges();
    expect(q('ownership-replace-3')).not.toBeNull();
    expect(q('ownership-cancel-3')).not.toBeNull();
    expect(q('ownership-replace-5')).toBeNull();
    expect(q('ownership-cancel-5')).toBeNull();
    expect(q('ownership-row-5')?.textContent).toContain('anulando la venta');
  });

  it('replace requires a reason; cancel maps ASSET_HAS_ACTIVE_DISPOSAL', () => {
    const { cmp, ctx, click } = mount(AssetOwnershipComponent);
    click('ownership-replace-3');
    cmp.submit();
    expect(cmp.error()).toContain('motivo');
    ctx.api.cancelOwnership.and.returnValue(throwError(() => httpError(409, 'ASSET_HAS_ACTIVE_DISPOSAL')));
    cmp.confirmCancel(ownership(), 'Motivo largo');
    expect(cmp.cancelError()).toContain('venta vigente');
  });
});

describe('AssetDebtLinksComponent (EF-12)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('lists links, offers only unlinked active debts and links with a key', () => {
    const { cmp, ctx, click, q, fixture } = mount(AssetDebtLinksComponent);
    ctx.api.financing.and.returnValue(of(financing({ debts: [{ debtId: 5, name: 'Hipoteca', state: 'ACTIVE', financedCapital: 120_000_000, capitalAmortized: 0, interestPaid: 0, totalPaid: 0, capitalPending: 120_000_000, payments: [] }] })));
    cmp.ngOnInit();
    fixture.detectChanges();
    expect(q('financing-debt-5')?.textContent).toContain('Hipoteca');
    ctx.api.listDebtLinks.and.returnValue(of([]));
    cmp.reload();
    click('link-new');
    ctx.api.linkDebt.and.returnValue(of({ debtLink: debtLink({ id: 10 }), asset: asset() }));
    cmp.submit();
    expect(cmp.error()).toContain('Elige la deuda');
    cmp.debt.setValue('5');
    cmp.allocationAmount.setValue(120_000_000);
    expect(cmp.allocationPercentText()).toBe('100');
    cmp.submit();
    expect(ctx.api.linkDebt.calls.mostRecent().args[2].debtId).toBe(5);
    expect(ctx.api.linkDebt.calls.mostRecent().args[2].allocationPercent).toBe(100);
    expect(ctx.api.linkDebt.calls.mostRecent().args[2].idempotencyKey.length).toBeGreaterThanOrEqual(8);
  });

  it('loads active and paid debts through the real list contract and excludes linked debts', () => {
    const { cmp, ctx, click, fixture, q } = mount(AssetDebtLinksComponent);
    ctx.api.listDebtLinks.and.returnValue(of([debtLink({ debtId: 8, status: 'CANCELLED' })]));
    cmp.reload();
    ctx.api.debtAllocationOptions.and.returnValue(of([
      { debtId: 7, name: 'Cuota inicial pagada', state: 'PAID', financedCapital: 20_000_000, remainingCapital: 0, allocatedPercent: 0, availablePercent: 100, availableCapital: 20_000_000 },
      { debtId: 8, name: 'Ya vinculada', state: 'ACTIVE', financedCapital: 10, remainingCapital: 10, allocatedPercent: 100, availablePercent: 0, availableCapital: 0 },
      { debtId: 9, name: 'Hipoteca vigente', state: 'ACTIVE', financedCapital: 120_000_000, remainingCapital: 120_000_000, allocatedPercent: 0, availablePercent: 100, availableCapital: 120_000_000 }
    ]));
    click('link-new');
    fixture.detectChanges();
    expect(ctx.api.debtAllocationOptions).toHaveBeenCalledWith(1, 1);
    expect((q('link-debt') as HTMLSelectElement).textContent).toContain('Cuota inicial pagada');
    expect((q('link-debt') as HTMLSelectElement).textContent).toContain('Hipoteca vigente');
    expect((q('link-debt') as HTMLSelectElement).textContent).not.toContain('Ya vinculada');
  });

  it('maps ASSET_DEBT_ALREADY_LINKED and cancels with a reason', () => {
    const { cmp, ctx } = mount(AssetDebtLinksComponent);
    cmp.options.set([{ debtId: 5, name: 'Hipoteca', state: 'ACTIVE', financedCapital: 120_000_000, remainingCapital: 120_000_000, allocatedPercent: 0, availablePercent: 100, availableCapital: 120_000_000 }]);
    cmp.debt.setValue('5');
    cmp.allocationAmount.setValue(120_000_000);
    ctx.api.linkDebt.and.returnValue(throwError(() => httpError(422, 'ASSET_DEBT_ALREADY_LINKED')));
    cmp.submit();
    expect(cmp.error()).toContain('ya está vinculada');
    ctx.api.cancelDebtLink.and.returnValue(of({ asset: asset({ linkedDebt: null, equity: null }) }));
    cmp.confirmCancel(debtLink(), 'Ya no aplica');
    expect(ctx.api.cancelDebtLink).toHaveBeenCalledWith(1, 1, 9, 'Ya no aplica');
  });
});

describe('AssetCapitalizationsComponent (EF-12)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('explains the three treatments in plain language', () => {
    const { q } = mount(AssetCapitalizationsComponent);
    expect(q('definition-ACQUISITION')?.textContent).toContain('compra del activo');
    expect(q('definition-IMPROVEMENT')?.textContent).toContain('NO sube el valor comercial');
    expect(q('definition-MAINTENANCE')?.textContent).toContain('sigue siendo consumo');
  });

  it('feeds the expense picker from the candidates, shows the unclassified amount and defaults the amount to it', () => {
    const { cmp, ctx, click, q } = mount(AssetCapitalizationsComponent);
    click('cap-new');
    cmp.form.patchValue({ from: '2026-01-01', to: '2026-12-31', minAmount: 1000 });
    click('cand-search');
    expect(ctx.api.capitalizationCandidates).toHaveBeenCalledWith(1, { from: '2026-01-01', to: '2026-12-31', minAmount: 1000 });
    expect(q('cand-row-40')?.querySelector('[data-testid="cand-unclassified"]')?.textContent?.trim()).toBe(copText(8_000_000));
    click('cand-pick-40');
    expect(q('cand-selected')?.textContent).toContain(copText(8_000_000));
    expect(cmp.form.controls.amount.value).toBe(8_000_000);
  });

  it('rejects an amount above the unclassified part and submits the chosen treatment otherwise', () => {
    const { cmp, ctx, click } = mount(AssetCapitalizationsComponent);
    click('cap-new');
    click('cand-search');
    click('cand-pick-40');
    cmp.form.patchValue({ treatment: 'MAINTENANCE', amount: 9_000_000 });
    cmp.submit();
    expect(cmp.error()).toContain('sin clasificar');
    expect(ctx.api.capitalize).not.toHaveBeenCalled();
    ctx.api.capitalize.and.returnValue(of({ capitalization: capitalization({ treatment: 'MAINTENANCE' }), asset: asset() }));
    cmp.form.patchValue({ amount: 3_000_000 });
    cmp.submit();
    expect(ctx.api.capitalize.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ treatment: 'MAINTENANCE', expenseId: 40, amount: 3_000_000 }));
  });

  it('requires choosing an expense first; maps eligibility and classification conflicts', () => {
    const { cmp, ctx, click } = mount(AssetCapitalizationsComponent);
    click('cap-new');
    cmp.form.patchValue({ amount: 100 });
    cmp.submit();
    expect(cmp.error()).toContain('elige el gasto');
    click('cand-search');
    click('cand-pick-40');
    ctx.api.capitalize.and.returnValue(throwError(() => httpError(422, 'CAPITALIZATION_EXPENSE_ALREADY_CLASSIFIED')));
    cmp.submit();
    expect(cmp.error()).toContain('ya está clasificado');
    ctx.api.capitalize.and.returnValue(throwError(() => httpError(422, 'CAPITALIZATION_EXCEEDS_RECORD')));
    cmp.submit();
    expect(cmp.error()).toContain('sin clasificar');
  });

  it('replace requires a reason and sends it; cancel posts the reason', () => {
    const { cmp, ctx, click } = mount(AssetCapitalizationsComponent);
    click('cap-replace-11');
    cmp.submit();
    expect(cmp.error()).toContain('motivo');
    ctx.api.replaceCapitalization.and.returnValue(of({ capitalization: capitalization({ id: 12 }), asset: asset() }));
    cmp.form.patchValue({ reason: 'Cambia el tratamiento', treatment: 'ACQUISITION' });
    cmp.submit();
    const args = ctx.api.replaceCapitalization.calls.mostRecent().args;
    expect(args[2]).toBe(11);
    expect(args[3]).toEqual(jasmine.objectContaining({ treatment: 'ACQUISITION', expenseId: 40, reason: 'Cambia el tratamiento' }));
    ctx.api.cancelCapitalization.and.returnValue(of({ capitalization: capitalization({ status: 'CANCELLED' }), asset: asset() }));
    cmp.confirmCancel(capitalization(), 'Gasto mal clasificado');
    expect(ctx.api.cancelCapitalization).toHaveBeenCalledWith(1, 1, 11, 'Gasto mal clasificado');
  });
});

describe('AssetDisposalsComponent (EF-12)', () => {
  afterEach(() => TestBed.resetTestingModule());

  function open() {
    const m = mount(AssetDisposalsComponent, {}, asset({ ownershipPercent: 50 }));
    m.click('disposal-new');
    return m;
  }

  it('previews the carrying value as valuation x disposed percent and the loss against the proceeds', () => {
    const { cmp, click, q, fixture } = open();
    click('inc-search');
    expect(q('inc-row-61')?.textContent).toContain('Venta apartamento');
    cmp.form.patchValue({ percent: 20 });
    click('inc-check-61');
    fixture.detectChanges();
    expect(q('preview-carrying')?.textContent).toContain(copText(100_000_000));
    expect(q('preview-proceeds')?.textContent).toContain(copText(90_000_000));
    expect(q('preview-outcome')?.textContent).toContain('Pérdida');
    expect(q('preview-outcome')?.textContent).toContain(copText(10_000_000));
  });

  it('previews a gain when the proceeds exceed the carrying value, with recovery capped at the carrying value', () => {
    const { cmp, click, q, fixture } = open();
    click('inc-search');
    click('inc-check-61');
    cmp.form.patchValue({ percent: 10 });
    fixture.detectChanges();
    expect(q('preview-outcome')?.textContent).toContain('Ganancia');
    expect(q('preview-outcome')?.textContent).toContain(`Recuperación de valor: ${copText(50_000_000)}`);
  });

  it('requires at least one income and a percent within the current ownership', () => {
    const { cmp, ctx } = open();
    cmp.form.patchValue({ percent: 80 });
    cmp.submit();
    expect(cmp.error()).toContain('como máximo tu participación');
    cmp.form.patchValue({ percent: 20 });
    cmp.submit();
    expect(cmp.error()).toContain('uno o más ingresos');
    expect(ctx.api.dispose).not.toHaveBeenCalled();
  });

  it('submits the selected incomes with amounts and a key, then shows recovery of value and the result after the response', () => {
    const { cmp, ctx, click, q, fixture } = open();
    click('inc-search');
    click('inc-check-61');
    cmp.setAmount(61, '80000000');
    cmp.form.patchValue({ percent: 20 });
    ctx.api.dispose.and.returnValue(of({ disposal: disposal({ proceedsAmount: 80_000_000, recoveryOfValue: 80_000_000, gainLoss: -20_000_000 }), asset: asset({ ownershipPercent: 30 }) }));
    cmp.submit();
    fixture.detectChanges();
    const body = ctx.api.dispose.calls.mostRecent().args[2];
    expect(body.incomes).toEqual([{ incomeId: 61, amount: 80_000_000 }]);
    expect(body.disposedPercent).toBe(20);
    expect(body.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect(q('disposal-result')?.textContent).toContain('Pérdida');
    expect(q('disposal-result')?.textContent).toContain(copText(20_000_000));
  });

  it('maps the disposal errors and cancels with a reason', () => {
    const { cmp, ctx, click } = open();
    click('inc-search');
    click('inc-check-61');
    cmp.form.patchValue({ percent: 20 });
    for (const [code, text] of [['DISPOSAL_REQUIRES_VALUATION', 'necesita una valoración'], ['DISPOSAL_PROCEEDS_NOT_FULLY_REFERENCED', 'ingresos vigentes'], ['DISPOSAL_PERCENT_EXCEEDS_OWNERSHIP', 'supera la participación'], ['CASH_REFERENCE_EXCEEDS_RECORD', 'ingreso']] as const) {
      ctx.api.dispose.and.returnValue(throwError(() => httpError(422, code)));
      cmp.submit();
      expect(cmp.error()).withContext(code).toContain(text);
    }
    ctx.api.cancelDisposal.and.returnValue(of({ disposal: disposal({ status: 'CANCELLED' }), asset: asset() }));
    cmp.confirmCancel(disposal(), 'Venta anulada');
    expect(ctx.api.cancelDisposal).toHaveBeenCalledWith(1, 1, 21, 'Venta anulada');
  });

  it('lists past disposals with carrying value formula and outcome; disposed assets cannot register new ones', () => {
    const m = mount(AssetDisposalsComponent, {}, asset({ state: 'DISPOSED' }));
    m.ctx.api.listDisposals.and.returnValue(of([disposal()]));
    m.cmp.reload();
    m.fixture.detectChanges();
    expect(m.q('disposal-new')).toBeNull();
    expect(m.q('disposal-outcome')?.textContent).toContain('Pérdida');
    expect(m.q('disposal-row-21')?.textContent).toContain(copText(100_000_000));
  });
});

export type { Ctx };
