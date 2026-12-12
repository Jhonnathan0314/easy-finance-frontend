import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, forkJoin, map, of, tap, throwError } from 'rxjs';

import { AccountsApiService } from '../accounts/accounts-api.service';
import { AuthStore } from '../auth/auth.store';
import { CatalogsApiService } from '../catalogs/catalogs-api.service';
import { AccountStore } from '../state/account.store';
import { AccountMemberResponseDto, PaymentMethodResponseDto } from '../../shared/models';
import { LiquidityApiService } from './liquidity-api.service';
import {
  CreateFinancialAccountRequest,
  DataQualityView,
  FinancialAccountView,
  LiquidityQuery,
  LinkView,
  LiquidityView,
  UpdateFinancialAccountRequest
} from './liquidity.models';
import { canTransferBetween, isLiquidKind, resolveLinkedAccountId, todayBogota } from './liquidity.utils';

/**
 * EF-08: estado compartido de liquidez. Los métodos de escritura relanzan el error original (cada componente lo traduce
 * junto a su formulario) y NO reintentan por su cuenta: la clave de idempotencia la decide el componente.
 */
@Injectable({ providedIn: 'root' })
export class LiquidityStore {
  private readonly api = inject(LiquidityApiService);
  private readonly catalogs = inject(CatalogsApiService);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly authStore = inject(AuthStore);
  private currentAccountId: number | null = null;

  readonly financialAccounts = signal<FinancialAccountView[]>([]);
  readonly members = signal<AccountMemberResponseDto[]>([]);
  readonly paymentMethods = signal<PaymentMethodResponseDto[]>([]);
  readonly liquidity = signal<LiquidityView | null>(null);
  readonly dataQuality = signal<DataQualityView | null>(null);
  /** EF-09: historial de vínculos medio de pago → cuenta financiera, solo para avisar a un MEMBER (el 403 del backend sigue siendo la protección). */
  readonly methodLinks = signal<Record<number, LinkView[]>>({});
  private methodAccessKey = '';
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly loadError = signal<unknown>(null);

  readonly isAdmin = computed(() => this.accountStore.selectedAccount()?.currentUserRole === 'ACCOUNT_ADMIN');
  readonly isActiveAccount = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  /** Alta/edición de cuentas, vínculos, aperturas y conciliaciones: solo ADMIN de una cuenta ACTIVA. */
  readonly canWrite = computed(() => this.isAdmin() && this.isActiveAccount());
  /** Transferencias: ADMIN cualquier par; MEMBER solo entre cuentas propias (se valida con `canTransfer`). */
  readonly canCreateTransfers = computed(() => this.isActiveAccount());
  readonly currentParticipantId = computed(() => this.authStore.user()?.participantId ?? null);

  readonly participantNames = computed(() => new Map(this.members().map((member) => [member.participantId, member.displayName || member.email] as const)));
  readonly activeMembers = computed(() => this.members().filter((member) => member.status === 'ACTIVE'));
  readonly activeFinancialAccounts = computed(() => this.financialAccounts().filter((account) => account.status === 'ACTIVE'));
  readonly activeLiquidAccounts = computed(() => this.activeFinancialAccounts().filter((account) => isLiquidKind(account.kind)));

  /** Destino de ingresos: ADMIN todas las líquidas activas; MEMBER solo las líquidas activas de las que es titular (no hogar ni ajenas). */
  readonly incomeDestinationAccounts = computed(() =>
    this.activeLiquidAccounts().filter((account) => this.isAdmin() || (account.ownerParticipantId != null && account.ownerParticipantId === this.currentParticipantId()))
  );

  /**
   * EF-09 (D4): un MEMBER solo mueve cuentas financieras propias. `true` si el medio resuelve (vínculo vigente a la fecha) a una cuenta
   * ajena o sin titular. Medio sin cuenta vinculada, ADMIN o información aún no cargada: `false` (el backend decide con 403).
   */
  isMethodForeign(methodId: number | null | undefined, date?: string | null): boolean {
    if (this.isAdmin() || !methodId) {
      return false;
    }
    const history = this.methodLinks()[methodId];
    if (!history) {
      return false;
    }
    const accountId = resolveLinkedAccountId(history, date || todayBogota());
    if (accountId === null) {
      return false;
    }
    const account = this.accountById(accountId);
    if (!account) {
      return false;
    }

    return account.ownerParticipantId == null || account.ownerParticipantId !== this.currentParticipantId();
  }

  /** Carga cuentas financieras y vínculos de los medios dados (solo MEMBER; no repite si ya se cargó lo mismo). */
  loadMethodAccess(accountId: number, methodIds: readonly number[]): void {
    if (this.isAdmin() || !methodIds.length) {
      return;
    }
    const key = `${accountId}:${[...methodIds].sort((a, b) => a - b).join(',')}`;
    if (key === this.methodAccessKey) {
      return;
    }
    this.ensureAccount(accountId);
    this.methodAccessKey = key;
    this.api.listFinancialAccounts(accountId).pipe(catchError(() => of([] as FinancialAccountView[]))).subscribe((list) => {
      if (list.length) {
        this.financialAccounts.set(list);
      }
    });
    forkJoin(methodIds.map((id) => this.api.getPaymentMethodLinkHistory(accountId, id).pipe(catchError(() => of(null as LinkView[] | null)))))
      .subscribe((all) => {
        this.methodLinks.set(Object.fromEntries(methodIds.flatMap((id, index) => (all[index] ? [[id, all[index] as LinkView[]]] : []))));
      });
  }

