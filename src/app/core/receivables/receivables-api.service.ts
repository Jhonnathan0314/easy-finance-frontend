import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import {
  CounterpartyResult,
  CounterpartyStatus,
  CounterpartyView,
  CreateCounterpartyRequest,
  CreateReceivableRequest,
  MovementBody,
  MovementResult,
  PreviewResult,
  RecMovementView,
  RecPage,
  ReceivableListFilters,
  ReceivableResult,
  ReceivableView,
  ReceivablesSummary,
  TermsBody,
  TermsResult,
  TermsView,
  UpdateCounterpartyRequest,
  UpdateReceivableRequest
} from '../../shared/models';
import { ApiClient } from '../http/api-client';

/** EF-06: acceso REST a contrapartes y cuentas por cobrar. Toda escritura de dominio (salvo PATCH) lleva `idempotencyKey` en el cuerpo. */
@Injectable({ providedIn: 'root' })
export class ReceivablesApiService {
  private readonly api = inject(ApiClient);

  private base(accountId: number): string {
    return `/accounts/${accountId}`;
  }

  // --- contrapartes ---
  listCounterparties(accountId: number, status?: CounterpartyStatus | null): Observable<CounterpartyView[]> {
    return this.api.get<CounterpartyView[]>(`${this.base(accountId)}/counterparties`, { status });
  }

  createCounterparty(accountId: number, request: CreateCounterpartyRequest): Observable<CounterpartyResult> {
    return this.api.post<CounterpartyResult, CreateCounterpartyRequest>(`${this.base(accountId)}/counterparties`, request);
  }

  updateCounterparty(accountId: number, id: number, request: UpdateCounterpartyRequest): Observable<CounterpartyView> {
    return this.api.patch<CounterpartyView, UpdateCounterpartyRequest>(`${this.base(accountId)}/counterparties/${id}`, request);
  }

  deactivateCounterparty(accountId: number, id: number, idempotencyKey: string): Observable<CounterpartyResult> {
    return this.api.post<CounterpartyResult, { idempotencyKey: string }>(`${this.base(accountId)}/counterparties/${id}/deactivate`, { idempotencyKey });
  }

  reactivateCounterparty(accountId: number, id: number, idempotencyKey: string): Observable<CounterpartyResult> {
    return this.api.post<CounterpartyResult, { idempotencyKey: string }>(`${this.base(accountId)}/counterparties/${id}/reactivate`, { idempotencyKey });
  }

  // --- cuentas por cobrar ---
  listReceivables(accountId: number, filters: ReceivableListFilters = {}): Observable<RecPage<ReceivableView>> {
    return this.api.get<RecPage<ReceivableView>>(`${this.base(accountId)}/receivables`, {
      state: filters.state,
      counterpartyId: filters.counterpartyId,
      sort: filters.sort,
      descending: filters.descending,
      page: filters.page,
      size: filters.size
    });
  }

  createReceivable(accountId: number, request: CreateReceivableRequest): Observable<ReceivableResult> {
    return this.api.post<ReceivableResult, CreateReceivableRequest>(`${this.base(accountId)}/receivables`, request);
  }

  getReceivable(accountId: number, id: number): Observable<ReceivableView> {
    return this.api.get<ReceivableView>(`${this.base(accountId)}/receivables/${id}`);
  }

  updateReceivable(accountId: number, id: number, request: UpdateReceivableRequest): Observable<ReceivableView> {
    return this.api.patch<ReceivableView, UpdateReceivableRequest>(`${this.base(accountId)}/receivables/${id}`, request);
  }

  cancelReceivable(accountId: number, id: number, idempotencyKey: string, reason: string): Observable<ReceivableResult> {
    return this.api.post<ReceivableResult, { idempotencyKey: string; reason: string }>(`${this.base(accountId)}/receivables/${id}/cancel`, { idempotencyKey, reason });
  }

  getSummary(accountId: number, range: { from?: string | null; to?: string | null } = {}): Observable<ReceivablesSummary> {
    return this.api.get<ReceivablesSummary>(`${this.base(accountId)}/receivables/summary`, { from: range.from, to: range.to });
  }

  // --- movimientos ---
  listMovements(accountId: number, id: number): Observable<RecMovementView[]> {
    return this.api.get<RecMovementView[]>(`${this.base(accountId)}/receivables/${id}/movements`);
  }

  previewMovement(accountId: number, id: number, movement: MovementBody): Observable<PreviewResult> {
    return this.api.post<PreviewResult, { movement: MovementBody }>(`${this.base(accountId)}/receivables/${id}/movements/preview`, { movement });
  }

  registerMovement(accountId: number, id: number, body: { idempotencyKey: string; movement: MovementBody; previewHash?: string | null }): Observable<MovementResult> {
    return this.api.post<MovementResult, typeof body>(`${this.base(accountId)}/receivables/${id}/movements`, body);
  }

  cancelMovement(accountId: number, id: number, movementId: number, idempotencyKey: string, reason: string): Observable<{ movement: RecMovementView; receivable: ReceivableView }> {
    return this.api.post<{ movement: RecMovementView; receivable: ReceivableView }, { idempotencyKey: string; reason: string }>(
      `${this.base(accountId)}/receivables/${id}/movements/${movementId}/cancel`,
      { idempotencyKey, reason }
    );
  }

  previewReplacement(accountId: number, id: number, movementId: number, movement: MovementBody, reason: string): Observable<PreviewResult> {
    return this.api.post<PreviewResult, { movement: MovementBody; reason: string }>(
      `${this.base(accountId)}/receivables/${id}/movements/${movementId}/replace/preview`,
      { movement, reason }
    );
  }

  replaceMovement(
    accountId: number,
    id: number,
    movementId: number,
    body: { idempotencyKey: string; movement: MovementBody; reason: string; previewHash?: string | null }
  ): Observable<MovementResult> {
    return this.api.post<MovementResult, typeof body>(`${this.base(accountId)}/receivables/${id}/movements/${movementId}/replace`, body);
  }

  // --- términos ---
  listTerms(accountId: number, id: number): Observable<TermsView[]> {
    return this.api.get<TermsView[]>(`${this.base(accountId)}/receivables/${id}/terms`);
  }

  registerTerms(accountId: number, id: number, idempotencyKey: string, terms: TermsBody): Observable<TermsResult> {
    return this.api.post<TermsResult, { idempotencyKey: string; terms: TermsBody }>(`${this.base(accountId)}/receivables/${id}/terms`, { idempotencyKey, terms });
  }

  voidTerms(accountId: number, id: number, versionId: number, idempotencyKey: string, reason: string): Observable<{ voided: TermsView }> {
    return this.api.post<{ voided: TermsView }, { idempotencyKey: string; reason: string }>(
      `${this.base(accountId)}/receivables/${id}/terms/${versionId}/void`,
      { idempotencyKey, reason }
    );
  }
}
