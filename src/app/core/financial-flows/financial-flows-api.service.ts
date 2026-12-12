import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '../http/api-client';
import { EventsQuery, FinancialEventsPage, FinancialFlowsView, FinancialPositionView, FlowsQuery } from './financial-flows.models';

/** EF-09: lecturas de consumo económico, flujo de caja y variación patrimonial financiera. */
@Injectable({ providedIn: 'root' })
export class FinancialFlowsApiService {
  private readonly api = inject(ApiClient);

  private base(accountId: number): string {
    return `/accounts/${accountId}/analytics`;
  }

  getFlows(accountId: number, query: FlowsQuery): Observable<FinancialFlowsView> {
    const calendar = !query.periodType || query.periodType === 'CALENDAR_MONTH';

    return this.api.get<FinancialFlowsView>(`${this.base(accountId)}/financial-flows`, {
      from: query.from,
      to: query.to,
      groupBy: query.groupBy,
      // Calendario es el valor por defecto del backend: no se envía (peticiones idénticas a las de períodos legados).
      periodType: calendar ? undefined : query.periodType,
      cycleStartDay: query.periodType === 'RETROSPECTIVE_CYCLE' ? query.cycleStartDay : undefined,
      participantId: query.participantId
    });
  }

  getPosition(accountId: number, asOf?: string | null): Observable<FinancialPositionView> {
    return this.api.get<FinancialPositionView>(`${this.base(accountId)}/financial-position`, { asOf });
  }

  getEvents(accountId: number, query: EventsQuery): Observable<FinancialEventsPage> {
    return this.api.get<FinancialEventsPage>(`${this.base(accountId)}/financial-events`, {
      from: query.from,
      to: query.to,
      economicClass: query.economicClass,
      page: query.page ?? 0,
      size: query.size ?? 50
    });
  }
}
