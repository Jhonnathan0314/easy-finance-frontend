import { Routes } from '@angular/router';

import { CounterpartiesComponent } from './counterparties.component';
import { ReceivableCreateComponent } from './receivable-create.component';
import { ReceivableDetailComponent } from './receivable-detail.component';
import { ReceivablesPageComponent } from './receivables-page.component';

export const RECEIVABLES_ROUTES: Routes = [
  { path: '', component: ReceivablesPageComponent },
  { path: 'counterparties', component: CounterpartiesComponent },
  { path: 'new', component: ReceivableCreateComponent },
  { path: ':receivableId', component: ReceivableDetailComponent }
];
