import { HttpErrorResponse } from '@angular/common/http';

import {
  acknowledgementLabel,
  addDays,
  apiErrorCode,
  apiErrorMessage,
  reconciliationMessage,
  treatmentOptionLabel,
  treatmentShortLabel
} from './reconciliation-messages';

describe('reconciliation messages (EF-03)', () => {
  const codes = [
    'RECONCILIATION_PREVIEW_STALE', 'DEBT_PAYMENT_ALREADY_RECONCILED', 'EXPENSE_ALREADY_RECONCILED',
    'DEBT_PAYMENT_RECONCILIATION_TREATMENT_CONFLICT', 'RECONCILIATION_DIFFERENCES_NOT_ACKNOWLEDGED', 'RECONCILIATION_TREATMENT_REQUIRED',
    'RECONCILIATION_TREATMENT_INVALID', 'DEBT_RECONCILIATION_BUDGET_IMPACT_NOT_SUPPORTED', 'DEBT_RECONCILIATION_DEBT_NOT_MANUAL',
    'DEBT_RECONCILIATION_DEBT_CANCELLED', 'DEBT_PAYMENT_RECONCILIATION_PAYMENT_NOT_ACTIVE', 'DEBT_PAYMENT_RECONCILIATION_PAYMENT_NOT_CASH_OUTFLOW',
    'EXPENSE_RECONCILIATION_EXPENSE_NOT_ACTIVE', 'EXPENSE_RECONCILIATION_EXPENSE_NOT_SIMPLE', 'EXPENSE_RECONCILIATION_EXPENSE_ORIGIN_NOT_ALLOWED',
    'EXPENSE_RECONCILIATION_EXPENSE_NOT_PAID', 'EXPENSE_RECONCILED_FINANCIAL_EDIT_NOT_ALLOWED', 'EXPENSE_RECONCILED_CANCEL_NOT_ALLOWED',
    'EXPENSE_RECONCILED_DUPLICATE_NOT_ALLOWED', 'DEBT_PAYMENT_RECONCILED_FINANCIAL_EDIT_NOT_ALLOWED', 'DEBT_PAYMENT_RECONCILED_CANCEL_NOT_ALLOWED',
    'DEBT_RECONCILED_CANCEL_NOT_ALLOWED', 'DEBT_PAYMENT_RECONCILED_CASHFLOW_TREATMENT_NOT_ALLOWED'
  ];

  it('has a Spanish message for every contract error code', () => {
    for (const code of codes) {
      expect(reconciliationMessage(code)).withContext(code).toBeTruthy();
    }
  });

  it('tells the user to unlink first for blocked mutations', () => {
    for (const code of codes.filter((item) => item.includes('RECONCILED_'))) {
      expect(reconciliationMessage(code)?.toLowerCase()).withContext(code).toContain('desvincul');
    }
  });

  it('returns null for unknown codes and reads the code/message from API errors', () => {
    expect(reconciliationMessage('UNKNOWN')).toBeNull();
    const error = new HttpErrorResponse({ status: 409, error: { code: 'RECONCILIATION_PREVIEW_STALE', message: 'x' } });

    expect(apiErrorCode(error)).toBe('RECONCILIATION_PREVIEW_STALE');
    expect(apiErrorMessage(error, 'fallback')).toContain('Revise nuevamente');
    expect(apiErrorMessage({ error: { code: 'OTHER', message: 'Mensaje del servidor' } }, 'fallback')).toBe('Mensaje del servidor');
    expect(apiErrorMessage(null, 'fallback')).toBe('fallback');
  });

  it('adds days across month and year boundaries without timezone drift', () => {
    expect(addDays('2026-07-02', -10)).toBe('2026-06-22');
    expect(addDays('2026-12-28', 10)).toBe('2027-01-07');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('labels treatments and acknowledgements', () => {
    expect(treatmentOptionLabel('PAYMENT_PLUS_EXCESS')).toBe('Dinero adicional que sí pagué');
    expect(treatmentOptionLabel('PAYMENT_ONLY')).toBe('Diferencia al registrar el movimiento');
    expect(treatmentShortLabel('PAYMENT_ONLY')).toBeTruthy();
    expect(treatmentShortLabel(null)).toBe('');
    expect(acknowledgementLabel('MONTH_DIFFERENT')).toContain('meses distintos');
  });
});
