import { isHandledByReceivablesPage } from './private-layout.component';

describe('PrivateLayout EF-06 helpers', () => {
  it('handles receivables and counterparties errors only while on the receivables page', () => {
    expect(isHandledByReceivablesPage('/api/v1/accounts/1/receivables/5/movements', '/app/accounts/1/receivables/5')).toBeTrue();
    expect(isHandledByReceivablesPage('/api/v1/accounts/1/counterparties', '/app/accounts/1/receivables/counterparties')).toBeTrue();
    expect(isHandledByReceivablesPage('/api/v1/accounts/1/receivables', '/app/accounts/1/expenses')).toBeFalse();
    expect(isHandledByReceivablesPage('/api/v1/accounts/1/debts', '/app/accounts/1/receivables')).toBeFalse();
    expect(isHandledByReceivablesPage(undefined, '/app/accounts/1/receivables')).toBeFalse();
  });
});
