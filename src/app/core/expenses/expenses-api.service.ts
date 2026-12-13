import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

import {
  CreateExpenseRequest,
  CreateInstallmentExpenseRequest,
  DuplicateExpenseRequest,
  ExpenseListFilters,
  ExpenseResponseDto,
  PageResponseDto,
  UpdateExpenseRequest
} from '../../shared/models';
import { ApiClient } from '../http/api-client';
import { IdempotencyKeyService } from '../http/idempotency-key.service';
import { HttpHeaders } from '@angular/common/http';

@Injectable({ providedIn: 'root' })
export class ExpensesApiService {
  private readonly api = inject(ApiClient);
  private readonly keys = inject(IdempotencyKeyService);

  listExpenses(accountId: number, filters: ExpenseListFilters = {}): Observable<PageResponseDto<ExpenseResponseDto>> {
    return this.api.get<PageResponseDto<ExpenseResponseDto>>(`/accounts/${accountId}/expenses`, normalizeFilters(filters));
  }

  createExpense(accountId: number, request: CreateExpenseRequest): Observable<ExpenseResponseDto> {
    return this.withKey('expense:create', accountId, request, (headers) => this.api.post(`/accounts/${accountId}/expenses`, request, { headers }));
  }

  getExpense(accountId: number, expenseId: number): Observable<ExpenseResponseDto> {
    return this.api.get<ExpenseResponseDto>(`/accounts/${accountId}/expenses/${expenseId}`);
  }

  updateExpense(accountId: number, expenseId: number, request: UpdateExpenseRequest): Observable<ExpenseResponseDto> {
    return this.withKey(`expense:update:${accountId}:${expenseId}`, accountId, request, (headers) => this.api.put(`/accounts/${accountId}/expenses/${expenseId}`, request, { headers }));
  }

  duplicateExpense(accountId: number, expenseId: number, request: DuplicateExpenseRequest): Observable<ExpenseResponseDto> {
    return this.withKey(`expense:duplicate:${accountId}:${expenseId}`, accountId, request, (headers) => this.api.post(`/accounts/${accountId}/expenses/${expenseId}/duplicate`, request, { headers }));
  }

  cancelExpense(accountId: number, expenseId: number): Observable<void> {
    return this.withKey(`expense:cancel:${accountId}:${expenseId}`, accountId, {}, (headers) => this.api.patch(`/accounts/${accountId}/expenses/${expenseId}/cancel`, {}, { headers }));
  }

  createInstallmentExpense(accountId: number, request: CreateInstallmentExpenseRequest): Observable<ExpenseResponseDto> {
    return this.withKey('expense:installment:create', accountId, request, (headers) => this.api.post(`/accounts/${accountId}/expenses/installments`, request, { headers }));
  }

  private withKey<T>(scope: string, accountId: number, payload: unknown, send: (headers: HttpHeaders) => Observable<T>): Observable<T> {
    const key = this.keys.key(`${scope}:${accountId}`, payload);
    return send(new HttpHeaders({ 'Idempotency-Key': key })).pipe(tap({ next: () => this.keys.complete(`${scope}:${accountId}`, payload) }));
  }
}

function normalizeFilters(filters: ExpenseListFilters): Record<string, string | number | boolean | Array<string | number> | null | undefined> {
  return {
    from: filters.from,
    to: filters.to,
    search: optionalText(filters.search),
    categoryIds: filters.categoryIds?.length ? filters.categoryIds : undefined,
    paymentMethodIds: filters.paymentMethodIds?.length ? filters.paymentMethodIds : undefined,
    participantId: filters.participantId,
    paymentState: filters.paymentState,
    financialState: filters.financialStates?.length ? filters.financialStates : undefined,
    expenseType: filters.expenseType,
    status: filters.status ?? (filters.includeCancelled ? undefined : 'ACTIVE'),
    includeCancelled: filters.includeCancelled && !filters.status ? true : undefined,
    debtPaymentOrigin: filters.debtPaymentOrigin ?? undefined,
    page: filters.page ?? 0,
    size: filters.size ?? 20,
    sort: filters.sort ?? 'expenseDate,desc'
  };
}

function optionalText(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();

  return trimmed ? trimmed : undefined;
}
