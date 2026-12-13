export interface AuditEventView {
  id: number;
  eventType: string;
  aggregateType: string;
  aggregateId?: number | null;
  accountId?: number | null;
  actorUserId?: number | null;
  actorParticipantId?: number | null;
  occurredAt: string;
  correlationId?: string | null;
  metadata?: Record<string, unknown> | null;
  previousState?: Record<string, unknown> | null;
  newState?: Record<string, unknown> | null;
}

export interface AuditEventFilters {
  from?: string; to?: string; eventType?: string; aggregateType?: string;
  aggregateId?: number; actorUserId?: number; correlationId?: string; page?: number; size?: number;
}

export interface AuditEventPage { content: AuditEventView[]; page: number; size: number; totalElements: number; totalPages: number; }
