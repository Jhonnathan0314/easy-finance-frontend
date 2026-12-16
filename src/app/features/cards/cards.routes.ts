import { Routes } from '@angular/router';

import { SimpleCardDetailComponent } from './simple-card-detail.component';
import { SimpleCardsPageComponent } from './simple-cards-page.component';

export const CARDS_ROUTES: Routes = [
  { path: '', component: SimpleCardsPageComponent },
  { path: 'overview', component: SimpleCardsPageComponent },
  { path: ':paymentMethodId', component: SimpleCardDetailComponent }
];
