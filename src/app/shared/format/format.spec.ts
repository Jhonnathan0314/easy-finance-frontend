import { NOT_APPLICABLE, formatDate, formatDateTime, formatMoney, formatMonthYear, formatPercent, formatQuantity, formatText } from './format';
import { DateEsPipe, MoneyPipe } from './format.pipes';

const nbsp = (text: string) => text.replace(/ /g, ' ');

describe('format', () => {
  describe('formatMoney', () => {
    it('shows whole pesos without decimals and never hides relevant cents', () => {
      expect(nbsp(formatMoney(1234568))).toBe('$ 1.234.568');
      expect(nbsp(formatMoney(1234567.89))).toBe('$ 1.234.567,89');
      expect(nbsp(formatMoney(0.5))).toBe('$ 0,50');
      expect(nbsp(formatMoney(100.004))).toBe('$ 100');
      expect(nbsp(formatMoney(-2500.1))).toBe('-$ 2.500,10');
    });

    it('can force two decimals', () => {
      expect(nbsp(formatMoney(1000, { fractionDigits: 2 }))).toBe('$ 1.000,00');
    });

    it('keeps zero as a real value, distinct from unknown and not applicable', () => {
      expect(nbsp(formatMoney(0))).toBe('$ 0');
      expect(formatMoney(null)).toBe('Sin información');
      expect(formatMoney(undefined)).toBe('Sin información');
      expect(formatMoney(Number.NaN)).toBe('Sin información');
      expect(formatMoney(NOT_APPLICABLE)).toBe('No aplica');
    });
  });

  describe('formatPercent', () => {
    it('formats points and fractions with decimal comma', () => {
      expect(formatPercent(12.5)).toBe('12,5 %');
      expect(formatPercent(0.126825, { base: 'fraction' })).toBe('12,6825 %');
      expect(formatPercent(0.01, { base: 'fraction', fixed2: true })).toBe('1,00 %');
      expect(formatPercent(0)).toBe('0 %');
    });

    it('separates unknown, zero and not applicable', () => {
      expect(formatPercent(null)).toBe('Sin información');
      expect(formatPercent(NOT_APPLICABLE)).toBe('No aplica');
    });
  });

  describe('formatQuantity', () => {
    it('groups thousands and limits decimals', () => {
      expect(formatQuantity(1234567)).toBe('1.234.567');
      expect(formatQuantity(12.3456, 2)).toBe('12,35');
      expect(formatQuantity(0)).toBe('0');
      expect(formatQuantity(null)).toBe('Sin información');
    });
  });

  describe('dates', () => {
    it('never shifts a calendar date by time zone', () => {
      const original = Intl.DateTimeFormat;
      expect(formatDate('2026-01-01')).toBe('01/01/2026');
      expect(formatDate('2026-12-31')).toBe('31/12/2026');
      expect(formatDate('2026-03-01T00:00:00Z')).toBe('01/03/2026');
      expect(Intl.DateTimeFormat).toBe(original);
    });

    it('returns non-date text untouched and handles missing values', () => {
      expect(formatDate('Fin de período')).toBe('Fin de período');
      expect(formatDate(null)).toBe('Sin información');
      expect(formatDate(NOT_APPLICABLE)).toBe('No aplica');
      expect(new DateEsPipe().transform('2026-02-09')).toBe('09/02/2026');
    });

    it('renders instants in Colombia time (UTC-5), including the day change', () => {
      expect(formatDateTime('2026-12-15T02:30:00Z')).toBe('14/12/2026 21:30');
      expect(formatDateTime('2026-12-15T05:00:00Z')).toBe('15/12/2026 00:00');
      expect(formatDateTime('no es fecha')).toBe('no es fecha');
      expect(formatDateTime(null)).toBe('Sin información');
    });

    it('formats month and year in Spanish', () => {
      expect(formatMonthYear('2026-12-15')).toBe('diciembre de 2026');
    });
  });

  it('treats blank free text as no information', () => {
    expect(formatText('  ')).toBe('Sin información');
    expect(formatText('Mercado')).toBe('Mercado');
  });

  it('money pipe delegates to formatMoney', () => {
    expect(nbsp(new MoneyPipe().transform(10))).toBe('$ 10');
    expect(nbsp(new MoneyPipe().transform(10, 2))).toBe('$ 10,00');
  });
});
