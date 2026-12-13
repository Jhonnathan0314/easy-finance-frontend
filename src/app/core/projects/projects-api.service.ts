import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '../http/api-client';
import { CreateProjectRequest, ProjectBudgetLineRequest, ProjectDetail, ProjectExpenseAllocationRequest, ProjectView } from '../../shared/models';

@Injectable({ providedIn: 'root' })
export class ProjectsApiService {
  private readonly api = inject(ApiClient);
  private base(accountId: number): string { return `/accounts/${accountId}/projects`; }

  list(accountId: number, state?: string | null): Observable<ProjectView[]> { return this.api.get<ProjectView[]>(this.base(accountId), { state }); }
  get(accountId: number, projectId: number): Observable<ProjectDetail> { return this.api.get<ProjectDetail>(`${this.base(accountId)}/${projectId}`); }
  create(accountId: number, body: CreateProjectRequest): Observable<ProjectView> { return this.api.post<ProjectView, CreateProjectRequest>(this.base(accountId), body); }
  addBudgetLine(accountId: number, projectId: number, body: ProjectBudgetLineRequest): Observable<void> { return this.api.post<void, ProjectBudgetLineRequest>(`${this.base(accountId)}/${projectId}/budget-lines`, body); }
  allocateExpense(accountId: number, projectId: number, body: ProjectExpenseAllocationRequest): Observable<void> { return this.api.post<void, ProjectExpenseAllocationRequest>(`${this.base(accountId)}/${projectId}/expense-allocations`, body); }
  close(accountId: number, projectId: number, reason: string, confirm: boolean): Observable<ProjectView> { return this.api.post<ProjectView, { reason: string; confirm: boolean }>(`${this.base(accountId)}/${projectId}/close`, { reason, confirm }); }
}
