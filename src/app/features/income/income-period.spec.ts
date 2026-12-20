import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { PeriodStore } from '../../core/periods/period.store';
import { PeriodsApiService } from '../../core/periods/periods-api.service';
import { PeriodConfigResponseDto } from '../../shared/models';
import {
  AUTO_PERIOD_KEY,
  keyForIncome,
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

  it('suggests calendar month + 1 regardless of the day (October example)', () => {
    for (const day of [1, 10, 14, 15, 20, 31]) {
      expect(suggestedLabel(`2026-10-${String(day).padStart(2, '0')}`)).toEqual({ year: 2026, month: 11 });
    }
  });

  it('rolls December into January of the next year (14 and 15 Dec alike)', () => {
    expect(suggestedLabel('2026-12-14')).toEqual({ year: 2027, month: 1 });
    expect(suggestedLabel('2026-12-15')).toEqual({ year: 2027, month: 1 });
    expect(suggestedLabel('2026-12-31')).toEqual({ year: 2027, month: 1 });
  });

  it('applies month + 1 to every day from 2020 to 2031 (leap years, 31st, year change)', () => {
    for (let year = 2020; year <= 2031; year++) {
      for (let month = 1; month <= 12; month++) {
        const last = new Date(year, month, 0).getDate();
        const expected = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };

        for (let day = 1; day <= last; day++) {
          const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          expect(suggestedLabel(date)).withContext(date).toEqual(expected);
        }
      }
    }
    expect(suggestedLabel('2024-02-29')).toEqual({ year: 2024, month: 3 });
  });

  it('does not depend on the account cycle configuration', () => {
    for (const startDay of [1, 15, 25]) {
      storeWithCycle(startDay);
      expect(suggestedLabel('2026-05-20')).toEqual({ year: 2026, month: 6 });
      TestBed.resetTestingModule();
    }
  });

  it('falls back to today + 1 month for an invalid or missing date', () => {
    expect(suggestedLabel(null, '2026-12-20')).toEqual({ year: 2027, month: 1 });
    expect(suggestedLabel('2026-02-30', '2026-03-05')).toEqual({ year: 2026, month: 4 });
  });

  it('builds the request body from a selector key', () => {
    expect(toFinancialPeriodInput(AUTO_PERIOD_KEY)).toEqual({ mode: 'AUTO' });
    expect(toFinancialPeriodInput('2027-1')).toEqual({ mode: 'EXPLICIT', year: 2027, month: 1 });
    expect(toFinancialPeriodInput('1999-1')).toBeNull();
    expect(toFinancialPeriodInput('2027-13')).toBeNull();
    expect(toFinancialPeriodInput('nope')).toBeNull();
  });

  it('derives the current key of an income', () => {
    const window = { windowStart: '', windowEnd: '' };

    expect(keyForIncome({ financialPeriod: { year: 2027, month: 1, source: 'EXPLICIT', ...window } })).toBe('2027-1');
    expect(keyForIncome({ financialPeriod: { year: 2027, month: 1, source: 'AUTO', ...window } })).toBe('AUTO');
    expect(keyForIncome({})).toBe('AUTO');
  });

  it('formats short labels', () => {
    expect(shortPeriodLabel({ year: 2027, month: 1 })).toBe('Ene 2027');
  });
});
