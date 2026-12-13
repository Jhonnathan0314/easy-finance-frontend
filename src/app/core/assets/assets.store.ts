import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, forkJoin, map, of, tap, throwError } from 'rxjs';

import { AccountsApiService } from '../accounts/accounts-api.service';
import { AuthStore } from '../auth/auth.store';
import { AccountStore } from '../state/account.store';
import { AccountMemberResponseDto, AssetFilters, AssetResult, AssetView, CreateAssetRequest, UpdateAssetRequest } from '../../shared/models';
import { AssetsApiService } from './assets-api.service';
import { AssetActor, canCreateScope, canManageAsset } from './assets.utils';

/**
 * EF-12: estado de la lista de activos y permisos. Las escrituras relanzan el error original (cada formulario lo traduce) y no reintentan:
 * la clave de idempotencia la decide el componente. Un MEMBER solo gestiona sus activos INDIVIDUAL.
 */
@Injectable({ providedIn: 'root' })
export class AssetsStore {
  private readonly api = inject(AssetsApiService);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly authStore = inject(AuthStore);
  private currentAccountId: number | null = null;

  readonly assets = signal<AssetView[]>([]);
  readonly members = signal<AccountMemberResponseDto[]>([]);
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly loadError = signal<unknown>(null);

  readonly isAdmin = computed(() => this.accountStore.selectedAccount()?.currentUserRole === 'ACCOUNT_ADMIN');
  readonly isActiveAccount = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  readonly archived = computed(() => this.accountStore.selectedAccountArchived());
  readonly participantId = computed(() => this.authStore.user()?.participantId ?? null);
  readonly actor = computed<AssetActor>(() => ({ isAdmin: this.isAdmin(), active: this.isActiveAccount(), participantId: this.participantId() }));
  readonly canCreateFamily = computed(() => canCreateScope(this.actor(), 'FAMILY'));
  readonly canCreateIndividual = computed(() => canCreateScope(this.actor(), 'INDIVIDUAL'));
  readonly canCreateAny = computed(() => this.canCreateFamily() || this.canCreateIndividual());
  readonly activeMembers = computed(() => this.members().filter((member) => member.status === 'ACTIVE'));
  readonly participantNames = computed(() => new Map(this.members().map((member) => [member.participantId, member.displayName || member.email] as const)));

  canManage(asset: Pick<AssetView, 'scope' | 'ownerParticipantId'>): boolean {
    return canManageAsset(this.actor(), asset);
  }

  participantName(id: number | null | undefined): string {
    return id == null ? 'Hogar' : this.participantNames().get(id) ?? `Participante ${id}`;
  }

  load(accountId: number, filters: AssetFilters = {}): Observable<AssetView[]> {
    this.ensureAccount(accountId);
    this.isLoading.set(true);
    this.loadError.set(null);

    return this.api.list(accountId, filters).pipe(
      tap((list) => this.assets.set(list)),
      catchError((error: unknown) => {
        this.assets.set([]);
        this.loadError.set(error);
        return throwError(() => error);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /** Miembros (solo ayuda de selección; si falla la pantalla sigue funcionando y el backend decide). */
  loadSupport(accountId: number): Observable<unknown> {
    this.ensureAccount(accountId);

    return forkJoin([
      this.accountsApi.listMembers(accountId).pipe(
        tap((members) => this.members.set(members)),
        catchError(() => of([] as AccountMemberResponseDto[]))
      )
    ]);
  }

  create(accountId: number, request: CreateAssetRequest): Observable<AssetResult> {
    return this.write(this.api.create(accountId, request), (result) => this.upsert(result.asset));
  }

  update(accountId: number, assetId: number, request: UpdateAssetRequest): Observable<AssetView> {
    return this.write(this.api.update(accountId, assetId, request), (result) => this.upsert(result.asset)).pipe(map((result) => result.asset));
  }

  upsert(asset: AssetView): void {
    this.assets.update((list) => (list.some((item) => item.id === asset.id) ? list.map((item) => (item.id === asset.id ? asset : item)) : [...list, asset]));
  }

  clear(): void {
    this.currentAccountId = null;
    this.assets.set([]);
    this.members.set([]);
    this.loadError.set(null);
  }

  private write<T>(request$: Observable<T>, onSuccess: (value: T) => void): Observable<T> {
    this.isSaving.set(true);

    return request$.pipe(
      tap(onSuccess),
      finalize(() => this.isSaving.set(false))
    );
  }

  private ensureAccount(accountId: number): void {
    if (this.currentAccountId !== null && this.currentAccountId !== accountId) {
      this.clear();
    }
    this.currentAccountId = accountId;
  }
}
