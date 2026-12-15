import { liquidityErrorMessage } from '../liquidity/liquidity-errors';
import { httpError } from '../../features/funds/funds.fixtures';
import { CARD_DOCUMENTED_ERROR_CODES, CARD_ERROR_MESSAGES, cardErrorMessage, cardMessage, cardWarningText, isCardNotAllowed, isCardsPath } from './cards-errors';
import { CARD_WARNING_TEXTS } from '../../shared/labels/domains/cards.labels';

/** Lista literal de docs/api/cards-ef11.md (403, 422, 409) para que un código nuevo sin mensaje rompa la prueba. */
const DOC_422 = [
  'CARD_TERMS_INVALID', 'CARD_TERMS_OVERLAP', 'CARD_OPENING_COMPOSITION_INVALID', 'STATEMENT_DATE_INVALID', 'STATEMENT_AMOUNT_INVALID', 'STATEMENT_PERIOD_OVERLAP', 'STATEMENT_REASON_REQUIRED',
  'STATEMENT_NOT_RECONCILABLE', 'RECONCILIATION_CAUSE_INVALID', 'CARD_MOVEMENT_INVALID', 'CARD_MOVEMENT_BEFORE_OPENING', 'CARD_MOVEMENT_REFUND_REQUIRES_EXPENSE', 'CARD_REVERSAL_KIND_REQUIRED',
  'CARD_EXPENSE_INVALID', 'CARD_REFUND_BEFORE_EXPENSE', 'ACCOUNT_NOT_INITIALIZED', 'CARD_ACCOUNT_INVALID', 'FUND_CARD_ACCOUNT_INVALID', 'FUND_CARD_ACCOUNT_REQUIRED', 'FUND_TRANSFER_DESTINATION_MISMATCH', 'FUND_REFERENCE_EXCEEDS_RECORD'
];
const DOC_409 = ['CARD_REFUND_EXCEEDS_EXPENSE', 'CARD_CLASSIFICATION_EXCEEDS_EXPENSE', 'STATEMENT_NOT_ACTIVE', 'RECORD_REFERENCED_BY_CARD', 'TRANSFER_REFERENCED_BY_FUND', 'IDEMPOTENCY_KEY_REUSED', 'FUND_CARD_ACCOUNT_REFERENCED'];
const DOC_403 = ['CARD_ACCOUNT_NOT_ALLOWED'];
const DOC_WARNINGS = [
  'CARD_TERMS_MISSING', 'CARD_OPENING_COMPOSITION_MISSING', 'CARD_OPENING_MISMATCH', 'INSTALLMENT_CAPITAL_EXCEEDS_DECLARED_TOTAL', 'INACTIVE_CARD_WITH_BALANCE', 'STATEMENT_COMPONENTS_INCONSISTENT',
  'STATEMENT_BEFORE_OPENING', 'OVER_LIMIT', 'TRANSITION_BILLING_PERIOD', 'SHORT_BILLING_PERIOD', 'LONG_BILLING_PERIOD', 'CUT_DATE_DIFFERS_FROM_RULE', 'UNCLASSIFIED_CARD_CREDIT',
  'CARD_CHARGE_CLASSIFICATION_PENDING', 'CLOSING_OVERLAPS_STATEMENT'
];

describe('cards-errors (EF-11)', () => {
  it('maps every documented 403/409/422 code to a Spanish message (never the English server text)', () => {
    for (const code of [...DOC_403, ...DOC_422, ...DOC_409]) {
      const text = cardMessage(code);
      expect(text).withContext(code).toBeTruthy();
      expect(cardErrorMessage(httpError(422, code))).withContext(code).not.toContain('English');
    }
  });

  it('the documented list in code covers all the documented codes', () => {
    for (const code of CARD_DOCUMENTED_ERROR_CODES) {
      expect(CARD_ERROR_MESSAGES[code]).withContext(code).toBeTruthy();
    }
  });

  it('maps every documented warning to Spanish text and never echoes the English message', () => {
    for (const code of DOC_WARNINGS) {
      expect(CARD_WARNING_TEXTS[code]).withContext(code).toBeTruthy();
      expect(cardWarningText({ code, message: 'English server text' })).withContext(code).not.toContain('English');
    }
    expect(cardWarningText({ code: 'NEW_UNKNOWN', message: 'English server text' })).toBe('Aviso de datos de la tarjeta.');
  });

  it('falls back to the HTTP status text and the generic message', () => {
    expect(cardErrorMessage({ status: 403, error: {} })).toContain('No tienes permiso');
    expect(cardErrorMessage({ status: 0 })).toContain('No se pudo conectar');
    expect(cardErrorMessage(null)).toBeTruthy();
  });

  it('detects 403 CARD_ACCOUNT_NOT_ALLOWED and the cards paths', () => {
    expect(isCardNotAllowed(httpError(403, 'CARD_ACCOUNT_NOT_ALLOWED'))).toBeTrue();
    expect(isCardNotAllowed(httpError(403, 'FORBIDDEN'))).toBeFalse();
    expect(isCardsPath('/api/v1/accounts/1/card-accounts/13/statements')).toBeTrue();
    expect(isCardsPath('/api/v1/accounts/1/cards/overview')).toBeTrue();
    expect(isCardsPath('/api/v1/accounts/1/expenses')).toBeFalse();
  });

  it('the overdue wording never claims bank default', () => {
    for (const text of Object.values(CARD_WARNING_TEXTS)) {
      expect(text.toLowerCase()).not.toContain('mora bancaria');
    }
  });

  it('maps the payment method link 409 with the non-null counts', () => {
    const error = { status: 409, error: { code: 'PAYMENT_METHOD_LINK_REFERENCED_BY_CARD', message: 'English', details: [{ field: 'expenses', message: '3' }, { field: 'statements', message: '2' }, { field: 'cardMovements', message: '0' }, { field: 'cardFinancialAccountIds', message: '13' }] } };
    const text = cardErrorMessage(error);
    expect(text).toContain('No se puede cambiar el vínculo');
    expect(text).toContain('3 gastos');
    expect(text).toContain('2 extractos');
    expect(text).not.toContain('movimientos de tarjeta,');
    expect(text).not.toContain('English');
    expect(liquidityErrorMessage(error)).toBe(text);
    expect(cardErrorMessage({ status: 409, error: { code: 'PAYMENT_METHOD_LINK_REFERENCED_BY_CARD' } })).toContain('anula o ajusta');
    expect(cardErrorMessage(httpError(422, 'STATEMENT_PERIOD_OVERLAP'))).toContain('se cruza');
  });
});
