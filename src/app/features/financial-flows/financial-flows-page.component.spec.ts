import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { eventsPage, flowsApiSpy, flowsProviders, flowsView, periodFlows, positionView } from './financial-flows.fixtures';
import { FinancialFlowsPageComponent } from './financial-flows-page.component';

describe('FinancialFlowsPageComponent (EF-09)', () => {
  let fixture: ComponentFixture<FinancialFlowsPageComponent>;
  const q = (testid: string) => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const norm = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ');

  function setup(configure: (api: ReturnType<typeof flowsApiSpy>) => void = () => undefined, options: Parameters<typeof flowsProviders>[0] = {}) {
    const ctx = flowsProviders(options);
    configure(ctx.api);
    TestBed.configureTestingModule({ imports: [FinancialFlowsPageComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(FinancialFlowsPageComponent);
    fixture.detectChanges();
    return ctx.api;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('queries the current period clamped to today and loads flows, position and events with the same range', () => {
    const api = setup();
    const query = api.getFlows.calls.mostRecent().args[1];
    expect(query.from).toMatch(/^\d{4}-\d{2}-01$/);
    expect(query.groupBy).toBe('TOTAL');
    expect(query.to <= new Date(Date.now() + 86400000).toISOString().slice(0, 10)).toBeTrue();
    expect(api.getPosition).toHaveBeenCalledWith(1, query.to);
    expect(api.getEvents.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ from: query.from, to: query.to, page: 0 }));
  });

  it('renders the three labelled blocks, the title and the legacy note', () => {
    setup();
    expect(text()).toContain('Flujos financieros');
    expect(q('block-consumption')?.querySelector('h2')?.textContent).toBe('Consumo económico');
    expect(q('block-cash')?.querySelector('h2')?.textContent).toBe('Flujo de caja por secciones');
    expect(q('block-networth')?.querySelector('h2')?.textContent).toBe('Variación patrimonial financiera');
    expect(q('legacy-note')?.textContent).toContain('consumo conceptual');
  });

  it('states that incomes are by movement date, not by assigned period, and points to the summary', () => {
    setup();
    expect(q('flows-basis-note')?.textContent).toContain('por fecha del movimiento (no por período asignado)');
    expect(q('link-dashboard')).not.toBeNull();
  });

  it('shows economic consumption split into non-financial, paid and withheld financial cost, plus monetary total and economic result', () => {
    setup();
    expect(q('consumption-nonfinancial')?.textContent).toContain('400.000');
    expect(q('cost-paid')?.textContent).toContain('50.000');
    expect(q('cost-withheld')?.textContent).toContain('30.000');
    expect(q('consumption-total')?.textContent).toContain('480.000');
    expect(q('consumption-monetary')?.textContent).toContain('450.000');
    expect(q('income-operating')?.textContent).toContain('1.000.000');
    expect(q('income-financial')?.textContent).toContain('20.000');
    expect(q('economic-result')?.textContent).toContain('570.000');
  });

  it('separates non-monetary effects and states the withheld interest is not discounted twice', () => {
    setup();
    expect(q('block-nonmonetary')).not.toBeNull();
    expect(q('nonmonetary-interest')?.textContent).toContain('30.000');
    expect(q('nonmonetary-principal')?.textContent).toContain('120.000');
    expect(norm(q('withheld-note')?.textContent)).toContain('no se descuenta dos veces');
    // el consumo monetario (lo que salió) no es el consumo económico total
    expect(q('consumption-monetary')?.textContent).not.toBe(q('consumption-total')?.textContent);
  });

  it('shows every cash section with its figures (operating, financing, lending, financial income, transfers, net)', () => {
    setup();
    expect(q('cash-operating-in')?.textContent).toContain('1.000.000');
    expect(q('cash-operating-out')?.textContent).toContain('400.000');
    expect(q('cash-loans')?.textContent).toContain('2.000.000');
    expect(q('cash-principal')?.textContent).toContain('150.000');
    expect(q('cash-interest')?.textContent).toContain('50.000');
    expect(q('cash-lent')?.textContent).toContain('300.000');
    expect(q('cash-collected')?.textContent).toContain('100.000');
    expect(q('cash-financial-income')?.textContent).toContain('20.000');
    expect(q('cash-transfers')?.textContent).toContain('10.000');
    expect(q('cash-net')?.textContent).toContain('2.210.000');
    expect(q('cash-card')?.textContent).toContain('80.000');
  });

  it('shows a clear message instead of the cash table when no account is initialized (cash = null)', () => {
    setup((api) => api.getFlows.and.returnValue(of(flowsView({ total: periodFlows({ cash: null }) }))));
    expect(q('cash-unavailable')?.textContent).toContain('ninguna cuenta financiera tiene saldo de apertura');
    expect(q('cash-net')).toBeNull();
  });

  it('labels the net worth variation as FINANCIAL, shows both methods, the explained difference and «Patrimonio total: pendiente de registrar activos»', () => {
    setup();
    expect(q('networth-scope')?.textContent).toContain('Patrimonio financiero');
    expect(q('networth-scope')?.textContent).toContain('No es el patrimonio total');
    expect(q('total-networth-pending')?.textContent?.trim()).toContain('Patrimonio total: pendiente de registrar activos');
    expect(q('byflows-total')?.textContent).toContain('690.000');
    expect(q('snapshot-start')?.textContent).toContain('5.000.000');
    expect(q('snapshot-end')?.textContent).toContain('4.300.000');
    expect(q('snapshot-delta')?.textContent).toContain('700.000');
    expect(q('networth-difference')?.textContent).toContain('10.000');
    expect(q('explanation-UNASSIGNED_MOVEMENTS')?.textContent).toContain('sin cuenta financiera asignada');
    expect(q('explanation-NON_CASH_MOVEMENTS')?.textContent).toContain('sin efecto de caja');
    expect(q('networth-unexplained')?.textContent).toContain('Sin explicar');
  });

  it('explains when the snapshot method is unavailable (bySnapshots = null) and hides the difference', () => {
    setup((api) => api.getFlows.and.returnValue(of(flowsView({ total: periodFlows({ financialNetWorthChange: { ...periodFlows().financialNetWorthChange, bySnapshots: null, difference: null } }) }))));
    expect(q('snapshot-unavailable')).not.toBeNull();
    expect(q('networth-difference')).toBeNull();
    expect(q('byflows-total')).not.toBeNull();
  });

  it('shows both structural warnings in Spanish on every response', () => {
    setup();
    expect(q('structural-NON_FINANCIAL_ASSETS_NOT_INCLUDED_EF12')?.textContent).toContain('pendiente de registrar activos');
    expect(q('structural-CONSUMPTION_MAY_INCLUDE_ASSET_ACQUISITIONS_EF12')?.textContent).toContain('pendiente de clasificar adquisiciones');
    expect(q('notice-structural')?.textContent).toContain('patrimonio financiero');
  });

  it('never declares límited coverage complete: PARTIAL lists limitations; COMPLETE shows the complete badge', () => {
    setup((api) =>
      api.getFlows.and.returnValue(
        of(
          flowsView({
            completeness: 'PARTIAL',
            limitations: [{ code: 'UNDATED_FINANCING_MOVEMENTS', details: { count: 2, amount: 50000000 } }, { code: 'ACCOUNT_NOT_INITIALIZED' }],
            dataWarnings: [{ code: 'HISTORICAL_MOVEMENTS_WITHOUT_CASH_EFFECT' }]
          })
        )
      )
    );
    expect(q('notice-coverage-partial')?.textContent).toContain('Cobertura parcial');
    expect(q('notice-coverage-complete')).toBeNull();
    expect(q('limitation-UNDATED_FINANCING_MOVEMENTS')?.textContent).toContain('sin fecha exacta');
    expect(q('limitation-ACCOUNT_NOT_INITIALIZED')?.textContent).toContain('sin saldo de apertura');
    expect(q('data-HISTORICAL_MOVEMENTS_WITHOUT_CASH_EFFECT')?.textContent).toContain('Informativo');
  });

  it('shows the complete badge when completeness is COMPLETE', () => {
    setup((api) => api.getPosition.and.returnValue(of(positionView({ completeness: 'COMPLETE', limitations: [] }))));
    expect(q('notice-coverage-complete')).not.toBeNull();
    expect(q('notice-coverage-partial')).toBeNull();
  });

  it('renders the legacy bridge and the coverage summary', () => {
    setup();
    expect(q('bridge-LEGACY_CASH_OUTFLOW')?.textContent).toContain('600.000');
    expect(q('bridge-PRINCIPAL_REPAYMENTS')?.textContent).toContain('150.000');
    expect(q('bridge-WITHHELD_INTEREST')?.textContent).toContain('Interés retenido');
    expect(q('bridge-ECONOMIC_CONSUMPTION')?.textContent).toContain('Consumo económico');
    expect(q('coverage-cash')?.textContent).toContain('desde el corte');
    expect(q('coverage-cash')?.textContent).toContain('2026-12-01');
  });

  it('renders the financial position with otherAssets «pendiente de registrar activos», limitations and structural warning', () => {
    setup();
    expect(q('pos-liquidity')?.textContent).toContain('3.000.000');
    expect(q('pos-receivables')?.textContent).toContain('700.000');
    expect(q('pos-debts')?.textContent).toContain('248.000.000');
    expect(q('pos-cards')?.textContent).toContain('300.000');
    expect(q('pos-cards-basis')?.textContent).toContain('todos los cargos de tarjeta');
    expect(q('pos-net')?.textContent).toContain('244.600.000');
    expect(q('pos-other-assets')?.textContent?.trim()).toBe('Otros activos: pendiente de registrar activos');
    expect(q('pos-total-networth')?.textContent?.trim()).toContain('Patrimonio total: pendiente de registrar activos');
    expect(q('financial-position')?.textContent).toContain('Patrimonio financiero');
    expect(q('financial-position')?.textContent).toContain('sin fecha exacta');
  });

  it('renders the additive EF-12 lines only when present and keeps the existing figures untouched', () => {
    setup();
    expect(q('capitalized-investment')).toBeNull();
    expect(q('asset-disposal-proceeds')).toBeNull();
    TestBed.resetTestingModule();
    setup((api) =>
      api.getFlows.and.returnValue(
        of(
          flowsView({
            total: periodFlows({ capitalizedInvestment: 8_000_000, assetDisposalProceeds: 90_000_000 }),
            legacyBridge: [{ code: 'ASSET_CAPITALIZED', label: 'x', amount: -8_000_000 }, { code: 'ECONOMIC_CONSUMPTION', label: 'consumo', amount: 480_000 }]
          })
        )
      )
    );
    expect(q('capitalized-investment')?.textContent).toContain('8.000.000');
    expect(q('asset-disposal-proceeds')?.textContent).toContain('90.000.000');
    expect(q('consumption-total')?.textContent).toContain('480.000');
    expect(q('income-operating')?.textContent).toContain('1.000.000');
    expect(q('bridge-ASSET_CAPITALIZED')?.textContent).toContain('Compras de activos capitalizadas');
  });

  it('renders totalNetWorth, otherAssets and the otherLiabilities basis when the position carries them', () => {
    setup((api) =>
      api.getPosition.and.returnValue(
        of(positionView({ totalNetWorth: 500_000_000, components: { ...positionView().components, otherAssets: 250_000_000, otherLiabilities: 0, otherLiabilitiesBasis: 'NOT_MODELED_BY_DESIGN' } }))
      )
    );
    expect(q('pos-other-assets')?.textContent).toContain('250.000.000');
    expect(q('pos-total-networth')?.textContent).toContain('500.000.000');
    expect(q('pos-other-liabilities')?.textContent).toContain('no modelados por diseño');
  });

  it('shows the by-period breakdown only when the response has periods', () => {
    setup();
    expect(q('periods-breakdown')).toBeNull();
    TestBed.resetTestingModule();
    setup((api) => api.getFlows.and.returnValue(of(flowsView({ groupBy: 'PERIOD', periods: [periodFlows(), periodFlows({ period: { label: '2026-11', start: '2026-11-01', end: '2026-11-30' } })] }))));
    expect(q('periods-breakdown')).not.toBeNull();
    expect(q('period-row-2026-11-01')?.textContent).toContain('2026-11');
  });

  it('requests the last periods with groupBy PERIOD and the period type when the scope is widened', () => {
    const api = setup();
    fixture.componentInstance.scopeValue.set('LAST3');
    fixture.componentInstance.load();
    const query = api.getFlows.calls.mostRecent().args[1];
    expect(query.groupBy).toBe('PERIOD');
    expect(query.periodType).toBe('CALENDAR_MONTH');
  });

  it('requires cycleStartDay with RETROSPECTIVE_CYCLE before querying, also with groupBy TOTAL (D6)', () => {
    const api = setup();
    api.getFlows.calls.reset();
    api.getPosition.calls.reset();
    fixture.componentInstance.selection.set({ periodType: 'RETROSPECTIVE_CYCLE', year: 2026, month: 11, cycleStartDay: null as unknown as number });
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(api.getFlows).not.toHaveBeenCalled();
    expect(api.getPosition).not.toHaveBeenCalled();
    expect(text()).toContain('día de inicio del ciclo retrospectivo');
    fixture.componentInstance.selection.set({ periodType: 'RETROSPECTIVE_CYCLE', year: 2026, month: 11, cycleStartDay: 15 });
    fixture.componentInstance.load();
    expect(api.getFlows).toHaveBeenCalled();
  });

  it('shows the bridge liquidity net + receivables - debts = financial net worth with explicit components (D2)', () => {
    setup();
    expect(q('bridge-liquidity')?.textContent).toContain('3.000.000');
    expect(q('bridge-cards')?.textContent).toContain('300.000');
    expect(q('bridge-liquid-net')?.textContent).toContain('2.700.000');
    expect(q('bridge-receivables')?.textContent).toContain('700.000');
    expect(q('bridge-debts')?.textContent).toContain('248.000.000');
    expect(q('bridge-net')?.textContent).toContain('244.600.000');
    expect(q('position-bridge')?.textContent).toContain('Liquidez neta (liquidez − tarjetas)');
  });

  it('shows a loading state, then an empty-friendly error with retry when the request fails (translated, never the English text)', () => {
    const api = setup((a) => a.getFlows.and.returnValue(throwError(() => ({ status: 422, error: { code: 'FLOWS_RANGE_TOO_LARGE', message: 'English server text.' } }))));
    expect(q('flows-error')?.textContent).toContain('máximo permitido de 10 años');
    expect(text()).not.toContain('English server text.');
    expect(q('flows-error')?.querySelector('button')).not.toBeNull();
    api.getFlows.and.returnValue(of(flowsView()));
    (q('flows-error')!.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(q('flows-error')).toBeNull();
    expect(q('block-consumption')).not.toBeNull();
  });

  it('rejects a period that starts in the future without calling the backend', () => {
    const api = setup();
    api.getFlows.calls.reset();
    fixture.componentInstance.selection.set({ periodType: 'CALENDAR_MONTH', year: 2099, month: 1, cycleStartDay: 15 });
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(api.getFlows).not.toHaveBeenCalled();
    expect(q('range-error')?.textContent).toContain('empieza en el futuro');
  });

  it('is read-only and available for archived accounts (no write controls)', () => {
    setup(() => undefined, { archived: true });
    expect(q('block-consumption')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('form input[type="submit"], button.btn-success').length).toBe(0);
  });

  it('uses the position error text without hiding the flows', () => {
    setup((api) => api.getPosition.and.returnValue(throwError(() => ({ status: 422, error: { code: 'ASOF_IN_FUTURE', message: 'x' } }))));
    expect(q('position-error')?.textContent).toContain('no puede ser futura');
    expect(q('block-consumption')).not.toBeNull();
    expect(positionView().scope).toBe('FINANCIAL');
  });

  it('events ledger: filters by economicClass, paginates and shows non-monetary rows', () => {
    const api = setup();
    expect(q('events-counts')?.textContent).toContain('Costo financiero');
    // Regresión D1: el costo financiero ya está dentro de consumptionAmount; no se suma otra vez.
    expect(q('event-row-DEBT_PAYMENT:9:INTEREST')?.textContent).not.toContain('100.000');
    expect(q('event-row-DEBT_PAYMENT:10:CAPITAL')?.textContent).toContain('Sin dinero');
    expect(q('event-row-DEBT_PAYMENT:10:CAPITAL')?.textContent).toContain('ALREADY_WITHHELD');
    expect(q('events-page')?.textContent).toContain('Página 1 de 3');
    expect(q('events-prev') && (q('events-prev') as HTMLButtonElement).disabled).toBeTrue();

    (q('events-next') as HTMLButtonElement).click();
    expect(api.getEvents.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ page: 1, economicClass: null }));

    const select = q('events-class') as HTMLSelectElement;
    select.value = 'FINANCIAL_COST';
    select.dispatchEvent(new Event('change'));
    expect(api.getEvents.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ page: 0, economicClass: 'FINANCIAL_COST' }));
  });

  it('events ledger: empty and error states', () => {
    setup((api) => api.getEvents.and.returnValue(of(eventsPage({ content: [], totalElements: 0, totalPages: 0, countsByClass: {} }))));
    expect(q('events-empty')).not.toBeNull();
    TestBed.resetTestingModule();
    setup((api) => api.getEvents.and.returnValue(throwError(() => ({ status: 422, error: { code: 'ECONOMIC_CLASS_INVALID', message: 'x' } }))));
    expect(q('events-error')?.textContent).toContain('clase económica');
  });
});
