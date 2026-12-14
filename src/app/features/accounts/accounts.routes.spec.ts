import { ACCOUNTS_ROUTES } from './accounts.routes';
import { accountRouteGuard } from '../../core/guards/account-route.guard';

describe('ACCOUNTS_ROUTES', () => {
  it('loads account analytics with the account guard and preserves accountId', () => {
    const analyticsRoute = ACCOUNTS_ROUTES.find((route) => route.path === ':accountId/analytics');

    expect(analyticsRoute).toBeDefined();
    expect(analyticsRoute?.canActivate).toEqual([accountRouteGuard]);
    expect(analyticsRoute?.loadChildren).toBeDefined();
    expect(analyticsRoute?.redirectTo).toBeUndefined();
  });
});
