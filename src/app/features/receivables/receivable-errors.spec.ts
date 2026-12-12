import { RECEIVABLE_ERROR_MESSAGES, isPreviewStale, receivableErrorMessage, warningMessage } from './receivable-errors';

/** Códigos listados en CONTRATO_FRONTEND_EF06.md (los comodines _* se enumeran con los códigos reales del backend). */
const CONTRACT_CODES = [
  'RECEIVABLE_NOT_FOUND', 'COUNTERPARTY_NOT_FOUND', 'RECEIVABLE_MOVEMENT_NOT_FOUND', 'RECEIVABLE_TERMS_NOT_FOUND',
  'IDEMPOTENCY_KEY_CONFLICT', 'RECEIVABLE_PREVIEW_STALE', 'COUNTERPARTY_NAME_EXISTS', 'COUNTERPARTY_ALREADY_ACTIVE', 'COUNTERPARTY_ALREADY_INACTIVE',
  'MOVEMENT_ALREADY_CANCELLED', 'RECEIVABLE_ALREADY_CANCELLED', 'TERMS_ALREADY_VOIDED',
  'COLLECTION_EXCEEDS_OUTSTANDING', 'MOVEMENT_CANCEL_WOULD_MAKE_BALANCE_NEGATIVE', 'MOVEMENT_REPLACE_WOULD_MAKE_BALANCE_NEGATIVE',
  'RECEIVABLE_CHRONOLOGY_NEGATIVE_BALANCE', 'RECEIVABLE_REQUIRES_ORIGIN_MOVEMENT', 'RECEIVABLE_HAS_ACTIVE_COLLECTIONS', 'RECEIVABLE_CANCELLED', 'RECEIVABLE_PAID',
  'COUNTERPARTY_INACTIVE', 'COUNTERPARTY_HAS_ACTIVE_RECEIVABLES', 'MOVEMENT_DATE_FUTURE', 'ORIGINATED_DATE_FUTURE', 'DATE_PRECISION_INVALID',
  'CASH_EFFECT_REQUIRED', 'CASH_EFFECT_INVALID_FOR_TYPE', 'CASH_EFFECT_REQUIRES_EXACT_DATE', 'CASH_EFFECT_REQUIRES_PAYMENT_METHOD', 'CASH_EFFECT_REQUIRES_PARTICIPANT',
  'CASH_NONE_REASON_REQUIRED', 'CASH_NONE_REASON_NOT_ALLOWED', 'CASH_NONE_NOTES_REQUIRED',
  'CASH_REFERENCE_REQUIRED', 'CASH_REFERENCE_INVALID', 'CASH_REFERENCE_NOT_FOUND', 'CASH_REFERENCE_NOT_ALLOWED',
  'PAYMENT_METHOD_NOT_ACTIVE', 'PARTICIPANT_NOT_ACTIVE', 'AMOUNT_NEGATIVE', 'AMOUNT_OUT_OF_RANGE', 'AMOUNT_SCALE_INVALID',
  'COLLECTION_AMOUNTS_REQUIRED', 'COLLECTION_AMOUNTS_INVALID', 'MOVEMENT_TYPE_INVALID', 'TERMS_INVALID', 'TERMS_PERIODICITY_REQUIRED',
  'TERMS_ORIGINAL_ALREADY_EXISTS', 'TERMS_EFFECTIVE_BEFORE_CURRENT', 'TERMS_EFFECTIVE_DATE_FUTURE', 'REASON_REQUIRED', 'IDEMPOTENCY_KEY_REQUIRED',
  'SUMMARY_RANGE_TOO_LARGE', 'SUMMARY_RANGE_INVALID', 'RECEIVABLE_INCONSISTENT', 'PRIOR_RECOVERY_EVIDENCE_REQUIRES_REPORTED_ORIGINAL',
  'VALIDATION_ERROR', 'MALFORMED_JSON', 'ACCOUNT_NOT_FOUND', 'ACCOUNT_NOT_ACTIVE'
];

describe('receivable errors (EF-06)', () => {
  it('translates every contract code into Spanish text', () => {
    for (const code of CONTRACT_CODES) {
      const message = RECEIVABLE_ERROR_MESSAGES[code];
      expect(message).withContext(code).toBeTruthy();
      expect(message).withContext(code).not.toMatch(/\b(the|not found|must)\b/i);
    }
  });

  it('maps by code first, never exposing the server English message', () => {
    const message = receivableErrorMessage({ status: 422, error: { code: 'COLLECTION_EXCEEDS_OUTSTANDING', message: 'Collection exceeds' } });
    expect(message).toContain('supera el capital pendiente');
    expect(message).not.toContain('Collection exceeds');
  });

  it('falls back by HTTP status and then to a generic Spanish message', () => {
    for (const status of [400, 401, 403, 404, 409, 422, 0]) {
      expect(receivableErrorMessage({ status, error: { code: 'UNKNOWN_CODE' } })).withContext(String(status)).toBeTruthy();
    }
    expect(receivableErrorMessage({ status: 401 })).toContain('sesión');
    expect(receivableErrorMessage({ status: 500 }, 'Texto propio')).toBe('Texto propio');
    expect(receivableErrorMessage(null)).toContain('No se pudo completar');
  });

  it('detects stale previews and translates warnings', () => {
    expect(isPreviewStale({ error: { code: 'RECEIVABLE_PREVIEW_STALE' } })).toBeTrue();
    expect(isPreviewStale({ error: { code: 'OTHER' } })).toBeFalse();
    expect(warningMessage('CHRONOLOGY_INCONCLUSIVE')).toContain('cronología');
    expect(warningMessage('OTHER')).toContain('aviso');
  });
});

describe('EF-09 receivable foreign account 403 (D4)', () => {
  it('maps RECEIVABLE_FINANCIAL_ACCOUNT_NOT_ALLOWED to the Spanish message', () => {
    expect(receivableErrorMessage({ status: 403, error: { code: 'RECEIVABLE_FINANCIAL_ACCOUNT_NOT_ALLOWED', message: 'English' } })).toBe('Solo puedes mover cuentas financieras de las que eres titular');
  });
});
