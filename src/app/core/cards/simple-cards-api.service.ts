import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '../http/api-client';
import { SimpleCard, SimpleCardConfiguration, SimpleCardsOverview } from './simple-cards.models';

@Injectable({ providedIn: 'root' })
export class SimpleCardsApiService {
  private readonly api = inject(ApiClient);

  overview(accountId: number): Observable<SimpleCardsOverview> {
    return this.api.get<SimpleCardsOverview>(`/accounts/${accountId}/cards/simple`);
  }

  configure(accountId: number, paymentMethodId: number, request: SimpleCardConfiguration): Observable<SimpleCardConfiguration> {
    return this.api.put<SimpleCardConfiguration, SimpleCardConfiguration>(`/accounts/${accountId}/cards/${paymentMethodId}/configuration`, request);
  }
}
