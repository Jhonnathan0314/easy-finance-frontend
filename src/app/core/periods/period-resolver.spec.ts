import { PeriodLabel } from '../../shared/models';
import { addDaysIso, daysInMonth, diffDaysIso } from './period-dates';
import {
  CycleConfigEntry,
  addMonthsToLabel,
  formatPeriodLabel,
  labelForDateOperative,
  labelForDateRetrospective,
  labelIndex,
  listPeriods,
  normalizeConfigs,
  periodFromRange,
  resolveCalendarPeriod,
  resolveOperativePeriod,
  resolveRetrospectivePeriod,
  resolveSelectionPeriod,
  spanLastPeriods,
  startDayFor
} from './period-resolver';

/** PRNG determinista (mulberry32) para propiedades reproducibles. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomConfigs(random: () => number): CycleConfigEntry[] {
  const count = Math.floor(random() * 5);
  return Array.from({ length: count }, () => ({
    cycleStartDay: 1 + Math.floor(random() * 28),
    effectiveYear: 2024 + Math.floor(random() * 8),
    effectiveMonth: 1 + Math.floor(random() * 12)
  }));
}

describe('period resolver (EF-07 Anexo A.2)', () => {
  const s15: CycleConfigEntry[] = [{ cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 }];

  describe('target scenario (S=15 effective 2027-01)', () => {
    it('shortens 2026-12 to 1-14 dic as a transition cycle', () => {
      const period = resolveOperativePeriod({ year: 2026, month: 12 }, s15);

      expect(period.start).toBe('2026-12-01');
      expect(period.end).toBe('2026-12-14');
      expect(period.days).toBe(14);
      expect(period.transition).toBeTrue();
      expect(period.periodType).toBe('FINANCIAL_CYCLE');
    });

    it('resolves 2027-01 as 15 dic - 14 ene (year change) and 2027-02 as 15 ene - 14 feb', () => {
      expect(resolveOperativePeriod({ year: 2027, month: 1 }, s15)).toEqual(
        jasmine.objectContaining({ start: '2026-12-15', end: '2027-01-14', days: 31, transition: false })
      );
      expect(resolveOperativePeriod({ year: 2027, month: 2 }, s15)).toEqual(
        jasmine.objectContaining({ start: '2027-01-15', end: '2027-02-14', days: 31 })
      );
    });

    it('keeps months before the vigencia as natural calendar months', () => {
      const november = resolveOperativePeriod({ year: 2026, month: 11 }, s15);

      expect(november.start).toBe('2026-11-01');
      expect(november.end).toBe('2026-11-30');
      expect(november.periodType).toBe('CALENDAR_MONTH');
      expect(november.transition).toBeFalse();
    });

    it('is inclusive at the start: day 15 opens the cycle and day 14 closes the previous one', () => {
      expect(labelForDateOperative('2027-01-14', s15)).toEqual({ year: 2027, month: 1 });
      expect(labelForDateOperative('2027-01-15', s15)).toEqual({ year: 2027, month: 2 });
      expect(labelForDateOperative('2026-12-14', s15)).toEqual({ year: 2026, month: 12 });
      expect(labelForDateOperative('2026-12-15', s15)).toEqual({ year: 2027, month: 1 });
    });

    it('formats «Diciembre 2026 (15 nov – 14 dic)» style labels', () => {
      const retro = resolveRetrospectivePeriod({ year: 2026, month: 12 }, 15);

      expect(formatPeriodLabel(retro)).toBe('Diciembre 2026 (15 nov – 14 dic)');
      expect(formatPeriodLabel(resolveCalendarPeriod({ year: 2026, month: 12 }))).toBe('Diciembre 2026');
    });
  });

  describe('February, leap years and year changes', () => {
    it('handles February with S=15 in 2027 (28 days) and 2028 (leap, 29 days)', () => {
      expect(resolveRetrospectivePeriod({ year: 2027, month: 3 }, 15)).toEqual(
        jasmine.objectContaining({ start: '2027-02-15', end: '2027-03-14', days: 28 })
      );
      expect(resolveRetrospectivePeriod({ year: 2028, month: 3 }, 15)).toEqual(
        jasmine.objectContaining({ start: '2028-02-15', end: '2028-03-14', days: 29 })
      );
    });

    it('handles S=28 in February (no ambiguity)', () => {
      expect(resolveRetrospectivePeriod({ year: 2027, month: 2 }, 28)).toEqual(
        jasmine.objectContaining({ start: '2027-01-28', end: '2027-02-27' })
      );
      expect(resolveRetrospectivePeriod({ year: 2027, month: 3 }, 28)).toEqual(
        jasmine.objectContaining({ start: '2027-02-28', end: '2027-03-27' })
      );
    });

    it('treats S=1 as the natural calendar month, including 29 February 2028', () => {
      const february = resolveRetrospectivePeriod({ year: 2028, month: 2 }, 1);

      expect(february.start).toBe('2028-02-01');
      expect(february.end).toBe('2028-02-29');
      expect(daysInMonth(2028, 2)).toBe(29);
    });

    it('rolls January back to December of the previous year', () => {
      expect(resolveRetrospectivePeriod({ year: 2027, month: 1 }, 20)).toEqual(
        jasmine.objectContaining({ start: '2026-12-20', end: '2027-01-19' })
      );
    });
  });

  describe('vigencia changes', () => {
    it('shortens the cycle before a later start day (1 -> 28)', () => {
      const configs: CycleConfigEntry[] = [{ cycleStartDay: 28, effectiveYear: 2027, effectiveMonth: 3 }];
      const period = resolveOperativePeriod({ year: 2027, month: 2 }, configs);

      expect(period.start).toBe('2027-02-01');
      expect(period.end).toBe('2027-02-27');
      expect(period.transition).toBeTrue();
    });

    it('returns to calendar with a longer transition cycle (15 -> 1)', () => {
      const configs: CycleConfigEntry[] = [
        { cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 },
        { cycleStartDay: 1, effectiveYear: 2027, effectiveMonth: 6 }
      ];
      const transition = resolveOperativePeriod({ year: 2027, month: 5 }, configs);

      expect(transition.start).toBe('2027-04-15');
      expect(transition.end).toBe('2027-05-31');
      expect(transition.transition).toBeTrue();
      expect(resolveOperativePeriod({ year: 2027, month: 6 }, configs)).toEqual(
        jasmine.objectContaining({ start: '2027-06-01', end: '2027-06-30', periodType: 'CALENDAR_MONTH' })
      );
    });

    it('uses the latest vigencia whose effective label is <= the label', () => {
      const configs = normalizeConfigs([
        { cycleStartDay: 20, effectiveYear: 2028, effectiveMonth: 1 },
        { cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 }
      ]);

      expect(startDayFor({ year: 2026, month: 12 }, configs)).toBe(1);
      expect(startDayFor({ year: 2027, month: 6 }, configs)).toBe(15);
      expect(startDayFor({ year: 2028, month: 1 }, configs)).toBe(20);
    });

    it('ignores invalid start days (outside 1..28)', () => {
      expect(normalizeConfigs([{ cycleStartDay: 31, effectiveYear: 2027, effectiveMonth: 1 }])).toEqual([]);
      expect(normalizeConfigs([{ cycleStartDay: 0, effectiveYear: 2027, effectiveMonth: 1 }])).toEqual([]);
    });
  });

  describe('properties', () => {
    const labels = (from: PeriodLabel, count: number): PeriodLabel[] =>
      Array.from({ length: count }, (_, i) => addMonthsToLabel(from, i));

    it('covers every day with no gaps or overlaps over 10 years for random vigencias', () => {
      for (let seed = 1; seed <= 60; seed += 1) {
        const configs = normalizeConfigs(randomConfigs(rng(seed)));
        const periods = listPeriods({ year: 2024, month: 1 }, 120, (label) => resolveOperativePeriod(label, configs));

        for (let i = 1; i < periods.length; i += 1) {
          expect(periods[i].start).withContext(`seed ${seed} index ${i}`).toBe(addDaysIso(periods[i - 1].end, 1));
        }

        for (const period of periods) {
          expect(period.start <= period.end).withContext(`seed ${seed} ${period.year}-${period.month}`).toBeTrue();
          expect(period.days).toBe(diffDaysIso(period.start, period.end) + 1);
        }
      }
    });

    it('covers every day with no gaps or overlaps for every uniform S in 1..28 (retrospective)', () => {
      for (let day = 1; day <= 28; day += 1) {
        const periods = listPeriods({ year: 2024, month: 1 }, 120, (label) => resolveRetrospectivePeriod(label, day));

        for (let i = 1; i < periods.length; i += 1) {
          expect(periods[i].start).withContext(`S=${day} index ${i}`).toBe(addDaysIso(periods[i - 1].end, 1));
        }

        expect(periods.every((period) => !period.transition)).toBeTrue();
      }
    });

    it('label(date) after range is the identity and every date maps to exactly one label', () => {
      for (let seed = 100; seed < 130; seed += 1) {
        const configs = normalizeConfigs(randomConfigs(rng(seed)));

        for (const label of labels({ year: 2025, month: 1 }, 72)) {
          const period = resolveOperativePeriod(label, configs);
          expect(labelForDateOperative(period.start, configs)).withContext(`seed ${seed} start`).toEqual(label);
          expect(labelForDateOperative(period.end, configs)).withContext(`seed ${seed} end`).toEqual(label);
        }
      }
    });

    it('maps each date of a 3-year window to exactly one retrospective label containing it', () => {
      for (const day of [1, 2, 14, 15, 27, 28]) {
        for (let offset = 0; offset < 365 * 3; offset += 7) {
          const date = addDaysIso('2026-01-01', offset);
          const label = labelForDateRetrospective(date, day);
          expect(label).withContext(`S=${day} ${date}`).not.toBeNull();
          const period = resolveRetrospectivePeriod(label as PeriodLabel, day);
          expect(period.start <= date && date <= period.end).toBeTrue();
          // El período anterior y el siguiente no contienen la fecha.
          const before = resolveRetrospectivePeriod(addMonthsToLabel(label as PeriodLabel, -1), day);
          const after = resolveRetrospectivePeriod(addMonthsToLabel(label as PeriodLabel, 1), day);
          expect(before.end < date && date < after.start).toBeTrue();
        }
      }
    });

    it('labels are strictly increasing and consecutive in the label index', () => {
      const list = labels({ year: 2027, month: 11 }, 6);

      expect(list.map(labelIndex)).toEqual([...list.map(labelIndex)].sort((a, b) => a - b));
      expect(list[2]).toEqual({ year: 2028, month: 1 });
    });

    it('marks transition only where the start day changes between consecutive labels', () => {
      const configs = normalizeConfigs([{ cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 }]);
      const periods = listPeriods({ year: 2026, month: 10 }, 6, (label) => resolveOperativePeriod(label, configs));

      expect(periods.map((period) => period.transition)).toEqual([false, false, true, false, false, false]);
    });
  });

  describe('helpers', () => {
    it('resolveSelectionPeriod returns null without year or month and dispatches by type', () => {
      expect(resolveSelectionPeriod({ periodType: 'CALENDAR_MONTH', year: null, month: null, cycleStartDay: 15 }, [])).toBeNull();
      expect(
        resolveSelectionPeriod({ periodType: 'RETROSPECTIVE_CYCLE', year: 2026, month: 12, cycleStartDay: 15 }, s15)?.start
      ).toBe('2026-11-15');
      expect(
        resolveSelectionPeriod({ periodType: 'FINANCIAL_CYCLE', year: 2026, month: 12, cycleStartDay: 15 }, s15)?.end
      ).toBe('2026-12-14');
      expect(
        resolveSelectionPeriod({ periodType: 'CALENDAR_MONTH', year: 2026, month: 12, cycleStartDay: 15 }, s15)?.end
      ).toBe('2026-12-31');
    });

    it('spanLastPeriods covers the last N consecutive periods', () => {
      const resolve = (label: PeriodLabel) => resolveOperativePeriod(label, s15);

      expect(spanLastPeriods({ year: 2027, month: 2 }, 3, resolve)).toEqual({ from: '2026-12-01', to: '2027-02-14' });
    });

    it('periodFromRange recognizes only exact period ranges', () => {
      const resolve = (label: PeriodLabel) => resolveOperativePeriod(label, s15);

      expect(periodFromRange('2026-12-15', '2027-01-14', resolve)?.month).toBe(1);
      expect(periodFromRange('2026-12-15', '2027-01-15', resolve)).toBeNull();
      expect(periodFromRange('2026-12-01', '2026-12-14', resolve)?.transition).toBeTrue();
    });
  });

  describe('CICLOS-01 F2: una sola vigencia retroactiva (S, 2000-01) para todo el historial', () => {
    for (const day of [1, 15, 25, 28]) {
      it(`el día ${day} resuelve el mismo rango en todas las etiquetas, sin ciclos de transición`, () => {
        const entries: CycleConfigEntry[] = [{ cycleStartDay: day, effectiveYear: 2000, effectiveMonth: 1 }];

        for (let year = 2000; year <= 2040; year += 1) {
          for (let month = 1; month <= 12; month += 1) {
            const label = { year, month };
            const operative = resolveOperativePeriod(label, entries);
            const uniform = resolveRetrospectivePeriod(label, day);
            expect(operative.start).toBe(uniform.start);
            expect(operative.end).toBe(uniform.end);
            expect(operative.transition).toBeFalse();
          }
        }
      });
    }

    it('cada fecha cae en una sola etiqueta y los ciclos son consecutivos (día 15)', () => {
      const entries: CycleConfigEntry[] = [{ cycleStartDay: 15, effectiveYear: 2000, effectiveMonth: 1 }];
      expect(labelForDateOperative('2026-12-14', entries)).toEqual({ year: 2026, month: 12 });
      expect(labelForDateOperative('2026-12-15', entries)).toEqual({ year: 2027, month: 1 });
      expect(resolveOperativePeriod({ year: 2027, month: 1 }, entries).start).toBe(addDaysIso(resolveOperativePeriod({ year: 2026, month: 12 }, entries).end, 1));
    });
  });
});
