import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, tap, throwError } from 'rxjs';

import { ProjectsApiService } from './projects-api.service';
import { CreateProjectRequest, ProjectDetail, ProjectView } from '../../shared/models';

@Injectable({ providedIn: 'root' })
export class ProjectsStore {
  private readonly api = inject(ProjectsApiService);
  readonly projects = signal<ProjectView[]>([]);
  readonly selected = signal<ProjectDetail | null>(null);
  readonly loading = signal(false);
  readonly error = signal<unknown>(null);

  load(accountId: number): Observable<ProjectView[]> {
    this.loading.set(true); this.error.set(null);
    return this.api.list(accountId).pipe(
      tap((items) => this.projects.set(items)),
      catchError((error: unknown) => { this.error.set(error); return throwError(() => error); }),
      finalize(() => this.loading.set(false))
    );
  }
  open(accountId: number, projectId: number): Observable<ProjectDetail> {
    this.loading.set(true); this.error.set(null);
    return this.api.get(accountId, projectId).pipe(tap((detail) => this.selected.set(detail)), finalize(() => this.loading.set(false)));
  }
  create(accountId: number, body: CreateProjectRequest): Observable<ProjectView> { return this.api.create(accountId, body).pipe(tap((project) => this.projects.update((items) => [...items, project]))); }
}
