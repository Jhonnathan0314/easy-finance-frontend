import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ExportsApiService } from '../../core/exports/exports-api.service';
import { PeriodStore } from '../../core/periods/period.store';
import { PeriodsApiService } from '../../core/periods/periods-api.service';
import { AccountStore } from '../../core/state/account.store';
import { ExportsPageComponent, exportFilename } from './exports-page.component';

describe('ExportsPageComponent', () => {
  let api: jasmine.SpyObj<ExportsApiService>;
  let clicked: string[];

  function configure(cycleStartDay?: number): ExportsPageComponent {
    api = jasmine.createSpyObj<ExportsApiService>('ExportsApiService', ['download']);
    api.download.and.returnValue(of(new Blob(['x'])));
    TestBed.configureTestingModule({
      imports: [ExportsPageComponent],
      providers: [
        { provide: ExportsApiService, useValue: api },
        { provide: AccountStore, useValue: { selectedAccountId: signal(1) } },
        {
          provide: PeriodsApiService,
          useValue: {
            resolvePeriod: (_id: number, p: { year: number; month: number }) =>
              of({ year: p.year, month: p.month, start: '2026-12-15', end: '2027-01-14', days: 31, periodType: 'FINANCIAL_CYCLE', transition: false })
          }
        }
      ]
    });

    if (cycleStartDay) {
      (TestBed.inject(PeriodStore) as unknown as { setState(state: object): void }).setState({
        accountId: 1,
        mode: 'FINANCIAL_CYCLE',
        businessDate: null,
        currentPeriod: null,
        configs: [{ cycleStartDay, effectiveYear: 2027, effectiveMonth: 1 }],
        pendingConfig: null
      });
    }

    const fixture = TestBed.createComponent(ExportsPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2027, 0, 20, 12, 0, 0));
    clicked = [];
    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      clicked.push(this.download);
    });
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    TestBed.resetTestingModule();
  });

  it('builds calendar file names exactly as before', () => {
    expect(exportFilename('incomes', 2026, 5)).toBe('easy-finance-incomes-export-2026-05.xlsx');
    expect(exportFilename('expenses', 2026)).toBe('easy-finance-expenses-export-2026.xlsx');
    expect(exportFilename('debts')).toBe('easy-finance-debts-export.xlsx');
  });

  it('builds cycle file names with the effective range (A.3)', () => {
    const cycle = { year: 2027, month: 1, start: '2026-12-15', end: '2027-01-14', days: 31, periodType: 'FINANCIAL_CYCLE' as const, transition: false };

    expect(exportFilename('incomes', 2027, 1, cycle)).toBe('easy-finance-incomes-export-2027-01-ciclo_20261215-20270114.xlsx');
  });

  it('exports a calendar year without period params', () => {
    const component = configure();

    component.download('incomes');

    expect(api.download).toHaveBeenCalledWith(1, 'incomes', 2027, undefined, undefined);
    expect(clicked).toEqual(['easy-finance-incomes-export-2027.xlsx']);
  });

  it('does not send period params for modules without period', () => {
    const component = configure(15);

    component.download('debts');

    expect(api.download).toHaveBeenCalledWith(1, 'debts', undefined, undefined, undefined);
    expect(clicked).toEqual(['easy-finance-debts-export.xlsx']);
  });

  it('defaults to the current cycle on cycle accounts and names the file with the range', () => {
    const component = configure(15);

    expect(component.selection()).toEqual(jasmine.objectContaining({ periodType: 'FINANCIAL_CYCLE', year: 2027, month: 2 }));
    component.selection.set({ periodType: 'FINANCIAL_CYCLE', year: 2027, month: 1, cycleStartDay: 15 });
    component.download('expenses');

    expect(api.download.calls.mostRecent().args[4]).toEqual(jasmine.objectContaining({ periodType: 'FINANCIAL_CYCLE' }));
    expect(clicked).toEqual(['easy-finance-expenses-export-2027-01-ciclo_20261215-20270114.xlsx']);
  });

  it('supports retrospective exports with an explicit start day', () => {
    const component = configure();
    component.selection.set({ periodType: 'RETROSPECTIVE_CYCLE', year: 2026, month: 12, cycleStartDay: 15 });

    component.download('budgets');

    expect(api.download.calls.mostRecent().args).toEqual([
      1,
      'budgets',
      2026,
      12,
      jasmine.objectContaining({ periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 15 })
    ]);
    expect(clicked).toEqual(['easy-finance-budgets-export-2026-12-ciclo_20261115-20261214.xlsx']);
  });
});
