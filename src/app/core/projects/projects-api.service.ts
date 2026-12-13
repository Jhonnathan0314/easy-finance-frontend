import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '../http/api-client';
import { CreateProjectRequest, ProjectAssociationCancelRequest, ProjectAssociationReplaceRequest, ProjectAssetLinkRequest, ProjectBudgetLineRequest, ProjectBudgetRevisionRequest, ProjectCommitmentRealizationRequest, ProjectCommitmentReversalRequest, ProjectCommitmentRequest, ProjectDetail, ProjectExpenseAllocationRequest, ProjectFinancingAdjustmentRequest, ProjectFinancingRequest, ProjectRow, ProjectStageRequest, ProjectView } from '../../shared/models';

@Injectable({ providedIn: 'root' })
export class ProjectsApiService {
  private readonly api = inject(ApiClient);
  private base(accountId: number): string { return `/accounts/${accountId}/projects`; }

  list(accountId: number, state?: string | null): Observable<ProjectView[]> { return this.api.get<ProjectView[]>(this.base(accountId), { state }); }
  get(accountId: number, projectId: number): Observable<ProjectDetail> { return this.api.get<ProjectDetail>(`${this.base(accountId)}/${projectId}`); }
  stages(accountId: number, projectId: number): Observable<ProjectRow[]> { return this.api.get<ProjectRow[]>(`${this.base(accountId)}/${projectId}/stages`); }
  budgetLines(accountId: number, projectId: number): Observable<ProjectRow[]> { return this.api.get<ProjectRow[]>(`${this.base(accountId)}/${projectId}/budget-lines`); }
  revisions(accountId: number, projectId: number, lineId: number): Observable<ProjectRow[]> { return this.api.get<ProjectRow[]>(`${this.base(accountId)}/${projectId}/budget-lines/${lineId}/revisions`); }
  allocations(accountId: number, projectId: number): Observable<ProjectRow[]> { return this.api.get<ProjectRow[]>(`${this.base(accountId)}/${projectId}/expense-allocations`); }
  commitments(accountId: number, projectId: number): Observable<ProjectRow[]> { return this.api.get<ProjectRow[]>(`${this.base(accountId)}/${projectId}/commitments`); }
  financing(accountId: number, projectId: number): Observable<ProjectRow[]> { return this.api.get<ProjectRow[]>(`${this.base(accountId)}/${projectId}/financing-plans`); }
  assets(accountId: number, projectId: number): Observable<ProjectRow[]> { return this.api.get<ProjectRow[]>(`${this.base(accountId)}/${projectId}/asset-links`); }
  deviations(accountId: number, projectId: number): Observable<ProjectRow[]> { return this.api.get<ProjectRow[]>(`${this.base(accountId)}/${projectId}/deviations`); }
  create(accountId: number, body: CreateProjectRequest): Observable<ProjectView> { return this.api.post<ProjectView, CreateProjectRequest>(this.base(accountId), body); }
  addBudgetLine(accountId: number, projectId: number, body: ProjectBudgetLineRequest): Observable<void> { return this.api.post<void, ProjectBudgetLineRequest>(`${this.base(accountId)}/${projectId}/budget-lines`, body); }
  addStage(accountId: number, projectId: number, body: ProjectStageRequest): Observable<void> { return this.api.post<void, ProjectStageRequest>(`${this.base(accountId)}/${projectId}/stages`, body); }
  allocateExpense(accountId: number, projectId: number, body: ProjectExpenseAllocationRequest): Observable<void> { return this.api.post<void, ProjectExpenseAllocationRequest>(`${this.base(accountId)}/${projectId}/expense-allocations`, body); }
  cancelAllocation(accountId: number, projectId: number, allocationId: number, body: ProjectAssociationCancelRequest): Observable<void> { return this.api.post<void, ProjectAssociationCancelRequest>(`${this.base(accountId)}/${projectId}/expense-allocations/${allocationId}/cancel`, body); }
  replaceAllocation(accountId: number, projectId: number, allocationId: number, body: ProjectAssociationReplaceRequest): Observable<void> { return this.api.post<void, ProjectAssociationReplaceRequest>(`${this.base(accountId)}/${projectId}/expense-allocations/${allocationId}/replace`, body); }
  reviseBudgetLine(accountId: number, projectId: number, lineId: number, body: ProjectBudgetRevisionRequest): Observable<void> { return this.api.post<void, ProjectBudgetRevisionRequest>(`${this.base(accountId)}/${projectId}/budget-lines/${lineId}/revisions`, body); }
  addCommitment(accountId: number, projectId: number, body: ProjectCommitmentRequest): Observable<void> { return this.api.post<void, ProjectCommitmentRequest>(`${this.base(accountId)}/${projectId}/commitments`, body); }
  addFinancing(accountId: number, projectId: number, body: ProjectFinancingRequest): Observable<void> { return this.api.post<void, ProjectFinancingRequest>(`${this.base(accountId)}/${projectId}/financing-plans`, body); }
  linkAsset(accountId: number, projectId: number, body: ProjectAssetLinkRequest): Observable<void> { return this.api.post<void, ProjectAssetLinkRequest>(`${this.base(accountId)}/${projectId}/asset-links`, body); }
  realizeCommitment(accountId: number, projectId: number, commitmentId: number, body: ProjectCommitmentRealizationRequest): Observable<void> { return this.api.post<void, ProjectCommitmentRealizationRequest>(`${this.base(accountId)}/${projectId}/commitments/${commitmentId}/realize`, body); }
  reverseCommitmentRealization(accountId: number, projectId: number, allocationId: number, body: ProjectCommitmentReversalRequest): Observable<void> { return this.api.post<void, ProjectCommitmentReversalRequest>(`${this.base(accountId)}/${projectId}/commitment-allocations/${allocationId}/reverse`, body); }
  adjustFinancing(accountId: number, projectId: number, planId: number, body: ProjectFinancingAdjustmentRequest): Observable<void> { return this.api.post<void, ProjectFinancingAdjustmentRequest>(`${this.base(accountId)}/${projectId}/financing-plans/${planId}/adjust`, body); }
  close(accountId: number, projectId: number, reason: string, confirm: boolean): Observable<ProjectView> { return this.api.post<ProjectView, { reason: string; confirm: boolean }>(`${this.base(accountId)}/${projectId}/close`, { reason, confirm }); }
  reopen(accountId: number, projectId: number, reason: string): Observable<ProjectView> { return this.api.post<ProjectView, { reason: string }>(`${this.base(accountId)}/${projectId}/reopen`, { reason }); }
}
