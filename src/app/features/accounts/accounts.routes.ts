import { Routes } from '@angular/router';

import { accountRouteGuard } from '../../core/guards/account-route.guard';
import { AccountsPageComponent } from './accounts-page.component';
import { AccountMembersPageComponent } from './members/account-members-page.component';

export const ACCOUNTS_ROUTES: Routes = [
  {
    path: '',
    component: AccountsPageComponent
  },
  {
    path: ':accountId/quick-actions',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../quick-actions/quick-actions.routes').then((m) => m.QUICK_ACTIONS_ROUTES)
  },
  {
    path: ':accountId/dashboard',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES)
  },
  {
    path: ':accountId/expenses',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../expenses/expenses.routes').then((m) => m.EXPENSES_ROUTES)
  },
  {
    path: ':accountId/debts',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../debts/debts.routes').then((m) => m.DEBTS_ROUTES)
  },
  {
    path: ':accountId/receivables',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../receivables/receivables.routes').then((m) => m.RECEIVABLES_ROUTES)
  },
  {
    path: ':accountId/liquidity',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../liquidity/liquidity.routes').then((m) => m.LIQUIDITY_ROUTES)
  },
  {
    path: ':accountId/funds',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../funds/funds.routes').then((m) => m.FUNDS_ROUTES)
  },
  {
    path: ':accountId/assets',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../assets/assets.routes').then((m) => m.ASSETS_ROUTES)
  },
  {
    path: ':accountId/projects',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../projects/projects.routes').then((m) => m.PROJECTS_ROUTES)
  },
  {
    path: ':accountId/net-worth',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../net-worth/net-worth.routes').then((m) => m.NET_WORTH_ROUTES)
  },
  {
    path: ':accountId/cards',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../cards/cards.routes').then((m) => m.CARDS_ROUTES)
  },
  {
    path: ':accountId/financial-flows',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../financial-flows/financial-flows.routes').then((m) => m.FINANCIAL_FLOWS_ROUTES)
  },
  {
    path: ':accountId/forecasts',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../forecasts/forecasts.routes').then((m) => m.FORECASTS_ROUTES)
  },
  {
    path: ':accountId/alerts',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../alerts/alerts.routes').then((m) => m.ALERTS_ROUTES)
  },
  {
    path: ':accountId/budgets',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../budgets/budgets.routes').then((m) => m.BUDGETS_ROUTES)
  },
  {
    path: ':accountId/income',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../income/income.routes').then((m) => m.INCOME_ROUTES)
  },
  {
    path: ':accountId/analytics',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../analytics/analytics.routes').then((m) => m.ANALYTICS_ROUTES)
  },
  {
    path: ':accountId/imports',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../imports/imports.routes').then((m) => m.IMPORTS_ROUTES)
  },
  {
    path: ':accountId/exports',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../exports/exports.routes').then((m) => m.EXPORTS_ROUTES)
  },
  {
    path: ':accountId/audit',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../audit/audit.routes').then((m) => m.AUDIT_ROUTES)
  },
  {
    path: ':accountId/catalogs',
    canActivate: [accountRouteGuard],
    loadChildren: () => import('../catalogs/catalogs.routes').then((m) => m.CATALOGS_ROUTES)
  },
  {
    path: ':accountId/settings',
    canActivate: [accountRouteGuard],
    component: AccountMembersPageComponent
  },
  {
    path: ':accountId/settings/members',
    canActivate: [accountRouteGuard],
    component: AccountMembersPageComponent
  }
];
