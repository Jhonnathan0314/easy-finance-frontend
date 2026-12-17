import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '../http/api-client';
import {
  AssetFilters,
  AssetFinancingView,
  DebtAllocationOption,
  AssetResult,
  AssetView,
  CapitalizationCandidate,
  CapitalizationCandidateFilters,
  CapitalizationReplaceRequest,
  CapitalizationRequest,
  CapitalizationResult,
  CapitalizationView,
  CreateAssetRequest,
  DebtLinkRequest,
  DebtLinkResult,
  DebtLinkView,
  DisposalRequest,
  DisposalResult,
  DisposalView,
  OwnershipReplaceRequest,
  OwnershipRequest,
  OwnershipResult,
  OwnershipVersionView,
  PageResponse,
  UpdateAssetRequest,
  ValuationReplaceRequest,
  ValuationRequest,
  ValuationResult,
  ValuationView
} from '../../shared/models';

/** EF-12: acceso REST a activos, valoraciones, participación, vínculos de deuda, capitalizaciones y ventas. Toda escritura lleva `idempotencyKey`. */
@Injectable({ providedIn: 'root' })
export class AssetsApiService {
  private readonly api = inject(ApiClient);

  private base(accountId: number): string {
    return `/accounts/${accountId}/assets`;
  }

  private one(accountId: number, assetId: number): string {
    return `${this.base(accountId)}/${assetId}`;
  }

  list(accountId: number, filters: AssetFilters = {}): Observable<AssetView[]> {
    return this.api.get<AssetView[]>(this.base(accountId), { kind: filters.kind, state: filters.state, scope: filters.scope });
  }

  get(accountId: number, assetId: number): Observable<AssetView> {
    return this.api.get<AssetView>(this.one(accountId, assetId));
  }

  financing(accountId: number, assetId: number): Observable<AssetFinancingView> {
    return this.api.get<AssetFinancingView>(`${this.one(accountId, assetId)}/financing`);
  }

  create(accountId: number, request: CreateAssetRequest): Observable<AssetResult> {
    return this.api.post<AssetResult, CreateAssetRequest>(this.base(accountId), request);
  }

  update(accountId: number, assetId: number, request: UpdateAssetRequest): Observable<AssetResult> {
    return this.api.patch<AssetResult, UpdateAssetRequest>(this.one(accountId, assetId), request);
  }

  changeState(accountId: number, assetId: number, action: 'archive' | 'reopen', version: number): Observable<AssetResult> {
    return this.api.post<AssetResult, { version: number }>(`${this.one(accountId, assetId)}/${action}`, { version });
  }

  /* Valoraciones */
  listValuations(accountId: number, assetId: number): Observable<ValuationView[]> {
    return this.api.get<ValuationView[]>(`${this.one(accountId, assetId)}/valuations`);
  }

  createValuation(accountId: number, assetId: number, request: ValuationRequest): Observable<ValuationResult> {
    return this.api.post<ValuationResult, ValuationRequest>(`${this.one(accountId, assetId)}/valuations`, request);
  }

  cancelValuation(accountId: number, assetId: number, valuationId: number, reason: string): Observable<ValuationResult> {
    return this.api.post<ValuationResult, { reason: string }>(`${this.one(accountId, assetId)}/valuations/${valuationId}/cancel`, { reason });
  }

  replaceValuation(accountId: number, assetId: number, valuationId: number, request: ValuationReplaceRequest): Observable<ValuationResult> {
    return this.api.post<ValuationResult, ValuationReplaceRequest>(`${this.one(accountId, assetId)}/valuations/${valuationId}/replace`, request);
  }

  /* Participación */
  listOwnership(accountId: number, assetId: number): Observable<OwnershipVersionView[]> {
    return this.api.get<OwnershipVersionView[]>(`${this.one(accountId, assetId)}/ownership`);
  }

  adjustOwnership(accountId: number, assetId: number, request: OwnershipRequest): Observable<OwnershipResult> {
    return this.api.post<OwnershipResult, OwnershipRequest>(`${this.one(accountId, assetId)}/ownership`, request);
  }

  cancelOwnership(accountId: number, assetId: number, ownershipId: number, reason: string): Observable<OwnershipResult> {
    return this.api.post<OwnershipResult, { reason: string }>(`${this.one(accountId, assetId)}/ownership/${ownershipId}/cancel`, { reason });
  }

