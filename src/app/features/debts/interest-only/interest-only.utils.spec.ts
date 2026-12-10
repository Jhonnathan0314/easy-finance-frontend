import { interestOnlyErrorMessage, formatPercent, fractionToPercent, isInterestOnly, monthYearText, movementDateText, paymentKindText, percentToFraction } from './interest-only.utils';
import { enumLabel } from '../../../shared/ui/enum-labels';

describe('interest-only utils', () => {
  it('converts a percentage into a decimal fraction (1 % = 0.01)', () => {
    expect(percentToFraction(1)).toBe(0.01);
    expect(percentToFraction(1.5)).toBe(0.015);
    expect(percentToFraction(100)).toBe(1);
    expect(percentToFraction('2,5')).toBe(0.025);
  });

  it('rounds half up to 6 decimals of the fraction without binary float drift', () => {
    expect(percentToFraction(0.07)).toBe(0.0007);
    expect(percentToFraction(1.00005)).toBe(0.010001);
    expect(percentToFraction(1.00004)).toBe(0.01);
    expect(percentToFraction(0.0001)).toBe(0.000001);
    expect(percentToFraction(1.1)).toBe(0.011);
  });

  it('returns 0 for empty, negative or invalid percentages', () => {
    expect(percentToFraction(null)).toBe(0);
    expect(percentToFraction(undefined)).toBe(0);
    expect(percentToFraction(-1)).toBe(0);
    expect(percentToFraction(0)).toBe(0);
    expect(percentToFraction('abc')).toBe(0);
  });

  it('formats fractions as Spanish percentages', () => {
    expect(fractionToPercent(0.01)).toBe(1);
    expect(formatPercent(0.01)).toBe('1,00 %');
    expect(formatPercent(0.12)).toBe('12,00 %');
    expect(formatPercent(0.126825)).toBe('12,6825 %');
  });

  it('treats a debt without repaymentMode as scheduled installments', () => {
    expect(isInterestOnly({})).toBeFalse();
    expect(isInterestOnly({ repaymentMode: null })).toBeFalse();
    expect(isInterestOnly({ repaymentMode: 'STANDARD' })).toBeFalse();
    expect(isInterestOnly({ repaymentMode: 'INTEREST_ONLY' })).toBeTrue();
    // Valor histórico tolerado: también es STANDARD.
    expect(isInterestOnly({ repaymentMode: 'SCHEDULED_INSTALLMENTS' })).toBeFalse();
    expect(isInterestOnly(null)).toBeFalse();
  });

  it('describes movement dates according to their precision', () => {
    expect(movementDateText('2025-12-10', 'EXACT')).toBe('2025-12-10');
    expect(movementDateText('2025-12-01', 'APPROXIMATE')).toBe('Aprox. dic 2025');
    expect(movementDateText(null, 'APPROXIMATE')).toBe('Fecha aproximada');
    expect(movementDateText(null, 'UNKNOWN')).toBe('Fecha desconocida');
    expect(movementDateText('2025-12-01', 'UNKNOWN')).toBe('Fecha desconocida');
  });

  it('never presents an approximate date as an exact day (month and year only) nor invents one for UNKNOWN', () => {
    // Aproximada: mes y año, sin el día, sea cual sea el día que llegue.
    expect(movementDateText('2025-12-01', 'APPROXIMATE')).toBe('Aprox. dic 2025');
    expect(movementDateText('2026-03-17', 'APPROXIMATE')).toBe('Aprox. mar 2026');
    expect(movementDateText('2024-01-31', 'APPROXIMATE')).not.toMatch(/\d{4}-\d{2}-\d{2}|\b31\b/);
    expect(movementDateText('fecha-rota', 'APPROXIMATE')).toBe('Fecha aproximada');
    // Exacta: día completo.
    expect(movementDateText('2025-12-10', 'EXACT')).toBe('2025-12-10');
    expect(movementDateText('2024-02-29', 'EXACT')).toBe('2024-02-29');
    // Desconocida: nunca una fecha, aunque el servidor envíe una.
    expect(movementDateText(null, 'UNKNOWN')).toBe('Fecha desconocida');
    expect(movementDateText('2025-12-01', 'UNKNOWN')).toBe('Fecha desconocida');
    expect(movementDateText(undefined, undefined)).toBe('Fecha desconocida');
  });

  it('converts ISO dates to «mmm aaaa» without timezone drift', () => {
    expect(monthYearText('2025-12-01')).toBe('dic 2025');
    expect(monthYearText('2025-01-31')).toBe('ene 2025');
    expect(monthYearText('2025-13-01')).toBeNull();
    expect(monthYearText(null)).toBeNull();
  });

  it('labels payment kinds and EF-05 enums in Spanish', () => {
    expect(paymentKindText('INTEREST_ONLY')).toBe('Solo intereses');
    expect(paymentKindText('CAPITAL_ONLY')).toBe('Abono a capital');
    expect(paymentKindText('MIXED')).toBe('Mixto');
    expect(paymentKindText(undefined)).toBe('');
    expect(enumLabel('STANDARD')).toBe('Estándar (cuotas o sin cuotas)');
    expect(enumLabel('SCHEDULED_INSTALLMENTS')).toBe('Estándar (cuotas o sin cuotas)');
    expect(enumLabel('INTEREST_ONLY')).toBe('Interés periódico sin plazo');
    expect(enumLabel('ADDITIONAL_DISBURSEMENT')).toBe('Ampliación de capital');
  });

  it('translates known backend error codes and falls back to a Spanish text (never the server message)', () => {
    expect(interestOnlyErrorMessage({ error: { code: 'CAPITAL_MOVEMENT_CANCEL_EXCEEDS_REMAINING_BALANCE', message: 'English' } }, 'x')).toContain('capital ya amortizado');
    expect(interestOnlyErrorMessage({ error: { code: 'INTEREST_PROJECTION_EXTRA_CAPITAL_INVALID', message: 'English' } }, 'x')).toContain('abono extra');
    expect(interestOnlyErrorMessage({ error: { code: 'OTHER', message: 'English message' } }, 'x')).toBe('x');
    expect(interestOnlyErrorMessage(null, 'respaldo')).toBe('respaldo');
  });
});
