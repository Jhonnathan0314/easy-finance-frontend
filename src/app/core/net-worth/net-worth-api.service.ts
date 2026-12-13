import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { NetWorthChangesView, NetWorthView } from '../../shared/models';
import { ApiClient } from '../http/api-client';

/** EF-12: lecturas de patrimonio (solo lectura). */
@Injectable({ providedIn: 'root' })
export class NetWorthApiService {
  private readonly api = inject(ApiClient);

  get(accountId: number, asOf?: string | null): Observable<NetWorthView> {
    return this.api.get<NetWorthView>(`/accounts/${accountId}/analytics/net-worth`, { asOf });
  }

  changes(accountId: number, from: string, to: string): Observable<NetWorthChangesView> {
    return this.api.get<NetWorthChangesView>(`/accounts/${accountId}/analytics/net-worth/changes`, { from, to });
  }
}
