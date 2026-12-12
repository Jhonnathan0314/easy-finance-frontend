import { isHandledByFlowsPage, isHandledByFundsPage, isHandledByLiquidityPage } from './private-layout.component';

describe('PrivateLayout EF-08 helpers', () => {
  it('handles liquidity errors only while on the liquidity pages', () => {
    expect(isHandledByLiquidityPage('/api/v1/accounts/1/liquidity', '/app/accounts/1/liquidity')).toBeTrue();
    expect(isHandledByLiquidityPage('/api/v1/accounts/1/transfers', '/app/accounts/1/liquidity/transfers')).toBeTrue();
    expect(isHandledByLiquidityPage('/api/v1/accounts/1/financial-accounts/3/balance', '/app/accounts/1/liquidity/accounts/3')).toBeTrue();
    expect(isHandledByLiquidityPage('/api/v1/accounts/1/payment-methods/5/financial-account', '/app/accounts/1/liquidity/accounts')).toBeTrue();
    expect(isHandledByLiquidityPage('/api/v1/accounts/1/transfers', '/app/accounts/1/expenses')).toBeFalse();
    expect(isHandledByLiquidityPage('/api/v1/accounts/1/expenses', '/app/accounts/1/liquidity')).toBeFalse();
    expect(isHandledByLiquidityPage(undefined, '/app/accounts/1/liquidity')).toBeFalse();
  });
});

describe('PrivateLayout EF-09 helpers', () => {
  it('handles financial-flows errors only while on the financial-flows page', () => {
    expect(isHandledByFlowsPage('/api/v1/accounts/1/analytics/financial-flows', '/app/accounts/1/financial-flows')).toBeTrue();
    expect(isHandledByFlowsPage('/api/v1/accounts/1/analytics/financial-events', '/app/accounts/1/financial-flows')).toBeTrue();
    expect(isHandledByFlowsPage('/api/v1/accounts/1/analytics/financial-position', '/app/accounts/1/financial-flows')).toBeTrue();
    expect(isHandledByFlowsPage('/api/v1/accounts/1/analytics/financial-flows', '/app/accounts/1/dashboard')).toBeFalse();
    expect(isHandledByFlowsPage('/api/v1/accounts/1/analytics/cashflow', '/app/accounts/1/financial-flows')).toBeFalse();
    expect(isHandledByFlowsPage(undefined, '/app/accounts/1/financial-flows')).toBeFalse();
  });
});

describe('EF-10 funds error handling in the layout', () => {
  it('handles fund errors on the funds pages and coverage errors in expenses, but not expense edit errors', () => {
    expect(isHandledByFundsPage('/api/v1/accounts/1/funds/3/movements', '/app/accounts/1/funds/3')).toBeTrue();
    expect(isHandledByFundsPage('/api/v1/accounts/1/expenses/5/fund-coverage', '/app/accounts/1/expenses')).toBeTrue();
    expect(isHandledByFundsPage('/api/v1/accounts/1/funds', '/app/accounts/1/dashboard')).toBeFalse();
    expect(isHandledByFundsPage('/api/v1/accounts/1/expenses/5', '/app/accounts/1/expenses')).toBeFalse();
    expect(isHandledByFundsPage(undefined, '/app/accounts/1/funds')).toBeFalse();
  });
});
