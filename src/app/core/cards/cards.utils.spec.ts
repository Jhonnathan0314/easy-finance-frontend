import { BASIS_LEGEND, amountText, basisLabel, canWriteCard, cardArtFor, cardLiabilityBasisLabel, dateValueText, directionOf, minimumText, movementErrors, overdueKindText, paymentApplicationLabel, termsHints, termsRuleText } from './cards.utils';
import { OVERDUE_KIND_TEXTS } from '../../shared/labels/domains/cards.labels';

describe('cards.utils (EF-11)', () => {
  it('labels every basis and keeps the legend', () => {
    expect(basisLabel('CALCULATED')).toBe('Calculado');
    expect(basisLabel('DECLARED')).toBe('Declarado');
    expect(basisLabel('ESTIMATED')).toBe('Estimado');
    expect(basisLabel('NOT_ESTIMABLE')).toBe('No estimable');
    expect(BASIS_LEGEND).toContain('Estimado');
    expect(paymentApplicationLabel('ESTIMATED_FIFO')).toBe('Aplicación estimada, no confirmada por el banco');
  });

  it('minimum payment is never shown as 0 when unknown', () => {
    expect(minimumText(false, undefined)).toBe('No declarado');
    expect(minimumText(false, 0)).toBe('No declarado');
    expect(minimumText(true, 150_000)).toContain('150.000');
    expect(amountText(undefined)).toBe('No calculable');
  });

  it('NOT_ESTIMABLE dates have no date', () => {
    expect(dateValueText({ basis: 'NOT_ESTIMABLE' })).toBe('No estimable');
    expect(dateValueText({ date: '2026-12-15', basis: 'ESTIMATED' })).toBe('2026-12-15');
    expect(dateValueText(undefined)).toBe('No estimable');
  });

  it('overdue kinds do not claim bank default nor interest', () => {
    for (const kind of ['BELOW_MINIMUM', 'ABOVE_MINIMUM_BELOW_TOTAL', 'MINIMUM_UNKNOWN']) {
      const text = overdueKindText(kind) ?? '';
      expect(text).withContext(kind).toBeTruthy();
      expect(text.toLowerCase()).not.toContain('mora bancaria');
    }
    expect(OVERDUE_KIND_TEXTS['ABOVE_MINIMUM_BELOW_TOTAL']).toContain('No es mora');
    expect(overdueKindText(undefined)).toBeNull();
  });

  it('labels the card liability basis only when ALL_CARD_CHARGES', () => {
    expect(cardLiabilityBasisLabel('ALL_CARD_CHARGES')).toContain('todos los cargos');
    expect(cardLiabilityBasisLabel(undefined)).toBeNull();
  });

  it('direction derives from the kind', () => {
    expect(directionOf('INTEREST')).toBe('CHARGE');
    expect(directionOf('REFUND')).toBe('CREDIT');
    expect(directionOf('X')).toBeNull();
  });

  it('movement validation: refund needs the origin expense, reversal the reversed kind, classify needs an expense', () => {
    const base = { kind: 'INTEREST' as const, recordingMode: 'NEW_CHARGE', amount: '100', movementDate: '2026-12-01', expenseId: null, reversedKind: null };
    expect(movementErrors(base, '2026-12-12')).toEqual([]);
    expect(movementErrors({ ...base, kind: 'REFUND' }, '2026-12-12').join(' ')).toContain('gasto de origen');
    expect(movementErrors({ ...base, kind: 'CHARGE_REVERSAL' }, '2026-12-12').join(' ')).toContain('tipo de cargo');
    expect(movementErrors({ ...base, recordingMode: 'CLASSIFY_EXISTING_EXPENSE' }, '2026-12-12').join(' ')).toContain('elige ese gasto');
    expect(movementErrors({ ...base, amount: '0' }, '2026-12-12').join(' ')).toContain('mayor que cero');
    expect(movementErrors({ ...base, amount: '10.123' }, '2026-12-12').join(' ')).toContain('2 decimales');
    expect(movementErrors({ ...base, movementDate: '2027-01-01' }, '2026-12-12').join(' ')).toContain('futura');
  });

  it('terms hints: short months, transition, per statement', () => {
    expect(termsHints({ cutRule: 'FIXED_DAY', cutDay: 31, dueRule: 'DAYS_AFTER_CUT', dueDay: null }, null).join(' ')).toContain('último día del mes');
    expect(termsHints({ cutRule: 'FIXED_DAY', cutDay: 15, dueRule: 'DAYS_AFTER_CUT', dueDay: null }, 10).join(' ')).toContain('transición');
    expect(termsHints({ cutRule: 'PER_STATEMENT', cutDay: null, dueRule: 'PER_STATEMENT', dueDay: null }, null).join(' ')).toContain('No estimable');
    expect(termsHints({ cutRule: 'FIXED_DAY', cutDay: 15, dueRule: 'FIXED_DAY', dueDay: 30 }, 15).join(' ')).toContain('pago cae');
    expect(termsRuleText({ cutRule: 'FIXED_DAY', cutDay: 15, dueRule: 'DAYS_AFTER_CUT', dueDays: 20 })).toBe('corte el día 15 de cada mes; pago 20 días después del corte');
  });

  it('write permission: ADMIN any card, MEMBER own card, nobody on archived accounts', () => {
    expect(canWriteCard({ isAdmin: true, active: true, participantId: 7 }, { ownerParticipantId: 9 })).toBeTrue();
    expect(canWriteCard({ isAdmin: false, active: true, participantId: 9 }, { ownerParticipantId: 9 })).toBeTrue();
    expect(canWriteCard({ isAdmin: false, active: true, participantId: 9 }, { ownerParticipantId: 7 })).toBeFalse();
    expect(canWriteCard({ isAdmin: false, active: true, participantId: 9 }, { ownerParticipantId: null })).toBeFalse();
    expect(canWriteCard({ isAdmin: true, active: false, participantId: 7 }, { ownerParticipantId: 7 })).toBeFalse();
  });
});

describe('cardArtFor', () => {
  it('elige la imagen según franquicia y categoría del nombre', () => {
    expect(cardArtFor('AMERICAN EXPRESS PLATINUM JONATAN')?.src).toBe('cards/amex-platinum.png');
    expect(cardArtFor('MASTERCARD BLACK MARY')?.src).toBe('cards/mastercard-black.png');
    expect(cardArtFor('VISA CLÁSICA MARY')?.src).toBe('cards/visa-clasica.png');
    expect(cardArtFor('Visa Infinite Jonatan')?.src).toBe('cards/visa-infinite.png');
    expect(cardArtFor('Visa Infinite Jonatan')?.alt).toContain('Visa Infinite');
  });

  it('no muestra imagen cuando el nombre no coincide', () => {
    expect(cardArtFor('Visa')).toBeNull();
    expect(cardArtFor('Mastercard vieja')).toBeNull();
    expect(cardArtFor('')).toBeNull();
    expect(cardArtFor(undefined)).toBeNull();
  });
});
