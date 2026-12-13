import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, forkJoin, of, tap, throwError } from 'rxjs';

import { AccountsApiService } from '../accounts/accounts-api.service';
import { AuthStore } from '../auth/auth.store';
import { LiquidityApiService } from '../liquidity/liquidity-api.service';
import { FinancialAccountView } from '../liquidity/liquidity.models';
import { AccountStore } from '../state/account.store';
import { AccountMemberResponseDto } from '../../shared/models';
import { FundsApiService } from './funds-api.service';
import { CreateFundRequest, FundEligibleTransfersView, FundListFilters, FundMovementView, FundSummaryView, FundView, UpdateFundRequest } from './funds.models';
import { FundActor, canCancelOrReplaceMovement, canCreateScope, canManageFund } from './funds.utils';

/**
 * EF-10: estado de la lista de fondos y permisos. Las escrituras relanzan el error original (cada componente lo traduce junto a su
 * formulario) y no reintentan: la clave de idempotencia la decide el componente. Un MEMBER no recibe fondos individuales ajenos.
 */
@Injectable({ providedIn: 'root' })
export class FundsStore {
  private readonly api = inject(FundsApiService);
  private readonly liquidityApi = inject(LiquidityApiService);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly authStore = inject(AuthStore);
  private currentAccountId: number | null = null;

  readonly funds = signal<FundView[]>([]);
  readonly summary = signal<FundSummaryView | null>(null);
  readonly members = signal<AccountMemberResponseDto[]>([]);
  readonly financialAccounts = signal<FinancialAccountView[]>([]);
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly loadError = signal<unknown>(null);
  /** Transferencias elegibles del último fondo consultado (con importe, referenciado y restante). */
  readonly eligibleTransfers = signal<FundEligibleTransfersView | null>(null);
  readonly eligibleLoading = signal(false);

  readonly isAdmin = computed(() => this.accountStore.selectedAccount()?.currentUserRole === 'ACCOUNT_ADMIN');
  readonly isActiveAccount = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  readonly archived = computed(() => this.accountStore.selectedAccountArchived());
  readonly participantId = computed(() => this.authStore.user()?.participantId ?? null);
  readonly actor = computed<FundActor>(() => ({ isAdmin: this.isAdmin(), active: this.isActiveAccount(), participantId: this.participantId() }));
  readonly canCreateFamily = computed(() => canCreateScope(this.actor(), 'FAMILY'));
  readonly canCreateIndividual = computed(() => canCreateScope(this.actor(), 'INDIVIDUAL'));
  readonly canCreateAny = computed(() => this.canCreateFamily() || this.canCreateIndividual());

  readonly participantNames = computed(() => new Map(this.members().map((member) => [member.participantId, member.displayName || member.email] as const)));
  readonly activeMembers = computed(() => this.members().filter((member) => member.status === 'ACTIVE'));
  /** Cuentas financieras líquidas activas que el usuario puede usar para retener un fondo: ADMIN todas; MEMBER solo las suyas. */
  readonly holdableAccounts = computed(() =>
    this.financialAccounts().filter(
      (account) => account.status === 'ACTIVE' && account.accountClass === 'LIQUID' && (this.isAdmin() || (account.ownerParticipantId != null && account.ownerParticipantId === this.participantId()))
    )
  );

  /** EF-11: tarjetas de crédito activas que el usuario puede elegir como destino de pago de un fondo: ADMIN todas; MEMBER solo las suyas. */
  readonly cardAccounts = computed(() =>
    this.financialAccounts().filter(
      (account) => account.status === 'ACTIVE' && account.kind === 'CREDIT_CARD' && (this.isAdmin() || (account.ownerParticipantId != null && account.ownerParticipantId === this.participantId()))
    )
  );

  canManage(fund: FundView): boolean {
    return canManageFund(this.actor(), fund);
  }

  canCancelOrReplace(fund: FundView, movement: FundMovementView): boolean {
    return canCancelOrReplaceMovement(this.actor(), fund, movement);
  }

  /** GET /funds/{id}/eligible-transfers; `replacingMovementId` excluye la referencia del aporte que se reemplaza. Un error deja la lista vacía y se relanza. */
  loadEligibleTransfers(accountId: number, fundId: number, replacingMovementId?: number | null): Observable<FundEligibleTransfersView> {
    this.eligibleLoading.set(true);

    return this.api.eligibleTransfers(accountId, fundId, replacingMovementId).pipe(
      tap((view) => this.eligibleTransfers.set(view)),
      catchError((error: unknown) => {
        this.eligibleTransfers.set(null);
        return throwError(() => error);
      }),
      finalize(() => this.eligibleLoading.set(false))
    );
  }

  participantName(id: number | null | undefined): string {
    return id == null ? 'Hogar' : this.participantNames().get(id) ?? `Participante ${id}`;
  }

  financialAccountName(id: number | null | undefined): string {
    return this.financialAccounts().find((account) => account.id === id)?.name ?? (id == null ? 'Sin cuenta' : `Cuenta financiera #${id}`);
  }

  financialAccountOwner(id: number): number | null | undefined {
    return this.financialAccounts().find((account) => account.id === id)?.ownerParticipantId;
  }

  load(accountId: number, filters: FundListFilters = {}): Observable<FundView[]> {
    this.ensureAccount(accountId);
    this.isLoading.set(true);
    this.loadError.set(null);

    return this.api.list(accountId, filters).pipe(
      tap((list) => this.funds.set(list)),
      catchError((error: unknown) => {
        this.funds.set([]);
        this.loadError.set(error);
        return throwError(() => error);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  loadSummary(accountId: number): Observable<FundSummaryView | null> {
    this.ensureAccount(accountId);

    return this.api.summary(accountId).pipe(
      tap((view) => this.summary.set(view)),
      catchError(() => {
        this.summary.set(null);
        return of(null);
      })
    );
  }

  /** Miembros y cuentas financieras (solo ayudas de selección; si fallan la pantalla sigue funcionando y el backend decide). */
  loadSupport(accountId: number): Observable<unknown> {
    this.ensureAccount(accountId);

    return forkJoin([
      this.accountsApi.listMembers(accountId).pipe(
        tap((members) => this.members.set(members)),
        catchError(() => of([] as AccountMemberResponseDto[]))
      ),
      this.liquidityApi.listFinancialAccounts(accountId).pipe(
        tap((list) => this.financialAccounts.set(list)),
        catchError(() => of([] as FinancialAccountView[]))
      )
    ]);
  }

  create(accountId: number, request: CreateFundRequest): Observable<FundView> {
    return this.write(this.api.create(accountId, request), (fund) => this.upsert(fund));
  }

  update(accountId: number, fundId: number, request: UpdateFundRequest): Observable<FundView> {
    return this.write(this.api.update(accountId, fundId, request), (fund) => this.upsert(fund));
  }

  upsert(fund: FundView): void {
    this.funds.update((list) => (list.some((item) => item.id === fund.id) ? list.map((item) => (item.id === fund.id ? fund : item)) : [...list, fund]));
  }

  clear(): void {
    this.currentAccountId = null;
    this.funds.set([]);
    this.summary.set(null);
    this.eligibleTransfers.set(null);
    this.members.set([]);
    this.financialAccounts.set([]);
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
