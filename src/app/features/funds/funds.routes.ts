import { Routes } from '@angular/router';

import { FundAvailabilityComponent } from './fund-availability.component';
import { FundDetailComponent } from './fund-detail.component';
import { FundsPageComponent } from './funds-page.component';

export const FUNDS_ROUTES: Routes = [
  { path: '', component: FundsPageComponent },
  { path: 'availability', component: FundAvailabilityComponent },
  { path: ':fundId', component: FundDetailComponent }
];
