import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '../http/api-client';
import {
  BalanceView,
  CreateFinancialAccountRequest,
  CreateReconciliationRequest,
  CreateTransferRequest,
  DataQualityView,
  FinancialAccountKind,
  FinancialAccountStatus,
  FinancialAccountView,
  LedgerPage,
  LinkView,
  LiquidityQuery,
  LiquidityView,
  OpeningBalanceRequest,
  OpeningBalanceView,
  PagedView,
  PaymentMethodLinkRequest,
  PaymentMethodLinkView,
  ReconciliationCause,
  ReconciliationPreviewRequest,
  ReconciliationPreviewView,
  ReconciliationView,
  TransferListFilters,
  TransferView,
  UpdateFinancialAccountRequest
} from './liquidity.models';

/** EF-08: acceso REST a cuentas financieras, saldos, liquidez, transferencias y conciliación. */
@Injectable({ providedIn: 'root' })
export class LiquidityApiService {
  private readonly api = inject(ApiClient);

  private base(accountId: number): string {
    return `/accounts/${accountId}`;
  }

  listFinancialAccounts(accountId: number, status?: FinancialAccountStatus | null, kind?: FinancialAccountKind | null): Observable<FinancialAccountView[]> {
    return this.api.get<FinancialAccountView[]>(`${this.base(accountId)}/financial-accounts`, { status, kind });
  }

  createFinancialAccount(accountId: number, request: CreateFinancialAccountRequest): Observable<FinancialAccountView> {
    return this.api.post<FinancialAccountView, CreateFinancialAccountRequest>(`${this.base(accountId)}/financial-accounts`, request);
  }

  getFinancialAccount(accountId: number, id: number): Observable<FinancialAccountView> {
    return this.api.get<FinancialAccountView>(`${this.base(accountId)}/financial-accounts/${id}`);
  }

  updateFinancialAccount(accountId: number, id: number, request: UpdateFinancialAccountRequest): Observable<FinancialAccountView> {
    return this.api.patch<FinancialAccountView, UpdateFinancialAccountRequest>(`${this.base(accountId)}/financial-accounts/${id}`, request);
  }

  setOpeningBalance(accountId: number, id: number, request: OpeningBalanceRequest): Observable<OpeningBalanceView> {
    return this.api.put<OpeningBalanceView, OpeningBalanceRequest>(`${this.base(accountId)}/financial-accounts/${id}/opening-balance`, request);
  }

  getBalance(accountId: number, id: number, asOf?: string | null): Observable<BalanceView> {
    return this.api.get<BalanceView>(`${this.base(accountId)}/financial-accounts/${id}/balance`, { asOf });
  }

  getMovements(accountId: number, id: number, filters: { from?: string | null; to?: string | null; page?: number; size?: number } = {}): Observable<LedgerPage> {
    return this.api.get<LedgerPage>(`${this.base(accountId)}/financial-accounts/${id}/movements`, {
      from: filters.from,
      to: filters.to,
      page: filters.page ?? 0,
      size: filters.size ?? 50
    });
  }

  setPaymentMethodLink(accountId: number, paymentMethodId: number, request: PaymentMethodLinkRequest): Observable<PaymentMethodLinkView> {
    return this.api.put<PaymentMethodLinkView, PaymentMethodLinkRequest>(`${this.base(accountId)}/payment-methods/${paymentMethodId}/financial-account`, request);
  }

  getPaymentMethodLinkHistory(accountId: number, paymentMethodId: number): Observable<LinkView[]> {
    return this.api.get<LinkView[]>(`${this.base(accountId)}/payment-methods/${paymentMethodId}/financial-account/history`);
  }

  getLiquidity(accountId: number, query: LiquidityQuery = {}): Observable<LiquidityView> {
    return this.api.get<LiquidityView>(`${this.base(accountId)}/liquidity`, {
      asOf: query.asOf,
      view: query.view,
      participantId: query.participantId,
      periodType: query.periodType,
      year: query.year,
      month: query.month,
      cycleStartDay: query.cycleStartDay
    });
  }

  getDataQuality(accountId: number, asOf?: string | null): Observable<DataQualityView> {
    return this.api.get<DataQualityView>(`${this.base(accountId)}/liquidity/data-quality`, { asOf });
  }

  listTransfers(accountId: number, filters: TransferListFilters = {}): Observable<PagedView<TransferView>> {
    return this.api.get<PagedView<TransferView>>(`${this.base(accountId)}/transfers`, {
      from: filters.from,
      to: filters.to,
      financialAccountId: filters.financialAccountId,
      kind: filters.kind,
      status: filters.status,
      page: filters.page ?? 0,
      size: filters.size ?? 20
    });
  }

  createTransfer(accountId: number, request: CreateTransferRequest): Observable<TransferView> {
    return this.api.post<TransferView, CreateTransferRequest>(`${this.base(accountId)}/transfers`, request);
  }

  cancelTransfer(accountId: number, transferId: number, reason: string): Observable<TransferView> {
    return this.api.post<TransferView, { reason: string }>(`${this.base(accountId)}/transfers/${transferId}/cancel`, { reason });
  }

  previewReconciliation(accountId: number, id: number, request: ReconciliationPreviewRequest): Observable<ReconciliationPreviewView> {
    return this.api.post<ReconciliationPreviewView, ReconciliationPreviewRequest>(`${this.base(accountId)}/financial-accounts/${id}/reconciliations/preview`, request);
  }

  createReconciliation(accountId: number, id: number, request: CreateReconciliationRequest): Observable<ReconciliationView> {
    return this.api.post<ReconciliationView, CreateReconciliationRequest>(`${this.base(accountId)}/financial-accounts/${id}/reconciliations`, request);
  }

  listReconciliations(accountId: number, id: number): Observable<ReconciliationView[]> {
    return this.api.get<ReconciliationView[]>(`${this.base(accountId)}/financial-accounts/${id}/reconciliations`);
  }

  explainReconciliation(accountId: number, id: number, reconciliationId: number, causeCode: ReconciliationCause, note: string): Observable<ReconciliationView> {
    return this.api.post<ReconciliationView, { causeCode: string; note: string }>(
      `${this.base(accountId)}/financial-accounts/${id}/reconciliations/${reconciliationId}/explain`,
      { causeCode, note }
    );
  }

  cancelReconciliation(accountId: number, id: number, reconciliationId: number, reason?: string | null): Observable<ReconciliationView> {
    return this.api.post<ReconciliationView, { reason: string | null }>(
      `${this.base(accountId)}/financial-accounts/${id}/reconciliations/${reconciliationId}/cancel`,
      { reason: reason ?? null }
    );
  }
}
