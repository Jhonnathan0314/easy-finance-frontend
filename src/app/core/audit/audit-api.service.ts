import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '../http/api-client';
import { AuditEventFilters, AuditEventPage } from './audit.models';

@Injectable({ providedIn: 'root' })
export class AuditApiService {
  private readonly api = inject(ApiClient);
  list(accountId: number, filters: AuditEventFilters = {}): Observable<AuditEventPage> {
    return this.api.get<AuditEventPage>(`/accounts/${accountId}/audit-events`, {
      from: filters.from, to: filters.to, eventType: filters.eventType, aggregateType: filters.aggregateType,
      aggregateId: filters.aggregateId, actorUserId: filters.actorUserId, correlationId: filters.correlationId,
      page: filters.page, size: filters.size
    });
  }
}
