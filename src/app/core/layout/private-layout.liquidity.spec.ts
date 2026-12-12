import { isHandledByLiquidityPage } from './private-layout.component';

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
