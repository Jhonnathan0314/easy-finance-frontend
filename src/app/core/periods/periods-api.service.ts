import { HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import {
  ApplyUniformCycleRequest,
  PeriodConfigResponseDto,
  PeriodType,
  PeriodsListParams,
  ResolvedPeriodDto,
  UniformPreviewDto
} from '../../shared/models';
import { isDefinitiveRejection } from './period-errors';
import { ApiClient } from '../http/api-client';
import { IdempotencyKeyService } from '../http/idempotency-key.service';

export interface ResolvePeriodParams {
  year?: number;
  month?: number;
  date?: string;
  periodType?: PeriodType;
  cycleStartDay?: number;
}

@Injectable({ providedIn: 'root' })
export class PeriodsApiService {
  private readonly api = inject(ApiClient);
  private readonly keys = inject(IdempotencyKeyService);

  getPeriodConfig(accountId: number): Observable<PeriodConfigResponseDto> {
    return this.api.get<PeriodConfigResponseDto>(`/accounts/${accountId}/period-config`);
  }

  /** CICLOS-01 F2: efectos de cambiar el día de inicio uniforme. Solo lectura (ADMIN). */
  previewUniformCycle(accountId: number, day: number): Observable<UniformPreviewDto> {
    return this.api.get<UniformPreviewDto>(`/accounts/${accountId}/period-config/preview`, { day });
  }

  /**
   * Aplica el ciclo uniforme. La `Idempotency-Key` es obligatoria y se conserva entre reintentos de la MISMA intención
   * (cuenta, día y hash): un reintento tras un corte de red no duplica ni choca; una vista previa nueva es otra intención.
   */
  applyUniformCycle(accountId: number, request: ApplyUniformCycleRequest): Observable<PeriodConfigResponseDto> {
    const identity = `period-config:apply:${accountId}`;
    const headers = new HttpHeaders({ 'Idempotency-Key': this.keys.key(identity, request) });
    return this.api
      .put<PeriodConfigResponseDto, ApplyUniformCycleRequest>(`/accounts/${accountId}/period-config`, request, { headers })
      .pipe(
        tap({
          next: () => this.keys.complete(identity, request),
          // Rechazo definitivo: la intención terminó. Con resultado incierto la clave se conserva para reintentar sin duplicar.
          error: (error: unknown) => isDefinitiveRejection(error) && this.keys.complete(identity, request)
        })
      );
  }

  resolvePeriod(accountId: number, params: ResolvePeriodParams): Observable<ResolvedPeriodDto> {
    return this.api.get<ResolvedPeriodDto>(`/accounts/${accountId}/periods/resolve`, {
      year: params.year,
      month: params.month,
      date: params.date,
      periodType: params.periodType,
      cycleStartDay: params.periodType === 'RETROSPECTIVE_CYCLE' ? params.cycleStartDay : undefined
    });
  }

  listPeriods(accountId: number, params: PeriodsListParams = {}): Observable<ResolvedPeriodDto[]> {
    return this.api
      .get<ResolvedPeriodDto[] | { items?: ResolvedPeriodDto[]; periods?: ResolvedPeriodDto[] }>(
        `/accounts/${accountId}/periods`,
        {
          count: params.count,
          periodType: params.periodType,
          cycleStartDay: params.cycleStartDay,
          endYear: params.endYear,
          endMonth: params.endMonth
        }
      )
      .pipe(map((body) => (Array.isArray(body) ? body : (body?.items ?? body?.periods ?? []))));
  }
}
