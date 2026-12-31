import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '../http/api-client';
import { PendingMovementsView, ResolvePendingRequest, ResolvePendingResult } from './automation.models';

/** Automatización de movimientos: pendientes por confirmar (solo administradores de la cuenta). */
@Injectable({ providedIn: 'root' })
export class AutomationApiService {
  private readonly api = inject(ApiClient);

  private base(accountId: number): string {
    return `/accounts/${accountId}/automation`;
  }

  getPending(accountId: number): Observable<PendingMovementsView> {
    return this.api.get<PendingMovementsView>(`${this.base(accountId)}/pending`);
  }

  /** Nunca se reintenta automáticamente: un reintento podría registrar el movimiento dos veces. */
  resolve(accountId: number, messageId: string, request: ResolvePendingRequest): Observable<ResolvePendingResult> {
    return this.api.post<ResolvePendingResult, ResolvePendingRequest>(`${this.base(accountId)}/pending/${encodeURIComponent(messageId)}/resolve`, request);
  }
}
