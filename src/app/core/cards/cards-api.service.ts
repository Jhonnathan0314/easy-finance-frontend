import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '../http/api-client';
import {
  BillingPeriodsView,
  CardReconciliationView,
  CardSummaryView,
  CardsOverviewView,
  CreateMovementRequest,
  CreateTermsRequest,
  DeclareStatementRequest,
  MovementFilters,
  MovementPage,
  MovementView,
  ObligationsView,
  OpeningCompositionView,
  RegisterReconciliationRequest,
  SetOpeningCompositionRequest,
  StatementComparisonView,
  StatementView,
  TermsListView,
  TermsView
} from './cards.models';
import { PagedView } from '../liquidity/liquidity.models';

/** EF-11: acceso REST a tarjetas de crédito (condiciones, apertura, resumen, períodos, extractos, movimientos y conciliación). */
@Injectable({ providedIn: 'root' })
export class CardsApiService {
  private readonly api = inject(ApiClient);

  private base(accountId: number, faId?: number): string {
    return faId == null ? `/accounts/${accountId}` : `/accounts/${accountId}/card-accounts/${faId}`;
  }

  overview(accountId: number, asOf?: string | null): Observable<CardsOverviewView> {
    return this.api.get<CardsOverviewView>(`${this.base(accountId)}/cards/overview`, { asOf });
  }

  obligations(accountId: number, query: { asOf?: string | null; from?: string | null; to?: string | null } = {}): Observable<ObligationsView> {
    return this.api.get<ObligationsView>(`${this.base(accountId)}/cards/obligations`, { asOf: query.asOf, from: query.from, to: query.to });
  }

  summary(accountId: number, faId: number, asOf?: string | null): Observable<CardSummaryView> {
    return this.api.get<CardSummaryView>(`${this.base(accountId, faId)}/summary`, { asOf });
  }

  billingPeriods(accountId: number, faId: number, query: { asOf?: string | null; from?: string | null; to?: string | null } = {}): Observable<BillingPeriodsView> {
    return this.api.get<BillingPeriodsView>(`${this.base(accountId, faId)}/billing-periods`, { asOf: query.asOf, from: query.from, to: query.to });
  }

  // terms
  currentTerms(accountId: number, faId: number, asOf?: string | null): Observable<TermsListView> {
    return this.api.get<TermsListView>(`${this.base(accountId, faId)}/terms`, { asOf });
  }

  termsHistory(accountId: number, faId: number): Observable<TermsListView> {
    return this.api.get<TermsListView>(`${this.base(accountId, faId)}/terms/history`);
  }

  createTerms(accountId: number, faId: number, request: CreateTermsRequest): Observable<TermsView> {
    return this.api.post<TermsView, CreateTermsRequest>(`${this.base(accountId, faId)}/terms`, request);
  }

  // opening composition
  getOpeningComposition(accountId: number, faId: number): Observable<OpeningCompositionView> {
    return this.api.get<OpeningCompositionView>(`${this.base(accountId, faId)}/opening-composition`);
  }

  setOpeningComposition(accountId: number, faId: number, request: SetOpeningCompositionRequest): Observable<OpeningCompositionView> {
    return this.api.put<OpeningCompositionView, SetOpeningCompositionRequest>(`${this.base(accountId, faId)}/opening-composition`, request);
  }

  // statements
  listStatements(accountId: number, faId: number, status?: string | null): Observable<PagedView<StatementView>> {
    return this.api.get<PagedView<StatementView>>(`${this.base(accountId, faId)}/statements`, { status });
  }

  getStatement(accountId: number, faId: number, statementId: number): Observable<StatementView> {
    return this.api.get<StatementView>(`${this.base(accountId, faId)}/statements/${statementId}`);
  }

  declareStatement(accountId: number, faId: number, request: DeclareStatementRequest): Observable<StatementView> {
    return this.api.post<StatementView, DeclareStatementRequest>(`${this.base(accountId, faId)}/statements`, request);
  }

  cancelStatement(accountId: number, faId: number, statementId: number, reason: string): Observable<StatementView> {
    return this.api.post<StatementView, { reason: string }>(`${this.base(accountId, faId)}/statements/${statementId}/cancel`, { reason });
  }

  replaceStatement(accountId: number, faId: number, statementId: number, request: DeclareStatementRequest): Observable<StatementView> {
    return this.api.post<StatementView, DeclareStatementRequest>(`${this.base(accountId, faId)}/statements/${statementId}/replace`, request);
  }

  comparison(accountId: number, faId: number, statementId: number): Observable<StatementComparisonView> {
    return this.api.get<StatementComparisonView>(`${this.base(accountId, faId)}/statements/${statementId}/comparison`);
  }

  reconcile(accountId: number, faId: number, statementId: number, request: RegisterReconciliationRequest): Observable<CardReconciliationView> {
    return this.api.post<CardReconciliationView, RegisterReconciliationRequest>(`${this.base(accountId, faId)}/statements/${statementId}/reconciliations`, request);
  }

  listReconciliations(accountId: number, faId: number, statementId: number): Observable<CardReconciliationView[]> {
    return this.api.get<CardReconciliationView[]>(`${this.base(accountId, faId)}/statements/${statementId}/reconciliations`);
  }

  // movements
  listMovements(accountId: number, faId: number, filters: MovementFilters = {}): Observable<MovementPage> {
    return this.api.get<MovementPage>(`${this.base(accountId, faId)}/movements`, {
      from: filters.from,
      to: filters.to,
      kind: filters.kind,
      status: filters.status,
      page: filters.page ?? 0,
      size: filters.size ?? 50
    });
  }

  createMovement(accountId: number, faId: number, request: CreateMovementRequest): Observable<MovementView> {
    return this.api.post<MovementView, CreateMovementRequest>(`${this.base(accountId, faId)}/movements`, request);
  }

  cancelMovement(accountId: number, faId: number, movementId: number, reason: string): Observable<MovementView> {
    return this.api.post<MovementView, { reason: string }>(`${this.base(accountId, faId)}/movements/${movementId}/cancel`, { reason });
  }
}
