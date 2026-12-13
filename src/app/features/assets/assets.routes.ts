import { Routes } from '@angular/router';

import { AssetDetailComponent } from './asset-detail.component';
import { AssetsPageComponent } from './assets-page.component';

export const ASSETS_ROUTES: Routes = [
  { path: '', component: AssetsPageComponent },
  { path: ':assetId', component: AssetDetailComponent }
];
