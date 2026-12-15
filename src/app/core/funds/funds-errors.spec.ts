import { httpError } from '../../features/funds/funds.fixtures';
import { RECORD_REFERENCED_BY_FUND_MESSAGE, TRANSFER_REFERENCED_BY_FUND_MESSAGE, fundErrorDetails, fundErrorMessage, fundMessage, fundReferenceMessage, fundWarningText, isFundVersionConflict, isFundsPath } from './funds-errors';
import { liquidityErrorMessage } from '../liquidity/liquidity-errors';

const CODES_422 = [
  'FUND_BALANCE_INSUFFICIENT', 'FUND_MOVEMENT_DATE_INVALID', 'FUND_MOVEMENT_AMOUNT_INVALID', 'FUND_MOVEMENT_INVALID', 'FUND_NOT_ACTIVE', 'FUND_HELD_ACCOUNT_REQUIRED', 'FUND_HELD_ACCOUNT_INVALID',
  'FUND_HELD_ACCOUNT_OWNER_MISMATCH', 'FUND_TRANSFER_DESTINATION_MISMATCH', 'FUND_REFERENCE_EXCEEDS_RECORD', 'FUND_REFERENCE_RECORD_UNAVAILABLE', 'FUND_OPENING_EXISTS', 'FUND_TARGET_INVALID',
  'FUND_OWNER_INVALID', 'FUND_PARTICIPANT_INVALID', 'FUND_BALANCE_NOT_ZERO', 'FUND_STATE_INVALID', 'FUND_NAME_INVALID', 'FUND_CANCEL_REASON_REQUIRED', 'FUND_VERSION_REQUIRED', 'IDEMPOTENCY_KEY_INVALID',
  'ASOF_IN_FUTURE', 'PERIOD_TYPE_INVALID'
];
const CODES_OTHER = ['FUND_OPERATION_NOT_ALLOWED', 'FUND_FINANCIAL_ACCOUNT_NOT_ALLOWED', 'FUND_NOT_FOUND', 'FUND_MOVEMENT_NOT_FOUND', 'EXPENSE_NOT_FOUND', 'IDEMPOTENCY_KEY_REUSED', 'FUND_NAME_EXISTS', 'FUND_VERSION_CONFLICT', 'FUND_MOVEMENT_NOT_ACTIVE', 'RECORD_REFERENCED_BY_FUND', 'TRANSFER_REFERENCED_BY_FUND'];

describe('funds-errors (EF-10)', () => {
  it('maps every documented 422/403/404/409 code to a Spanish message (never the English server text)', () => {
    for (const code of [...CODES_422, ...CODES_OTHER]) {
      const text = fundMessage(code);
      expect(text).withContext(code).toBeTruthy();
      expect(fundErrorMessage(httpError(422, code))).withContext(code).not.toContain('English');
    }
  });

  it('explains a negative balance in plain language with the first date, the resulting and the final balance', () => {
    const text = fundErrorMessage(
      httpError(422, 'FUND_BALANCE_INSUFFICIENT', [
        { field: 'firstNegativeDate', message: '2026-12-16' },
        { field: 'resultingBalance', message: '-50000.00' },
        { field: 'finalBalance', message: '120000.00' }
      ])
    );
    expect(text).toContain('quedaría negativo');
    expect(text).toContain('16/12/2026');
    expect(text).toMatch(/50\.000/);
    expect(text).toMatch(/120\.000/);
    expect(text).toContain('anular un aporte');
  });

  it('still gives a clear message for a negative balance without details', () => {
    expect(fundErrorMessage(httpError(422, 'FUND_BALANCE_INSUFFICIENT'))).toContain('quedaría negativo');
  });

  it('reads details as a list or as a plain object', () => {
    expect(fundErrorDetails(httpError(422, 'X', [{ field: 'a', message: '1' }]))).toEqual({ a: '1' });
    expect(fundErrorDetails({ error: { details: { b: 2 } } })).toEqual({ b: '2' });
    expect(fundErrorDetails(null)).toEqual({});
  });

  it('falls back by HTTP status and detects the version conflict and fund paths', () => {
    expect(fundErrorMessage({ status: 0 })).toContain('conectar');
    expect(fundErrorMessage({ status: 403 })).toContain('permiso');
    expect(isFundVersionConflict(httpError(409, 'FUND_VERSION_CONFLICT'))).toBeTrue();
    expect(isFundsPath('/api/v1/accounts/1/funds/3')).toBeTrue();
    expect(isFundsPath('/api/v1/accounts/1/expenses/5/fund-coverage')).toBeTrue();
    expect(isFundsPath('/api/v1/accounts/1/expenses')).toBeFalse();
  });

  it('translates the reference locks in the expense and transfer screens', () => {
    expect(fundReferenceMessage('RECORD_REFERENCED_BY_FUND')).toBe(RECORD_REFERENCED_BY_FUND_MESSAGE);
    expect(fundReferenceMessage('TRANSFER_REFERENCED_BY_FUND')).toBe(TRANSFER_REFERENCED_BY_FUND_MESSAGE);
    expect(fundReferenceMessage('OTHER')).toBeNull();
    expect(liquidityErrorMessage(httpError(409, 'TRANSFER_REFERENCED_BY_FUND'))).toContain('aportes de un fondo');
    expect(liquidityErrorMessage(httpError(409, 'RECORD_REFERENCED_BY_FUND'))).toContain('utilización');
  });

  it('explains the data warnings in Spanish', () => {
    expect(fundWarningText({ code: 'OVER_RESERVED', details: { scope: 'TOTAL', free: -250000 } })).toMatch(/Sobre-reserva.*250\.000/);
    expect(fundWarningText({ code: 'FUND_REFERENCE_EXCEEDS_RECORD' })).toContain('suman más');
    expect(fundWarningText({ code: 'FUND_REFERENCE_RECORD_UNAVAILABLE' })).toContain('ya no está activa');
  });
});
