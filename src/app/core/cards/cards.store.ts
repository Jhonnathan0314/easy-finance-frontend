import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, forkJoin, of, tap, throwError } from 'rxjs';

import { AccountsApiService } from '../accounts/accounts-api.service';
import { AuthStore } from '../auth/auth.store';
import { LiquidityApiService } from '../liquidity/liquidity-api.service';
import { FinancialAccountView } from '../liquidity/liquidity.models';
import { AccountStore } from '../state/account.store';
import { AccountMemberResponseDto } from '../../shared/models';
import { CardsApiService } from './cards-api.service';
import { CardsOverviewView } from './cards.models';
import { canWriteCard } from './cards.utils';

/**
 * EF-11: estado de la vista general de tarjetas y permisos. Lectura para todos los miembros activos; escritura ADMIN o MEMBER titular de
 * la tarjeta con la cuenta activa (el 403 `CARD_ACCOUNT_NOT_ALLOWED` del backend sigue siendo la protección real).
 */
@Injectable({ providedIn: 'root' })
export class CardsStore {
  private readonly api = inject(CardsApiService);
  private readonly liquidityApi = inject(LiquidityApiService);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly accountStore = inject(AccountStore);
  private readonly authStore = inject(AuthStore);
  private currentAccountId: number | null = null;

  readonly overview = signal<CardsOverviewView | null>(null);
  readonly members = signal<AccountMemberResponseDto[]>([]);
  readonly financialAccounts = signal<FinancialAccountView[]>([]);
  readonly isLoading = signal(false);
  readonly loadError = signal<unknown>(null);

  readonly isAdmin = computed(() => this.accountStore.selectedAccount()?.currentUserRole === 'ACCOUNT_ADMIN');
  readonly isActiveAccount = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  readonly archived = computed(() => this.accountStore.selectedAccountArchived());
  readonly participantId = computed(() => this.authStore.user()?.participantId ?? null);
  readonly cards = computed(() => this.overview()?.cards ?? []);
  readonly cardAccounts = computed(() => this.financialAccounts().filter((account) => account.kind === 'CREDIT_CARD'));
  readonly participantNames = computed(() => new Map(this.members().map((member) => [member.participantId, member.displayName || member.email] as const)));

  /** ADMIN o MEMBER titular de esa tarjeta, con la cuenta activa. Una tarjeta ajena para un MEMBER es solo lectura. */
  canWrite(card: { ownerParticipantId?: number | null } | null | undefined): boolean {
    return canWriteCard({ isAdmin: this.isAdmin(), active: this.isActiveAccount(), participantId: this.participantId() }, card);
  }

  ownerName(id: number | null | undefined): string {
    return id == null ? 'Hogar (compartida)' : this.participantNames().get(id) ?? `Participante ${id}`;
  }

  loadOverview(accountId: number): Observable<CardsOverviewView> {
    this.ensureAccount(accountId);
    this.isLoading.set(true);
    this.loadError.set(null);

    return this.api.overview(accountId).pipe(
      tap((view) => this.overview.set(view)),
      catchError((error: unknown) => {
        this.overview.set(null);
        this.loadError.set(error);
        return throwError(() => error);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /** Miembros y cuentas financieras: ayudas de selección y titularidad; si fallan, la pantalla sigue y el backend decide. */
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

  clear(): void {
    this.currentAccountId = null;
    this.overview.set(null);
    this.members.set([]);
    this.financialAccounts.set([]);
    this.loadError.set(null);
  }

  private ensureAccount(accountId: number): void {
    if (this.currentAccountId !== null && this.currentAccountId !== accountId) {
      this.clear();
    }
    this.currentAccountId = accountId;
  }
}
