import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '../http/api-client';
import {
  CreateFundRequest,
  FundAvailabilityView,
  FundEligibleCardPaymentsView, FundEligibleTransfersView,
  FundExpenseCoverageView,
  FundListFilters,
  FundMovementResult,
  FundMovementsPage,
  FundRenewalResult,
  FundStateChangeRequest,
  FundSummaryView,
  FundTargetHistoryView,
  FundView,
  RegisterFundMovementRequest,
  RenewFundRequest,
  UpdateFundRequest
} from './funds.models';

/** EF-10: acceso REST a fondos, movimientos, disponibilidad y cobertura de gastos. */
@Injectable({ providedIn: 'root' })
export class FundsApiService {
  private readonly api = inject(ApiClient);

  private base(accountId: number): string {
    return `/accounts/${accountId}/funds`;
  }

  list(accountId: number, filters: FundListFilters = {}): Observable<FundView[]> {
    return this.api.get<FundView[]>(this.base(accountId), { kind: filters.kind, scope: filters.scope, state: filters.state, periodType: filters.periodType, cycleStartDay: filters.cycleStartDay });
  }

  get(accountId: number, fundId: number): Observable<FundView> {
    return this.api.get<FundView>(`${this.base(accountId)}/${fundId}`);
  }

  create(accountId: number, request: CreateFundRequest): Observable<FundView> {
    return this.api.post<FundView, CreateFundRequest>(this.base(accountId), request);
  }

  update(accountId: number, fundId: number, request: UpdateFundRequest): Observable<FundView> {
    return this.api.patch<FundView, UpdateFundRequest>(`${this.base(accountId)}/${fundId}`, request);
  }

  changeState(accountId: number, fundId: number, action: 'close' | 'reopen' | 'archive', reason?: string | null, confirmReleaseBalance = false): Observable<FundView> {
    const body: FundStateChangeRequest = confirmReleaseBalance ? { reason: reason ?? null, confirmReleaseBalance: true } : { reason: reason ?? null };

    return this.api.post<FundView, FundStateChangeRequest>(`${this.base(accountId)}/${fundId}/${action}`, body);
  }

  renew(accountId: number, fundId: number, request: RenewFundRequest): Observable<FundRenewalResult> {
    return this.api.post<FundRenewalResult, RenewFundRequest>(`${this.base(accountId)}/${fundId}/renew`, request);
  }

  targetHistory(accountId: number, fundId: number): Observable<FundTargetHistoryView[]> {
    return this.api.get<FundTargetHistoryView[]>(`${this.base(accountId)}/${fundId}/target-history`);
  }

  summary(accountId: number, periodType?: string | null, cycleStartDay?: number | null): Observable<FundSummaryView> {
    return this.api.get<FundSummaryView>(`${this.base(accountId)}/summary`, { periodType, cycleStartDay });
  }

  availability(accountId: number, asOf?: string | null, participantId?: number | null, period?: { periodType: string; year: number; month: number; cycleStartDay?: number | null } | null): Observable<FundAvailabilityView> {
    return this.api.get<FundAvailabilityView>(`${this.base(accountId)}/availability`, { asOf, participantId, periodType: period?.periodType, year: period?.year, month: period?.month, cycleStartDay: period?.cycleStartDay });
  }

  listMovements(accountId: number, fundId: number, status?: 'ACTIVE' | 'CANCELLED' | null, page = 0, size = 50): Observable<FundMovementsPage> {
    return this.api.get<FundMovementsPage>(`${this.base(accountId)}/${fundId}/movements`, { status, page, size });
  }

  registerMovement(accountId: number, fundId: number, request: RegisterFundMovementRequest): Observable<FundMovementResult> {
    return this.api.post<FundMovementResult, RegisterFundMovementRequest>(`${this.base(accountId)}/${fundId}/movements`, request);
  }

  cancelMovement(accountId: number, fundId: number, movementId: number, reason: string): Observable<FundMovementResult> {
    return this.api.post<FundMovementResult, { reason: string }>(`${this.base(accountId)}/${fundId}/movements/${movementId}/cancel`, { reason });
  }

  replaceMovement(accountId: number, fundId: number, movementId: number, request: RegisterFundMovementRequest): Observable<FundMovementResult> {
    return this.api.post<FundMovementResult, RegisterFundMovementRequest>(`${this.base(accountId)}/${fundId}/movements/${movementId}/replace`, request);
  }

  /** Transferencias que pueden respaldar un aporte TRANSFERRED (con importe, referenciado y restante). `replacingMovementId` excluye la referencia del movimiento que se reemplaza. */
  eligibleTransfers(accountId: number, fundId: number, replacingMovementId?: number | null): Observable<FundEligibleTransfersView> {
    return this.api.get<FundEligibleTransfersView>(`${this.base(accountId)}/${fundId}/eligible-transfers`, { replacingMovementId });
  }

  /** EF-11: pagos de tarjeta (LIABILITY_PAYMENT activos hacia la tarjeta del fondo) con `remaining` que considera los retiros de TODOS los fondos. */
  eligibleCardPayments(accountId: number, fundId: number, replacingMovementId?: number | null): Observable<FundEligibleCardPaymentsView> {
    return this.api.get<FundEligibleCardPaymentsView>(`${this.base(accountId)}/${fundId}/eligible-card-payments`, { replacingMovementId });
  }

  expenseCoverage(accountId: number, expenseId: number): Observable<FundExpenseCoverageView> {
    return this.api.get<FundExpenseCoverageView>(`/accounts/${accountId}/expenses/${expenseId}/fund-coverage`);
  }
}
