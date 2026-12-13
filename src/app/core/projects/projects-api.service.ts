import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '../http/api-client';
import { CreateProjectRequest, ProjectBudgetLineRequest, ProjectBudgetRevisionRequest, ProjectCommitmentRealizationRequest, ProjectCommitmentRequest, ProjectDetail, ProjectExpenseAllocationRequest, ProjectView } from '../../shared/models';

@Injectable({ providedIn: 'root' })
export class ProjectsApiService {
  private readonly api = inject(ApiClient);
  private base(accountId: number): string { return `/accounts/${accountId}/projects`; }

  list(accountId: number, state?: string | null): Observable<ProjectView[]> { return this.api.get<ProjectView[]>(this.base(accountId), { state }); }
  get(accountId: number, projectId: number): Observable<ProjectDetail> { return this.api.get<ProjectDetail>(`${this.base(accountId)}/${projectId}`); }
  create(accountId: number, body: CreateProjectRequest): Observable<ProjectView> { return this.api.post<ProjectView, CreateProjectRequest>(this.base(accountId), body); }
  addBudgetLine(accountId: number, projectId: number, body: ProjectBudgetLineRequest): Observable<void> { return this.api.post<void, ProjectBudgetLineRequest>(`${this.base(accountId)}/${projectId}/budget-lines`, body); }
  allocateExpense(accountId: number, projectId: number, body: ProjectExpenseAllocationRequest): Observable<void> { return this.api.post<void, ProjectExpenseAllocationRequest>(`${this.base(accountId)}/${projectId}/expense-allocations`, body); }
  reviseBudgetLine(accountId: number, projectId: number, lineId: number, body: ProjectBudgetRevisionRequest): Observable<void> { return this.api.post<void, ProjectBudgetRevisionRequest>(`${this.base(accountId)}/${projectId}/budget-lines/${lineId}/revisions`, body); }
  addCommitment(accountId: number, projectId: number, body: ProjectCommitmentRequest): Observable<void> { return this.api.post<void, ProjectCommitmentRequest>(`${this.base(accountId)}/${projectId}/commitments`, body); }
  realizeCommitment(accountId: number, projectId: number, commitmentId: number, body: ProjectCommitmentRealizationRequest): Observable<void> { return this.api.post<void, ProjectCommitmentRealizationRequest>(`${this.base(accountId)}/${projectId}/commitments/${commitmentId}/realize`, body); }
  close(accountId: number, projectId: number, reason: string, confirm: boolean): Observable<ProjectView> { return this.api.post<ProjectView, { reason: string; confirm: boolean }>(`${this.base(accountId)}/${projectId}/close`, { reason, confirm }); }
}
