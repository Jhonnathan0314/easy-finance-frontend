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
  capitalPaid: number;
  capitalPending: number;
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

export interface ProjectStageRequest {
  name: string;
  sequenceNumber: number;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
  idempotencyKey: string;
}

export interface ProjectAssociationCancelRequest { reason: string; }
export interface ProjectAssociationReplaceRequest {
  expenseId: number;
  amount: number;
  stageId?: number | null;
  budgetLineId?: number | null;
  reason: string;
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

export interface ProjectCommitmentRequest {
  description: string;
  expectedAmount: number;
  expectedDate?: string | null;
  stageId?: number | null;
  budgetLineId?: number | null;
  idempotencyKey: string;
}

export interface ProjectCommitmentRealizationRequest {
  expenseId: number;
  amount: number;
  idempotencyKey: string;
}
export interface ProjectCommitmentReversalRequest { reason: string; idempotencyKey: string; }
export interface ProjectFinancingAdjustmentRequest { plannedAmount: number; reason: string; idempotencyKey: string; }

export interface ProjectFinancingRequest { sourceKind: 'OWN_FUNDS' | 'FUND' | 'DEBT'; fundId?: number | null; debtId?: number | null; plannedAmount: number; idempotencyKey: string; }
export interface ProjectAssetLinkRequest { stageId?: number | null; assetId: number; role: 'TARGET' | 'RELATED' | 'IMPROVEMENT'; reason?: string | null; idempotencyKey: string; }

export interface ProjectBudgetRevisionRequest {
  plannedAmount: number;
  reason: string;
  idempotencyKey: string;
}

export type ProjectRow = Record<string, unknown>;

export interface ProjectWorkspace {
  stages: ProjectRow[];
  budgetLines: ProjectRow[];
  allocations: ProjectRow[];
  commitments: ProjectRow[];
  financing: ProjectRow[];
  assets: ProjectRow[];
  deviations: ProjectRow[];
}
