import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { PeriodStore } from '../../core/periods/period.store';
import { PeriodsApiService } from '../../core/periods/periods-api.service';
import { PeriodConfigResponseDto } from '../../shared/models';
import {
  AUTO_PERIOD_KEY,
  keyForIncome,
  periodShift,
  shortPeriodLabel,
  suggestedLabel,
  toFinancialPeriodInput
} from './income-period';

describe('income-period (CICLOS-01 F1)', () => {
  function storeWithCycle(startDay: number | null): PeriodStore {
    const config = startDay
      ? ({ mode: 'FINANCIAL_CYCLE', configs: [{ cycleStartDay: startDay, effectiveYear: 2026, effectiveMonth: 1 }] } as PeriodConfigResponseDto)
      : null;
    TestBed.configureTestingModule({ providers: [{ provide: PeriodsApiService, useValue: { getPeriodConfig: () => of(config) } }] });
    const store = TestBed.inject(PeriodStore);
    store.ensureLoaded(1).subscribe();
    return store;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('suggests the calendar month with cycle start day 1', () => {
    const store = storeWithCycle(1);

    expect(suggestedLabel(store, '2026-05-31')).toEqual({ year: 2026, month: 5 });
    expect(suggestedLabel(store, '2026-06-01')).toEqual({ year: 2026, month: 6 });
  });

  it('suggests the closing-month label for a cycle starting on day 15', () => {
    const store = storeWithCycle(15);

    expect(suggestedLabel(store, '2026-05-14')).toEqual({ year: 2026, month: 5 });
    expect(suggestedLabel(store, '2026-05-15')).toEqual({ year: 2026, month: 6 });
    expect(suggestedLabel(store, '2026-12-20')).toEqual({ year: 2027, month: 1 });
  });

  it('suggests the closing-month label for a cycle starting on day 25', () => {
    const store = storeWithCycle(25);

    expect(suggestedLabel(store, '2026-05-24')).toEqual({ year: 2026, month: 5 });
    expect(suggestedLabel(store, '2026-05-25')).toEqual({ year: 2026, month: 6 });
  });

  it('builds the request body from a selector key', () => {
    expect(toFinancialPeriodInput(AUTO_PERIOD_KEY)).toEqual({ mode: 'AUTO' });
    expect(toFinancialPeriodInput('2027-1')).toEqual({ mode: 'EXPLICIT', year: 2027, month: 1 });
    expect(toFinancialPeriodInput('1999-1')).toBeNull();
    expect(toFinancialPeriodInput('2027-13')).toBeNull();
    expect(toFinancialPeriodInput('nope')).toBeNull();
  });

  it('derives the current key and shift of an income', () => {
    const window = { windowStart: '', windowEnd: '' };

    expect(keyForIncome({ financialPeriod: { year: 2027, month: 1, source: 'EXPLICIT', ...window } })).toBe('2027-1');
    expect(keyForIncome({ financialPeriod: { year: 2027, month: 1, source: 'AUTO', ...window } })).toBe('AUTO');
    expect(keyForIncome({})).toBe('AUTO');
    expect(periodShift({ financialPeriod: { year: 2027, month: 1, source: 'EXPLICIT', ...window }, suggestedPeriod: { year: 2026, month: 12 } })).toBe('ahead');
    expect(periodShift({ financialPeriod: { year: 2026, month: 11, source: 'EXPLICIT', ...window }, suggestedPeriod: { year: 2026, month: 12 } })).toBe('behind');
    expect(periodShift({ financialPeriod: { year: 2026, month: 12, source: 'EXPLICIT', ...window }, suggestedPeriod: { year: 2026, month: 12 } })).toBeNull();
    expect(periodShift({ financialPeriod: { year: 2027, month: 1, source: 'AUTO', ...window }, suggestedPeriod: { year: 2026, month: 12 } })).toBeNull();
  });

  it('formats short labels', () => {
    expect(shortPeriodLabel({ year: 2027, month: 1 })).toBe('Ene 2027');
  });
});
