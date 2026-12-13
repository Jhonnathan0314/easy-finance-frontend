import { Routes } from '@angular/router';
import { ProjectsDetailComponent } from './projects-detail.component';
import { ProjectsPageComponent } from './projects-page.component';

export const PROJECTS_ROUTES: Routes = [
  { path: '', component: ProjectsPageComponent },
  { path: ':projectId', component: ProjectsDetailComponent }
];
