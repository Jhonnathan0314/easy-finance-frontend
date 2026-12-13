import { Routes } from '@angular/router';

import { CardDetailComponent } from './card-detail.component';
import { CardsPageComponent } from './cards-page.component';

export const CARDS_ROUTES: Routes = [
  { path: '', component: CardsPageComponent },
  { path: 'overview', component: CardsPageComponent },
  { path: ':financialAccountId', component: CardDetailComponent }
];
