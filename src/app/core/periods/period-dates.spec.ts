import {
  addDaysIso,
  diffDaysIso,
  formatDayMonth,
  localIsoDate,
  monthDateRange,
  monthPeriodFromRange,
  monthsBetweenIso,
  parseIsoDate
} from './period-dates';

describe('period dates', () => {
  it('builds month ranges without UTC drift, including leap February', () => {
    expect(monthDateRange(2028, 2)).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(monthDateRange(2027, 2)).toEqual({ from: '2027-02-01', to: '2027-02-28' });
    expect(monthDateRange(2026, 12)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('detects exact calendar months only', () => {
    expect(monthPeriodFromRange('2026-05-01', '2026-05-31')).toEqual({ year: 2026, month: 5 });
    expect(monthPeriodFromRange('2026-05-02', '2026-05-31')).toBeNull();
    expect(monthPeriodFromRange('2026-05-01', '2026-06-30')).toBeNull();
    expect(monthPeriodFromRange('nope', '2026-05-31')).toBeNull();
  });

  it('validates real dates', () => {
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 });
    expect(parseIsoDate('2026-13-01')).toBeNull();
  });

  it('adds days across month and year boundaries', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29');
    expect(diffDaysIso('2026-11-15', '2026-12-14')).toBe(29);
  });

  it('formats the local date regardless of the timezone offset', () => {
    expect(localIsoDate(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
    expect(localIsoDate(new Date(2027, 0, 1, 0, 0, 1))).toBe('2027-01-01');
  });

  it('counts whole months between dates like the legacy validator', () => {
    expect(monthsBetweenIso('2024-01-01', '2026-01-01')).toBe(24);
    expect(monthsBetweenIso('2024-01-01', '2026-02-01')).toBe(25);
  });

  it('formats day and month', () => {
    expect(formatDayMonth('2026-11-15')).toBe('15 nov');
  });
});
