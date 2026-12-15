import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '../http/api-client';
import { ForecastRequestPeriodType, ForecastScenario, ForecastView } from './forecasts.models';

@Injectable({ providedIn: 'root' })
export class ForecastsApiService {
  private readonly api = inject(ApiClient);
  get(accountId: number, options: { scenario: ForecastScenario; horizon: number; periodType: ForecastRequestPeriodType; incomeFactor?: number | null; expenseFactor?: number | null; expectedIncome?: number | null; expectedExpense?: number | null }): Observable<ForecastView> {
    return this.api.get<ForecastView>(`/accounts/${accountId}/forecasts`, options);
  }
}
