import { LIQUIDITY_ERROR_MESSAGES, isLiquidityPath, isPreviewStale, liquidityErrorMessage, liquidityMessage } from './liquidity-errors';

describe('liquidity-errors (EF-08)', () => {
  const http = (status: number, code?: string) => ({ status, error: code ? { code, message: 'English server text' } : null });

  it('translates every stable code to Spanish and never shows the server text', () => {
    for (const code of ['TRANSFER_SAME_ACCOUNT', 'TRANSFER_BEFORE_OPENING', 'TRANSFER_NOT_ALLOWED', 'OPENING_BALANCE_COVERS_TRANSFERS', 'OPENING_BALANCE_DATE_IN_FUTURE',
      'RECONCILIATION_PREVIEW_STALE', 'INCOME_DESTINATION_BEFORE_OPENING', 'LINK_EFFECTIVE_FROM_NOT_AFTER_CURRENT', 'IDEMPOTENCY_KEY_REUSED', 'FINANCIAL_ACCOUNT_HAS_BALANCE']) {
      expect(liquidityErrorMessage(http(422, code))).toBe(LIQUIDITY_ERROR_MESSAGES[code]);
      expect(liquidityErrorMessage(http(422, code))).not.toContain('English');
    }
  });

  it('maps the EF-09 foreign financial account 403 codes of debts and receivables (D4)', () => {
    for (const code of ['DEBT_FINANCIAL_ACCOUNT_NOT_ALLOWED', 'RECEIVABLE_FINANCIAL_ACCOUNT_NOT_ALLOWED']) {
      expect(liquidityErrorMessage(http(403, code))).toBe('Solo puedes mover cuentas financieras de las que eres titular');
    }
  });

  it('falls back by HTTP status for unknown codes, including 5xx', () => {
    expect(liquidityErrorMessage(http(500, 'WHATEVER'))).toContain('servidor');
    expect(liquidityErrorMessage(http(0))).toContain('conectar');
    expect(liquidityErrorMessage(http(403))).toContain('permiso');
    expect(liquidityErrorMessage(http(422))).toContain('reglas');
  });

  it('detects a stale reconciliation preview and liquidity paths', () => {
    expect(isPreviewStale(http(409, 'RECONCILIATION_PREVIEW_STALE'))).toBeTrue();
    expect(isPreviewStale(http(409, 'IDEMPOTENCY_KEY_REUSED'))).toBeFalse();
    expect(liquidityMessage(null)).toBeNull();
    expect(isLiquidityPath('/api/v1/accounts/1/financial-accounts/2/balance')).toBeTrue();
    expect(isLiquidityPath('/api/v1/accounts/1/payment-methods/5/financial-account')).toBeTrue();
    expect(isLiquidityPath('/api/v1/accounts/1/payment-methods')).toBeFalse();
    expect(isLiquidityPath('/api/v1/accounts/1/expenses')).toBeFalse();
  });

  it('EF-11: translates the 409 of a card-referenced record and of a fund-referenced card payment', () => {
    expect(liquidityErrorMessage(http(409, 'RECORD_REFERENCED_BY_CARD'))).toContain('movimiento de tarjeta');
    expect(liquidityErrorMessage(http(409, 'TRANSFER_REFERENCED_BY_FUND'))).toContain('fondo');
  });
});
