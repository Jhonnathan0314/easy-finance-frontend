import { Routes } from '@angular/router';

import { DataQualityComponent } from './data-quality.component';
import { FinancialAccountDetailComponent } from './financial-account-detail.component';
import { FinancialAccountsComponent } from './financial-accounts.component';
import { LiquidityPageComponent } from './liquidity-page.component';
import { TransfersComponent } from './transfers.component';

export const LIQUIDITY_ROUTES: Routes = [
  { path: '', component: LiquidityPageComponent },
  {
    path: 'accounts',
    children: [
      { path: '', component: FinancialAccountsComponent },
      { path: ':financialAccountId', component: FinancialAccountDetailComponent }
    ]
  },
  { path: 'transfers', component: TransfersComponent },
  { path: 'data-quality', component: DataQualityComponent }
];
