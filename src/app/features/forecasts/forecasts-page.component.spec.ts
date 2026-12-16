import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ForecastsApiService } from '../../core/forecasts/forecasts-api.service';
import { DialogService } from '../../shared/dialog/dialog.service';
import { ForecastsPageComponent } from './forecasts-page.component';

describe('ForecastsPageComponent (CICLOS-01 F4)', () => {
  const amount = (value: number | null) => ({ value, certainty: 'CONFIRMED' });
  const totals = Object.fromEntries(
    ['income', 'consumption', 'capital', 'interest', 'cashIn', 'cashOut', 'committed', 'budgetPlanned', 'executed', 'operationalDeficit', 'liquidityDeficit', 'receivablesCapital', 'receivablesInterest', 'pendingBudget'].map((k) => [k, amount(0)])
  );
  const view = {
    accountId: 1, asOf: '2026-12-10', scenario: 'BASE', horizon: 3, periodType: 'FINANCIAL_CYCLE',
    openingLiquidity: amount(1000), accumulatedDelta: amount(0), projectedLiquidity: amount(1000), completeness: 'COMPLETE',
    assumptions: ['INCOME_BASIS=ASSIGNED', 'SCENARIO=BASE'], warnings: [],
    periods: [{ label: '2027-01', start: '2026-12-15', end: '2027-01-14', confirmed: totals, estimated: totals, unknown: totals, warnings: [] }]
  };

  it('says which figures follow the assigned period and which the received date, and shows the income basis assumption', () => {
    TestBed.configureTestingModule({
      imports: [ForecastsPageComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } } } },
        { provide: ForecastsApiService, useValue: { get: () => of(view) } }
      ]
    });
    const fixture = TestBed.createComponent(ForecastsPageComponent);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    const informed = spyOn(TestBed.inject(DialogService), 'inform').and.resolveTo();

    expect(text).not.toContain('Los ingresos confirmados y el déficit operativo');
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="help-button"]')!.click();
    const message = informed.calls.mostRecent().args[0].message;
    expect(message).toContain('Los ingresos confirmados y el déficit operativo usan el período asignado');
    expect(message).toContain('la caja de entrada y la liquidez usan la fecha de recepción');
    expect(text).toContain('INCOME_BASIS=ASSIGNED');
  });

  it('offers only the account cycle and the calendar month, with no retrospective mode or custom day, and asks without cycleStartDay', () => {
    const get = jasmine.createSpy('get').and.returnValue(of(view));
    TestBed.configureTestingModule({
      imports: [ForecastsPageComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } } } },
        { provide: ForecastsApiService, useValue: { get } }
      ]
    });
    const fixture = TestBed.createComponent(ForecastsPageComponent);
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector('select[name="periodType"]') as HTMLSelectElement;

    expect(Array.from(select.options).map((o) => o.textContent?.trim())).toEqual(['Ciclo vigente de la cuenta', 'Mes calendario (comparación)']);
    expect(fixture.nativeElement.querySelector('input[name="cycleStartDay"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('retrospectivo');
    expect(get).toHaveBeenCalledWith(1, jasmine.objectContaining({ periodType: 'FINANCIAL_CYCLE' }));
    expect('cycleStartDay' in get.calls.mostRecent().args[1]).toBeFalse();
  });
});