  replaceOwnership(accountId: number, assetId: number, ownershipId: number, request: OwnershipReplaceRequest): Observable<OwnershipResult> {
    return this.api.post<OwnershipResult, OwnershipReplaceRequest>(`${this.one(accountId, assetId)}/ownership/${ownershipId}/replace`, request);
  }

  /* Vínculos con deuda */
  listDebtLinks(accountId: number, assetId: number): Observable<DebtLinkView[]> {
    return this.api.get<DebtLinkView[]>(`${this.one(accountId, assetId)}/debt-links`);
  }

  debtAllocationOptions(accountId: number, excludingAssetId?: number): Observable<DebtAllocationOption[]> {
    return this.api.get<DebtAllocationOption[]>(`${this.base(accountId)}/debt-allocation-options`, { excludingAssetId });
  }

  linkDebt(accountId: number, assetId: number, request: DebtLinkRequest): Observable<DebtLinkResult> {
    return this.api.post<DebtLinkResult, DebtLinkRequest>(`${this.one(accountId, assetId)}/debt-links`, request);
  }

  replaceDebtLink(accountId: number, assetId: number, linkId: number, request: DebtLinkRequest): Observable<DebtLinkResult> {
    return this.api.post<DebtLinkResult, DebtLinkRequest>(`${this.one(accountId, assetId)}/debt-links/${linkId}/replace`, request);
  }

  cancelDebtLink(accountId: number, assetId: number, linkId: number, reason: string): Observable<DebtLinkResult> {
    return this.api.post<DebtLinkResult, { reason: string }>(`${this.one(accountId, assetId)}/debt-links/${linkId}/cancel`, { reason });
  }

  /* Capitalizaciones */
  listCapitalizations(accountId: number, assetId: number): Observable<CapitalizationView[]> {
    return this.api.get<CapitalizationView[]>(`${this.one(accountId, assetId)}/capitalizations`);
  }

  capitalize(accountId: number, assetId: number, request: CapitalizationRequest): Observable<CapitalizationResult> {
    return this.api.post<CapitalizationResult, CapitalizationRequest>(`${this.one(accountId, assetId)}/capitalizations`, request);
  }

  cancelCapitalization(accountId: number, assetId: number, capitalizationId: number, reason: string): Observable<CapitalizationResult> {
    return this.api.post<CapitalizationResult, { reason: string }>(`${this.one(accountId, assetId)}/capitalizations/${capitalizationId}/cancel`, { reason });
  }

  replaceCapitalization(accountId: number, assetId: number, capitalizationId: number, request: CapitalizationReplaceRequest): Observable<CapitalizationResult> {
    return this.api.post<CapitalizationResult, CapitalizationReplaceRequest>(`${this.one(accountId, assetId)}/capitalizations/${capitalizationId}/replace`, request);
  }

  /** Lectura de solo consulta: gastos elegibles con su `unclassifiedAmount`. Nunca reclasifica. */
  capitalizationCandidates(accountId: number, filters: CapitalizationCandidateFilters = {}): Observable<PageResponse<CapitalizationCandidate> | CapitalizationCandidate[]> {
    return this.api.get<PageResponse<CapitalizationCandidate> | CapitalizationCandidate[]>(`${this.base(accountId)}/capitalization-candidates`, {
      from: filters.from,
      to: filters.to,
      minAmount: filters.minAmount,
      categoryId: filters.categoryId,
      page: filters.page
    });
  }

  /* Ventas */
  listDisposals(accountId: number, assetId: number): Observable<DisposalView[]> {
    return this.api.get<DisposalView[]>(`${this.one(accountId, assetId)}/disposals`);
  }

  dispose(accountId: number, assetId: number, request: DisposalRequest): Observable<DisposalResult> {
    return this.api.post<DisposalResult, DisposalRequest>(`${this.one(accountId, assetId)}/disposals`, request);
  }

  cancelDisposal(accountId: number, assetId: number, disposalId: number, reason: string): Observable<DisposalResult> {
    return this.api.post<DisposalResult, { reason: string }>(`${this.one(accountId, assetId)}/disposals/${disposalId}/cancel`, { reason });
  }
}
