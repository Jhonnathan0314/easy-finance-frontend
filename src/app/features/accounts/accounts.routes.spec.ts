import { ACCOUNTS_ROUTES } from './accounts.routes';
import { accountRouteGuard } from '../../core/guards/account-route.guard';

describe('ACCOUNTS_ROUTES', () => {
  it('does not expose the removed financial consultation route', () => {
    const analyticsRoute = ACCOUNTS_ROUTES.find((route) => route.path === ':accountId/analytics');

    expect(analyticsRoute).toBeUndefined();
  });

  it('keeps account-scoped routes protected', () => {
    const dashboardRoute = ACCOUNTS_ROUTES.find((route) => route.path === ':accountId/dashboard');

    expect(dashboardRoute?.canActivate).toEqual([accountRouteGuard]);
    expect(dashboardRoute?.loadChildren).toBeDefined();
  });
});
