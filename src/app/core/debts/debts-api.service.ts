import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

import {
  CapitalMovementResponse,
  CreateCapitalMovementRequest,
  CreateCapitalMovementResponse,
  CreateManualDebtRequest,
  UpdateDebtBudgetPlanRequest,
  InterestProjectionResponse,
  DebtListFilters,
  DebtPaymentReconciliation,
  DebtReconciliationPreviewRequest,
  DuplicatePaymentCheckResponse,
  ReconcileExpenseRequest,
  ProposedPaymentCandidatesQuery,
  ReconciliationCandidatesResponse,
  ReconciliationPreview,
  ReconciliationPreviewRequest,
  UnlinkReconciliationRequest,
  DebtPaymentListFilters,
  DebtPaymentResponseDto,
  DebtResponseDto,
  PageResponseDto,
  ReclassifyDebtPaymentCashflowTreatmentRequest,
  RegisterDebtPaymentRequest,
  RegisterDebtPaymentResponseDto,
  UpdateDebtPaymentRequest
} from '../../shared/models';
import { ApiClient } from '../http/api-client';
import { IdempotencyKeyService } from '../http/idempotency-key.service';
import { HttpHeaders } from '@angular/common/http';

@Injectable({ providedIn: 'root' })
export class DebtsApiService {
  private readonly api = inject(ApiClient);
  private readonly keys = inject(IdempotencyKeyService);

  listDebts(accountId: number, filters: DebtListFilters = {}): Observable<PageResponseDto<DebtResponseDto>> {
    return this.api.get<PageResponseDto<DebtResponseDto>>(`/accounts/${accountId}/debts`, normalizeDebtFilters(filters));
  }

  createManualDebt(accountId: number, request: CreateManualDebtRequest): Observable<DebtResponseDto> {
    return this.api.post<DebtResponseDto, CreateManualDebtRequest>(`/accounts/${accountId}/debts`, request);
  }

  updateBudgetPlan(accountId: number, debtId: number, request: UpdateDebtBudgetPlanRequest): Observable<DebtResponseDto> {
    return this.api.patch<DebtResponseDto, UpdateDebtBudgetPlanRequest>(`/accounts/${accountId}/debts/${debtId}/budget-plan`, request);
  }

  getDebt(accountId: number, debtId: number): Observable<DebtResponseDto> {
    return this.api.get<DebtResponseDto>(`/accounts/${accountId}/debts/${debtId}`);
  }

  cancelDebt(accountId: number, debtId: number): Observable<void> {
    return this.api.patch<void, Record<string, never>>(`/accounts/${accountId}/debts/${debtId}/cancel`, {});
  }

  listPayments(
    accountId: number,
    debtId: number,
    filters: DebtPaymentListFilters = {}
  ): Observable<PageResponseDto<DebtPaymentResponseDto>> {
    return this.api.get<PageResponseDto<DebtPaymentResponseDto>>(
      `/accounts/${accountId}/debts/${debtId}/payments`,
      normalizePaymentFilters(filters)
    );
  }

  registerPayment(
    accountId: number,
    debtId: number,
    request: RegisterDebtPaymentRequest
  ): Observable<RegisterDebtPaymentResponseDto> {
    return this.keyed(`debt:payment:create:${accountId}:${debtId}`, request, (headers) => this.api.post(`/accounts/${accountId}/debts/${debtId}/payments`, request, { headers }));
  }

  updatePayment(
    accountId: number,
    debtId: number,
    paymentId: number,
    request: UpdateDebtPaymentRequest
  ): Observable<RegisterDebtPaymentResponseDto> {
    return this.keyed(`debt:payment:update:${accountId}:${debtId}:${paymentId}`, request, (headers) => this.api.put(`/accounts/${accountId}/debts/${debtId}/payments/${paymentId}`, request, { headers }));
  }

  cancelPayment(accountId: number, debtId: number, paymentId: number): Observable<void> {
    return this.keyed(`debt:payment:cancel:${accountId}:${debtId}:${paymentId}`, {}, (headers) => this.api.delete<void>(`/accounts/${accountId}/debts/${debtId}/payments/${paymentId}`, { headers }));
  }

  private keyed<T>(scope: string, payload: unknown, send: (headers: HttpHeaders) => Observable<T>): Observable<T> {
    const key = this.keys.key(scope, payload);
    return send(new HttpHeaders({ 'Idempotency-Key': key })).pipe(tap({ next: () => this.keys.complete(scope, payload) }));
  }

  reclassifyPaymentCashflowTreatment(
    accountId: number,
    debtId: number,
    paymentId: number,
    request: ReclassifyDebtPaymentCashflowTreatmentRequest
  ): Observable<DebtPaymentResponseDto> {
    return this.api.patch<DebtPaymentResponseDto, ReclassifyDebtPaymentCashflowTreatmentRequest>(
      `/accounts/${accountId}/debts/${debtId}/payments/${paymentId}/cashflow-treatment`,
      request
    );
  }

  // --- EF-03: conciliación de gastos existentes con pagos de deuda ---

  listReconciliationCandidates(
    accountId: number,
    debtId: number,
    paymentId: number,
    range: { from?: string | null; to?: string | null } = {}
  ): Observable<ReconciliationCandidatesResponse> {
    return this.api.get<ReconciliationCandidatesResponse>(
      `/accounts/${accountId}/debts/${debtId}/payments/${paymentId}/reconciliation-candidates`,
      { from: range.from, to: range.to }
    );
  }