  /** Cuentas que el usuario puede usar en una transferencia (MEMBER: solo las propias). */
  readonly transferableAccounts = computed(() => {
    const role = this.accountStore.selectedAccount()?.currentUserRole;
    const participantId = this.currentParticipantId();

    return this.activeFinancialAccounts().filter((account) => canTransferBetween(role, participantId, account, account));
  });

  canTransfer(from: FinancialAccountView | null, to: FinancialAccountView | null): boolean {
    return this.canCreateTransfers() && canTransferBetween(this.accountStore.selectedAccount()?.currentUserRole, this.currentParticipantId(), from, to);
  }

  accountById(id: number | null | undefined): FinancialAccountView | null {
    return this.financialAccounts().find((account) => account.id === id) ?? null;
  }

  accountName(id: number | null | undefined): string {
    return this.accountById(id)?.name ?? (id == null ? 'Sin cuenta' : `Cuenta #${id}`);
  }

  loadFinancialAccounts(accountId: number): Observable<FinancialAccountView[]> {
    this.ensureAccount(accountId);
    this.isLoading.set(true);
    this.loadError.set(null);

    return this.api.listFinancialAccounts(accountId).pipe(
      tap((list) => this.financialAccounts.set(list)),
      catchError((error: unknown) => this.failLoad(error)),
      finalize(() => this.isLoading.set(false))
    );
  }

  loadMembers(accountId: number): Observable<AccountMemberResponseDto[]> {
    this.ensureAccount(accountId);

    return this.accountsApi.listMembers(accountId).pipe(
      tap((members) => this.members.set(members)),
      catchError(() => {
        this.members.set([]);
        return of([] as AccountMemberResponseDto[]);
      })
    );
  }

  loadPaymentMethods(accountId: number): Observable<PaymentMethodResponseDto[]> {
    this.ensureAccount(accountId);

    return this.catalogs.listPaymentMethods(accountId, { status: 'ACTIVE', size: 100, sort: 'name,asc' }).pipe(
      map((page) => page.content),
      tap((list) => this.paymentMethods.set(list)),
      catchError((error: unknown) => this.failLoad(error))
    );
  }

  loadLiquidity(accountId: number, query: LiquidityQuery): Observable<LiquidityView> {
    this.ensureAccount(accountId);
    this.isLoading.set(true);
    this.loadError.set(null);
    this.liquidity.set(null);

    return this.api.getLiquidity(accountId, query).pipe(
      tap((view) => this.liquidity.set(view)),
      catchError((error: unknown) => this.failLoad(error)),
      finalize(() => this.isLoading.set(false))
    );
  }

  loadDataQuality(accountId: number, asOf?: string | null): Observable<DataQualityView> {
    this.ensureAccount(accountId);
    this.isLoading.set(true);
    this.loadError.set(null);
    this.dataQuality.set(null);

    return this.api.getDataQuality(accountId, asOf).pipe(
      tap((view) => this.dataQuality.set(view)),
      catchError((error: unknown) => this.failLoad(error)),
      finalize(() => this.isLoading.set(false))
    );
  }

  createFinancialAccount(accountId: number, request: CreateFinancialAccountRequest): Observable<FinancialAccountView> {
    return this.write(this.api.createFinancialAccount(accountId, request), (created) => this.financialAccounts.update((list) => [...list, created]));
  }

  updateFinancialAccount(accountId: number, id: number, request: UpdateFinancialAccountRequest): Observable<FinancialAccountView> {
    return this.write(this.api.updateFinancialAccount(accountId, id, request), (updated) =>
      this.financialAccounts.update((list) => list.map((account) => (account.id === updated.id ? updated : account)))
    );
  }

  clear(): void {
    this.currentAccountId = null;
    this.financialAccounts.set([]);
    this.members.set([]);
    this.paymentMethods.set([]);
    this.methodLinks.set({});
    this.methodAccessKey = '';
    this.liquidity.set(null);
    this.dataQuality.set(null);
    this.loadError.set(null);
  }

  private write<T>(request$: Observable<T>, onSuccess: (value: T) => void): Observable<T> {
    this.isSaving.set(true);

    return request$.pipe(
      tap(onSuccess),
      catchError((error: unknown) => throwError(() => error)),
      finalize(() => this.isSaving.set(false))
    );
  }

  private failLoad(error: unknown): Observable<never> {
    this.loadError.set(error);
    return throwError(() => error);
  }

  private ensureAccount(accountId: number): void {
    if (this.currentAccountId !== null && this.currentAccountId !== accountId) {
      this.clear();
    }
    this.currentAccountId = accountId;
  }
}
