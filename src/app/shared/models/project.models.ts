export type ProjectState = 'DRAFT' | 'ACTIVE' | 'ON_HOLD' | 'CLOSED' | 'ARCHIVED';
export type ProjectScope = 'FAMILY' | 'INDIVIDUAL';

export interface ProjectView {
  id: number;
  name: string;
  description?: string | null;
  state: ProjectState;
  scope: ProjectScope;
  ownerParticipantId?: number | null;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
  version: number;
}

export interface ProjectSummary {
  original: number;
  current: number;
  executed: number;
  paid: number;
  pendingPayment: number;
  committed: number;
  balanceToCommit: number;
  overspent: number;
  variancePercent: number;
}

export interface ProjectDetail {
  project: ProjectView;
  summary: ProjectSummary;
}

export interface CreateProjectRequest {
  name: string;
  description?: string | null;
  state?: ProjectState;
  scope?: ProjectScope;
  ownerParticipantId?: number | null;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
  idempotencyKey: string;
}

export interface ProjectBudgetLineRequest {
  name: string;
  plannedAmount: number;
  lineType?: 'DIRECT' | 'CONTINGENCY';
  stageId?: number | null;
  categoryId?: number | null;
  reason?: string | null;
  idempotencyKey: string;
}

export interface ProjectExpenseAllocationRequest {
  expenseId: number;
  amount: number;
  stageId?: number | null;
  budgetLineId?: number | null;
  reason?: string | null;
  idempotencyKey: string;
}
