import { NAVIGATION_GROUPS, activeGroupId, isItemActive, itemSegments } from './navigation';

const items = NAVIGATION_GROUPS.flatMap((group) => group.items);
const item = (label: string) => items.find((entry) => entry.label === label)!;

describe('navigation', () => {
  it('has unique labels, group ids and account-scoped segments', () => {
    expect(new Set(items.map((entry) => entry.label)).size).toBe(items.length);
    expect(new Set(NAVIGATION_GROUPS.map((group) => group.id)).size).toBe(NAVIGATION_GROUPS.length);
    expect(NAVIGATION_GROUPS.every((group) => group.items.length > 0)).toBeTrue();
  });

  it('exposes every account-scoped route of the application', () => {
    const exposed = items.filter((entry) => entry.segment).map((entry) => itemSegments(entry).join('/'));

    for (const segment of ['quick-actions', 'dashboard', 'expenses', 'debts', 'receivables', 'liquidity', 'cards', 'funds', 'funds/goals', 'projects', 'alerts', 'assets', 'net-worth', 'financial-flows', 'forecasts', 'analytics', 'budgets', 'income', 'catalogs', 'imports', 'exports', 'audit', 'settings/members']) {
      expect(exposed).toContain(segment);
    }
  });

  it('marks an item active by whole segments, including nested routes', () => {
    expect(isItemActive(item('Gastos'), '/app/accounts/1/expenses/credit-card-closing?x=1')).toBeTrue();
    expect(isItemActive(item('Gastos'), '/app/accounts/1/expenses-other')).toBeFalse();
    expect(isItemActive(item('Cuentas financieras'), '/app/accounts/1/liquidity/accounts/3')).toBeTrue();
    expect(isItemActive(item('Mis cuentas'), '/app/accounts')).toBeTrue();
    expect(isItemActive(item('Mis cuentas'), '/app/accounts/1/expenses')).toBeFalse();
  });

  it('keeps Fondos and Metas de ahorro mutually exclusive', () => {
    expect(isItemActive(item('Fondos'), '/app/accounts/1/funds/availability')).toBeTrue();
    expect(isItemActive(item('Fondos'), '/app/accounts/1/funds/7')).toBeTrue();
    expect(isItemActive(item('Fondos'), '/app/accounts/1/funds/goals')).toBeFalse();
    expect(isItemActive(item('Metas de ahorro'), '/app/accounts/1/funds/goals')).toBeTrue();
  });

  it('finds the group of the active route', () => {
    expect(activeGroupId('/app/accounts/1/forecasts')).toBe('analisis-avisos');
    expect(activeGroupId('/app/accounts/1/funds/goals')).toBe('dinero-patrimonio');
    expect(activeGroupId('/app/profile')).toBeNull();
  });
});
