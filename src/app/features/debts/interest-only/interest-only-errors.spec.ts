import { GENERIC_ERROR_MESSAGE, INTEREST_ONLY_ERROR_MESSAGES, interestOnlyErrorMessage, interestOnlyMessage } from './interest-only-errors';

/** Códigos estables de EF-05 que el backend puede devolver (ver frontend-context/api/error-contract.md). */
const EF05_CODES = [
  'DEBT_INTEREST_RATE_INVALID',
  'DEBT_REPAYMENT_MODE_INVALID',
  'DEBT_INTEREST_ONLY_INSTALLMENTS_NOT_ALLOWED',
  'DEBT_NOT_INTEREST_ONLY',
  'INTEREST_PROJECTION_EXTRA_CAPITAL_INVALID',
  'CAPITAL_MOVEMENT_AMOUNT_INVALID',
  'CAPITAL_MOVEMENT_DATE_INVALID',
  'CAPITAL_MOVEMENT_TYPE_INVALID',
  'CAPITAL_MOVEMENT_DEBT_PAID',
  'CAPITAL_MOVEMENT_DEBT_CANCELLED',
  'CAPITAL_MOVEMENT_INITIAL_NOT_CANCELLABLE',
  'CAPITAL_MOVEMENT_ALREADY_CANCELLED',
  'CAPITAL_MOVEMENT_CANCEL_EXCEEDS_REMAINING_BALANCE',
  'CAPITAL_MOVEMENT_CASH_INFLOW_NOT_SUPPORTED',
  'CAPITAL_MOVEMENT_IDEMPOTENCY_CONFLICT',
  'DEBT_INTEREST_PERIOD_INVALID',
  'CAPITAL_MOVEMENT_DATE_PRECISION_INVALID',
  'CAPITAL_MOVEMENT_CASH_EFFECT_INVALID',
  'CAPITAL_MOVEMENT_CASH_NOT_READY',
  'CAPITAL_MOVEMENT_CASH_BEFORE_OPENING',
  'CAPITAL_MOVEMENT_PAYMENT_METHOD_INVALID',
  'CAPITAL_MOVEMENT_PARTICIPANT_INVALID',
  'CAPITAL_MOVEMENT_DATE_IN_FUTURE',
  'CAPITAL_MOVEMENT_CASH_REFERENCE_INVALID',
  'CAPITAL_MOVEMENT_CASH_DATA_NOT_ALLOWED',
  'DEBT_CAPITAL_MOVEMENT_NOT_FOUND',
  'DEBT_CAPITAL_INCONSISTENT',
  'DEBT_INTEREST_ONLY_CANCEL_WITH_ACTIVE_PAYMENTS'
];

describe('EF-05 error translations', () => {
  for (const code of EF05_CODES) {
    it(`translates ${code} into a Spanish, actionable message without exposing the code`, () => {
      const message = interestOnlyErrorMessage({ status: 422, error: { code, message: 'English technical server message.' } }, 'respaldo');

      expect(message).toBe(INTEREST_ONLY_ERROR_MESSAGES[code]);
      expect(message).not.toBe('respaldo');
      expect(message).not.toContain('English');
      expect(message).not.toContain(code);
      expect(message).not.toMatch(/[A-Z]{3,}_[A-Z_]{3,}/);
      expect(message.length).toBeGreaterThan(20);
      expect(interestOnlyMessage(code)).toBe(message);
    });
  }

  it('covers exactly the documented codes (EF-05 + EF-09 CAPITAL_MOVEMENT_CASH_*)', () => {
    expect(Object.keys(INTEREST_ONLY_ERROR_MESSAGES).sort()).toEqual([...EF05_CODES].sort());
  });

  it('uses the Spanish fallback for unknown codes and responses without body', () => {
    expect(interestOnlyErrorMessage({ error: { code: 'SOMETHING_NEW', message: 'English' } }, 'Texto de respaldo')).toBe('Texto de respaldo');
    expect(interestOnlyErrorMessage({ status: 0 }, 'Texto de respaldo')).toBe('Texto de respaldo');
    expect(interestOnlyMessage('SOMETHING_NEW')).toBeNull();
    expect(interestOnlyMessage(null)).toBeNull();
    expect(GENERIC_ERROR_MESSAGE).toContain('No se pudo completar');
  });

  it('translates the general debt codes the EF-05 endpoints can return (liquidada / cancelada)', () => {
    expect(interestOnlyErrorMessage({ error: { code: 'DEBT_ALREADY_PAID', message: 'English' } }, 'x')).toContain('liquidada');
    expect(interestOnlyErrorMessage({ error: { code: 'DEBT_NOT_ACTIVE', message: 'English' } }, 'x')).toContain('no está activa');
    expect(interestOnlyErrorMessage({ error: { code: 'DEBT_ALREADY_CANCELLED', message: 'English' } }, 'x')).toContain('cancelada');
    expect(interestOnlyErrorMessage({ error: { code: 'DEBT_CANCELLED', message: 'English' } }, 'x')).toContain('cancelada');
  });

  it('still translates EF-03 reconciliation codes through the same function', () => {
    expect(interestOnlyErrorMessage({ error: { code: 'RECONCILIATION_LINK_STALE' } }, 'x')).toContain('conciliación');
  });

  it('maps a 400 VALIDATION_ERROR about idempotencyKey to a clear message without breaking the generic VALIDATION_ERROR text', () => {
    const idem = { status: 400, error: { code: 'VALIDATION_ERROR', message: 'Validation failed', details: [{ field: 'idempotencyKey', message: 'must not be blank' }] } };
    const other = { status: 400, error: { code: 'VALIDATION_ERROR', message: 'Validation failed', details: [{ field: 'amount', message: 'must be positive' }] } };

    expect(interestOnlyErrorMessage(idem, 'x')).toBe('No se pudo identificar la solicitud. Cierra el formulario y vuelve a intentarlo.');
    expect(interestOnlyErrorMessage({ status: 400, error: { code: 'VALIDATION_ERROR', message: 'idempotencyKey is required' } }, 'x')).toContain('No se pudo identificar la solicitud');
    expect(interestOnlyErrorMessage(other, 'x')).toBe('Revisa los datos del formulario e inténtalo de nuevo.');
    expect(interestOnlyErrorMessage({ status: 400, error: { code: 'CAPITAL_MOVEMENT_DATE_INVALID', message: 'x', details: [{ field: 'idempotencyKey', message: 'x' }] } }, 'y')).toContain('fecha');
  });
});
