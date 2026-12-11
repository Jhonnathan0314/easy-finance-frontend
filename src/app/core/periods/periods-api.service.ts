import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import {
  BudgetAdaptationProposalItem,
  BudgetAdaptationProposalParams,
  PeriodConfigResponseDto,
  PeriodType,
  PeriodsListParams,
  PutPeriodConfigRequest,
  ResolvedPeriodDto
} from '../../shared/models';
import { ApiClient } from '../http/api-client';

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

  getPeriodConfig(accountId: number): Observable<PeriodConfigResponseDto> {
    return this.api.get<PeriodConfigResponseDto>(`/accounts/${accountId}/period-config`);
  }

  putPeriodConfig(accountId: number, request: PutPeriodConfigRequest): Observable<PeriodConfigResponseDto> {
    return this.api.put<PeriodConfigResponseDto, PutPeriodConfigRequest>(`/accounts/${accountId}/period-config`, request);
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

  /** Solo lectura: nunca escribe presupuestos. */
  getCycleAdaptationProposal(
    accountId: number,
    params: BudgetAdaptationProposalParams
  ): Observable<BudgetAdaptationProposalItem[]> {
    return this.api
      .get<unknown>(`/accounts/${accountId}/budgets/cycle-adaptation-proposal`, {
        cycleStartDay: params.cycleStartDay,
        effectiveYear: params.effectiveYear,
        effectiveMonth: params.effectiveMonth
      })
      .pipe(map(normalizeProposal));
  }
}

function normalizeProposal(body: unknown): BudgetAdaptationProposalItem[] {
  const list = Array.isArray(body)
    ? body
    : Array.isArray((body as { items?: unknown[] } | null)?.items)
      ? (body as { items: unknown[] }).items
      : Array.isArray((body as { budgets?: unknown[] } | null)?.budgets)
        ? (body as { budgets: unknown[] }).budgets
        : [];

  return list.map((raw) => {
    const item = (raw ?? {}) as Record<string, unknown>;
    const current = (item['currentPeriod'] ?? item['current'] ?? {}) as Record<string, unknown>;
    const proposed = (item['proposedPeriod'] ?? item['proposed'] ?? {}) as Record<string, unknown>;

    return {
      budgetId: numberOrNull(item['budgetId'] ?? item['id']),
      year: Number(item['year'] ?? item['periodYear']),
      month: Number(item['month'] ?? item['periodMonth']),
      currentStart: stringOrNull(item['currentStart'] ?? item['currentPeriodStart'] ?? current['start']),
      currentEnd: stringOrNull(item['currentEnd'] ?? item['currentPeriodEnd'] ?? current['end']),
      proposedStart: stringOrNull(item['proposedStart'] ?? item['proposedPeriodStart'] ?? proposed['start']),
      proposedEnd: stringOrNull(item['proposedEnd'] ?? item['proposedPeriodEnd'] ?? proposed['end']),
      hasExecution: Boolean(item['hasExecution']),
      hasManualSubBudgets: Boolean(item['hasManualSubBudgets']),
      plannedTotal: numberOrNull(item['plannedTotal']),
      suggestedAction: stringOrNull(item['suggestedAction']),
      conflicts: Array.isArray(item['conflicts'])
        ? (item['conflicts'] as unknown[]).map((conflict) =>
            typeof conflict === 'string' ? conflict : JSON.stringify(conflict)
          )
        : []
    };
  });
}

function numberOrNull(value: unknown): number | null {
  const numeric = value === null || value === undefined || value === '' ? NaN : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}
