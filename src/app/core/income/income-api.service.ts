import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

import {
  BulkAssignIncomePeriodResult,
  CreateIncomeRequest,
  FinancialPeriodInput,
  DuplicateIncomeRequest,
  IncomeListFilters,
  IncomeResponseDto,
  PageResponseDto,
  UpdateIncomeRequest
} from '../../shared/models';
import { ApiClient } from '../http/api-client';
import { IdempotencyKeyService } from '../http/idempotency-key.service';
import { HttpHeaders } from '@angular/common/http';
import { periodQueryParams } from '../periods/period-query';

@Injectable({ providedIn: 'root' })
export class IncomeApiService {
  private readonly api = inject(ApiClient);
  private readonly keys = inject(IdempotencyKeyService);

  listIncomes(accountId: number, filters: IncomeListFilters = {}): Observable<PageResponseDto<IncomeResponseDto>> {
    return this.api.get<PageResponseDto<IncomeResponseDto>>(`/accounts/${accountId}/incomes`, normalizeFilters(filters));
  }

  createIncome(accountId: number, request: CreateIncomeRequest): Observable<IncomeResponseDto> {
    return this.withKey('income:create', accountId, request, (headers) => this.api.post(`/accounts/${accountId}/incomes`, request, { headers }));
  }

  getIncome(accountId: number, incomeId: number): Observable<IncomeResponseDto> {
    return this.api.get<IncomeResponseDto>(`/accounts/${accountId}/incomes/${incomeId}`);
  }

  updateIncome(accountId: number, incomeId: number, request: UpdateIncomeRequest): Observable<IncomeResponseDto> {
    return this.withKey(`income:update:${accountId}:${incomeId}`, accountId, request, (headers) => this.api.put(`/accounts/${accountId}/incomes/${incomeId}`, request, { headers }));
  }

  duplicateIncome(accountId: number, incomeId: number, request: DuplicateIncomeRequest): Observable<IncomeResponseDto> {
    return this.withKey(`income:duplicate:${accountId}:${incomeId}`, accountId, request, (headers) => this.api.post(`/accounts/${accountId}/incomes/${incomeId}/duplicate`, request, { headers }));
  }

  cancelIncome(accountId: number, incomeId: number): Observable<void> {
    return this.withKey(`income:cancel:${accountId}:${incomeId}`, accountId, {}, (headers) => this.api.patch(`/accounts/${accountId}/incomes/${incomeId}/cancel`, {}, { headers }));
  }

  /** CICLOS-01 F1: asigna (o limpia con AUTO) el período financiero de un ingreso. */
  updateIncomePeriod(accountId: number, incomeId: number, financialPeriod: FinancialPeriodInput): Observable<IncomeResponseDto> {
    const body = { financialPeriod };
    return this.withKey(`income:period:${accountId}:${incomeId}`, accountId, body, (headers) => this.api.patch(`/accounts/${accountId}/incomes/${incomeId}/period`, body, { headers }));
  }

  /** CICLOS-01 F1: asignación masiva, todo o nada (1..200 ingresos). */
  assignPeriods(accountId: number, incomeIds: number[], financialPeriod: FinancialPeriodInput): Observable<BulkAssignIncomePeriodResult> {
    const body = { incomeIds, financialPeriod };
    return this.withKey('income:period-assignments', accountId, body, (headers) => this.api.post(`/accounts/${accountId}/incomes/period-assignments`, body, { headers }));
  }

  private withKey<T>(scope: string, accountId: number, payload: unknown, send: (headers: HttpHeaders) => Observable<T>): Observable<T> {
    const identity = `${scope}:${accountId}`;
    return send(new HttpHeaders({ 'Idempotency-Key': this.keys.key(identity, payload) })).pipe(tap({ next: () => this.keys.complete(identity, payload) }));
  }
}

function normalizeFilters(filters: IncomeListFilters): Record<string, string | number | number[] | null | undefined> {
  return {
    year: filters.year,
    month: filters.month,
    // Solo con año+mes: en calendario no se envía nada (petición idéntica a la anterior a EF-07).
    ...(filters.year && filters.month ? periodQueryParams(filters) : {}),
    // CICLOS-01 F1: la base solo tiene efecto con año+mes; ASSIGNED es el valor por defecto del backend.
    ...(filters.year && filters.month && filters.basis ? { basis: filters.basis } : {}),
    from: filters.from,
    to: filters.to,
    search: optionalText(filters.search),
    categoryIds: filters.categoryIds?.length ? filters.categoryIds : undefined,
    participantId: filters.participantId,
    status: filters.status ?? 'ACTIVE',
    page: filters.page ?? 0,
    size: filters.size ?? 20,
    sort: filters.sort ?? 'incomeDate,desc'
  };
}

function optionalText(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();

  return trimmed ? trimmed : undefined;
}
