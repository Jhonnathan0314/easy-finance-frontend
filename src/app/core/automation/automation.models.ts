export type AutomationStatus = 'ACTIVE' | 'DISABLED' | 'UNAVAILABLE';
export type PendingMovementKind = 'EXPENSE' | 'INCOME';
export type PendingResolutionAction = 'REGISTER' | 'DISMISS';
export type PendingResolutionOutcome = 'REGISTERED' | 'DISMISSED' | 'STILL_PENDING' | 'NOT_REGISTERED' | 'DUPLICATE' | 'UNCERTAIN' | 'FAILED';

export interface PendingMovementView {
  messageId: string;
  kind: PendingMovementKind | null;
  date: string | null;
  amount: number | null;
  description: string;
  suggestedCategory: string | null;
  allowedCategories: string[];
  participantId: number | null;
  paymentMethodId: number | null;
  financialAccountId: number | null;
  reason: string;
  canRegister: boolean;
}

export interface PendingMovementsView {
  status: AutomationStatus;
  writeAuthorized: boolean;
  halted: boolean;
  pendingCount: number;
  items: PendingMovementView[];
}

export interface ResolvePendingRequest {
  action: PendingResolutionAction;
  description: string;
  category: string;
  remember: boolean;
}

export interface ResolvePendingResult {
  outcome: PendingResolutionOutcome;
  reason: string | null;
}