  listProposedPaymentReconciliationCandidates(
    accountId: number,
    debtId: number,
    query: ProposedPaymentCandidatesQuery
  ): Observable<ReconciliationCandidatesResponse> {
    return this.api.get<ReconciliationCandidatesResponse>(
      `/accounts/${accountId}/debts/${debtId}/payments/reconciliation-candidates`,
      {
        paymentDate: query.paymentDate,
        capitalAmount: query.capitalAmount,
        interestAmount: query.interestAmount,
        paymentType: query.paymentType,
        participantId: query.participantId,
        from: query.from,
        to: query.to
      }
    );
  }

  previewReconciliation(
    accountId: number,
    debtId: number,
    paymentId: number,
    request: ReconciliationPreviewRequest
  ): Observable<ReconciliationPreview> {
    return this.api.post<ReconciliationPreview, ReconciliationPreviewRequest>(
      `/accounts/${accountId}/debts/${debtId}/payments/${paymentId}/reconciliation-preview`,
      request
    );
  }

  /** Vista previa para un pago que todavía no se registró (registro con gasto existente). */
  previewDebtReconciliation(
    accountId: number,
    debtId: number,
    request: DebtReconciliationPreviewRequest
  ): Observable<ReconciliationPreview> {
    return this.api.post<ReconciliationPreview, DebtReconciliationPreviewRequest>(
      `/accounts/${accountId}/debts/${debtId}/payments/reconciliation-preview`,
      request
    );
  }

  reconcilePayment(
    accountId: number,
    debtId: number,
    paymentId: number,
    request: ReconcileExpenseRequest
  ): Observable<DebtPaymentReconciliation> {
    return this.api.put<DebtPaymentReconciliation, ReconcileExpenseRequest>(
      `/accounts/${accountId}/debts/${debtId}/payments/${paymentId}/reconciled-expense`,
      request
    );
  }

  getPaymentReconciliation(accountId: number, debtId: number, paymentId: number): Observable<DebtPaymentReconciliation> {
    return this.api.get<DebtPaymentReconciliation>(
      `/accounts/${accountId}/debts/${debtId}/payments/${paymentId}/reconciled-expense`
    );
  }

  unlinkPaymentReconciliation(
    accountId: number,
    debtId: number,
    paymentId: number,
    request: UnlinkReconciliationRequest
  ): Observable<void> {
    return this.api.post<void, UnlinkReconciliationRequest>(
      `/accounts/${accountId}/debts/${debtId}/payments/${paymentId}/reconciled-expense/unlink`,
      request
    );
  }

  checkPossibleDuplicatePayment(
    accountId: number,
    debtId: number,
    paymentDate: string,
    amount: number
  ): Observable<DuplicatePaymentCheckResponse> {
    return this.api.get<DuplicatePaymentCheckResponse>(
      `/accounts/${accountId}/debts/${debtId}/payments/duplicate-check`,
      { paymentDate, amount }
    );
  }

  // --- EF-05: deudas de interés periódico sin plazo ---

  listCapitalMovements(accountId: number, debtId: number): Observable<CapitalMovementResponse[]> {
    return this.api.get<CapitalMovementResponse[]>(`/accounts/${accountId}/debts/${debtId}/capital-movements`);
  }

  createCapitalMovement(
    accountId: number,
    debtId: number,
    request: CreateCapitalMovementRequest
  ): Observable<CreateCapitalMovementResponse> {
    return this.api.post<CreateCapitalMovementResponse, CreateCapitalMovementRequest>(
      `/accounts/${accountId}/debts/${debtId}/capital-movements`,
      request
    );
  }

  cancelCapitalMovement(accountId: number, debtId: number, movementId: number): Observable<void> {
    return this.api.post<void, Record<string, never>>(
      `/accounts/${accountId}/debts/${debtId}/capital-movements/${movementId}/cancel`,
      {}
    );
  }

  getInterestProjection(accountId: number, debtId: number, extraCapital?: number | null): Observable<InterestProjectionResponse> {
    return this.api.get<InterestProjectionResponse>(
      `/accounts/${accountId}/debts/${debtId}/interest-projection`,
      { extraCapital }
    );
  }

  getPayment(accountId: number, debtId: number, paymentId: number): Observable<DebtPaymentResponseDto> {
    return this.api.get<DebtPaymentResponseDto>(`/accounts/${accountId}/debts/${debtId}/payments/${paymentId}`);
  }
}

function normalizeDebtFilters(filters: DebtListFilters): Record<string, string | number | null | undefined> {
  return {
    state: filters.state ?? 'ACTIVE',
    sourceType: filters.sourceType,
    participantId: filters.participantId,
    from: filters.from,
    to: filters.to,
    page: filters.page ?? 0,
    size: filters.size ?? 20,
    sort: filters.sort ?? 'startDate,desc'
  };
}

function normalizePaymentFilters(filters: DebtPaymentListFilters): Record<string, string | number | null | undefined> {
  return {
    from: filters.from,
    to: filters.to,
    paymentType: filters.paymentType,
    status: filters.status ?? 'ACTIVE',
    page: filters.page ?? 0,
    size: filters.size ?? 20,
    sort: filters.sort ?? 'paymentDate,desc'
  };
}
