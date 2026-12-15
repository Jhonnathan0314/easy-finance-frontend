import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { cardLiabilityBasisLabel } from '../../core/cards/cards.utils';
import { LiquidityApiService } from '../../core/liquidity/liquidity-api.service';
import { liquidityErrorMessage } from '../../core/liquidity/liquidity-errors';
import { BalanceView, FinancialAccountView } from '../../core/liquidity/liquidity.models';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { copText, kindLabel, ownerLabel, todayBogota } from '../../core/liquidity/liquidity.utils';
import { AccountStore } from '../../core/state/account.store';
import { AccountLedgerComponent } from './account-ledger.component';
import { LIQUIDITY_STYLES } from './liquidity-styles';
import { LiquidityWarningsComponent } from './liquidity-warnings.component';
import { OpeningBalanceFormComponent } from './opening-balance-form.component';
import { ReconciliationComponent } from './reconciliation.component';
import { DateEsPipe } from '../../shared/format/format.pipes';

/** EF-08: vista de una cuenta financiera: saldo calculado, apertura, libro de movimientos y conciliación. */
@Component({
  selector: 'ef-financial-account-detail',
  standalone: true,
  imports: [DateEsPipe, RouterLink, LiquidityWarningsComponent, OpeningBalanceFormComponent, AccountLedgerComponent, ReconciliationComponent],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="page-shell" aria-labelledby="fad-title" data-testid="account-detail">
      <a routerLink=".." class="meta">← Cuentas financieras</a>
      @if (accountError(); as text) {
        <p class="error" role="alert" data-testid="detail-error">{{ text }}</p>
      } @else if (account(); as fa) {
        <header>
          <h1 id="fad-title" class="page-title">{{ fa.name }}</h1>
          <p class="page-subtitle">{{ kind(fa.kind) }} · {{ owner(fa.ownerParticipantId) }} · <span class="badge" [class.muted]="fa.status !== 'ACTIVE'">{{ fa.status === 'ACTIVE' ? 'Activa' : 'Inactiva' }}</span></p>
        </header>

        <section class="panel stack" aria-labelledby="bal-title" data-testid="balance-panel">
          <h2 id="bal-title">{{ fa.accountClass === 'LIABILITY' ? 'Deuda calculada' : 'Saldo calculado' }}</h2>
          <div class="toolbar">
            <label class="field"><span>Al cierre de</span><input type="date" data-testid="detail-asof" [value]="asOf()" [max]="today" (change)="asOf.set($any($event.target).value)"></label>
            <button type="button" class="button btn-info" data-testid="detail-load" (click)="loadBalance()">Consultar</button>
          </div>
          @if (balanceError(); as text) {
            <p class="error" role="alert" data-testid="balance-error">{{ text }}</p>
          } @else if (balance(); as b) {
            @if (b.status === 'NOT_INITIALIZED') {
              <p class="notice" data-testid="not-initialized">Cuenta no inicializada: registra su saldo de apertura para calcular el saldo.</p>
            } @else {
              <dl class="summary">
                <div class="figure"><dt>{{ fa.accountClass === 'LIABILITY' ? 'Deuda' : 'Saldo' }} al {{ b.asOf }}</dt><dd data-testid="balance-computed" [class.neg]="(b.computedBalance ?? 0) < 0">{{ money(b.computedBalance) }}</dd></div>
                <div class="figure"><dt>Apertura (cierre del {{ b.balanceDate | dateEs }})</dt><dd>{{ money(b.openingAmount) }}</dd></div>
                @if (fa.accountClass === 'LIABILITY') {
                  <div class="figure"><dt>Compras con la tarjeta</dt><dd>{{ money(b.charges) }}</dd></div>
                  <div class="figure"><dt>Pagos de tarjeta</dt><dd>{{ money(b.payments) }}</dd></div>
                } @else {
                  <div class="figure"><dt>Entradas (ingresos)</dt><dd>{{ money(b.inflows) }}</dd></div>
                  <div class="figure"><dt>Préstamos recibidos</dt><dd data-testid="balance-loan-proceeds">{{ money(b.loanProceeds) }}</dd></div>
                  <div class="figure"><dt>Dinero prestado</dt><dd data-testid="balance-money-lent">{{ money(b.moneyLent) }}</dd></div>
                  <div class="figure"><dt>Cobros recibidos</dt><dd data-testid="balance-collections">{{ money(b.collections) }}</dd></div>
                  <div class="figure"><dt>Salidas (gastos y pagos)</dt><dd>{{ money(b.outflows) }}</dd></div>
                  <div class="figure"><dt>Transferencias recibidas</dt><dd>{{ money(b.transfersIn) }}</dd></div>
                  <div class="figure"><dt>Transferencias enviadas</dt><dd>{{ money(b.transfersOut) }}</dd></div>
                }
              </dl>
              <p class="hint">Solo se computan movimientos posteriores a la fecha de apertura.</p>
              @if (fa.accountClass === 'LIABILITY') {
                @if (basisLabel(b.cardLiabilityBasis); as basis) { <p class="hint" data-testid="balance-card-basis">{{ basis }}.</p> }
                <a [routerLink]="['/app/accounts', accountId(), 'cards', fa.id]" data-testid="balance-card-link">Ver cupo, cortes y extractos en Tarjetas</a>
              }
            }
            <ef-liquidity-warnings
              [completeness]="b.completeness"
              [structuralWarnings]="b.structuralWarnings"
              [dataWarnings]="b.dataWarnings"
              [unassigned]="b.unassigned"
              [limitations]="b.limitations" />
          } @else {
            <p class="meta" role="status">Cargando saldo…</p>
          }
        </section>

        <ef-opening-balance-form [accountId]="accountId()" [account]="fa" [opening]="openingInfo()" (saved)="onOpeningSaved()" />
        @if (initialized() === true) {
          <ef-account-ledger [accountId]="accountId()" [financialAccountId]="fa.id" [refreshKey]="refreshKey()" [unassigned]="balance()?.unassigned ?? null" />
        } @else if (initialized() === false) {
          <section class="panel stack" aria-labelledby="ledger-pending-title" data-testid="ledger-pending">
            <h2 id="ledger-pending-title">Movimientos</h2>
            <p class="notice"><strong>Pendiente de inicialización.</strong> El libro está vacío porque la cuenta aún no tiene saldo de apertura: solo se listan movimientos posteriores a esa fecha.</p>
            @if (store.canWrite()) {
              <button type="button" class="button btn-success" data-testid="opening-cta" (click)="focusOpening()">Registrar saldo de apertura</button>
            } @else {
              <p class="hint">Pide al administrador que registre el saldo de apertura.</p>
            }
          </section>
        }
        @if (fa.accountClass === 'LIQUID') {
          <ef-reconciliation [accountId]="accountId()" [financialAccountId]="fa.id" [refreshKey]="refreshKey()" />
        } @else {
          <p class="info" data-testid="no-reconciliation">La conciliación aplica a cuentas de efectivo, banco o billetera. La deuda de la tarjeta se revisa con el extracto de la tarjeta.</p>
        }
      } @else {
        <p class="meta" role="status">Cargando cuenta…</p>
      }
    </section>
  `
})
export class FinancialAccountDetailComponent {
  private readonly api = inject(LiquidityApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly accountStore = inject(AccountStore);
  protected readonly store = inject(LiquidityStore);

  readonly today = todayBogota();
  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly account = signal<FinancialAccountView | null>(null);
  readonly accountError = signal<string | null>(null);
  readonly balance = signal<BalanceView | null>(null);
  readonly balanceError = signal<string | null>(null);
  readonly asOf = signal(this.today);
  readonly refreshKey = signal(0);
  /** `true` con apertura registrada, `false` sin apertura (no se pide el libro), `null` aún se desconoce. */
  readonly initialized = signal<boolean | null>(null);
  readonly openingInfo = computed(() => {
    const b = this.balance();

    return b ? { balanceDate: b.balanceDate, amount: b.openingAmount } : null;
  });

  protected readonly money = copText;
  protected readonly kind = kindLabel;
  protected readonly basisLabel = cardLiabilityBasisLabel;

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => this.loadAll(id));
      }
    });
  }

  owner(id: number | null): string {
    return ownerLabel(id, this.store.participantNames());
  }

  loadBalance(): void {
    const fa = this.account();
    if (!fa) {
      return;
    }
    this.balanceError.set(null);
    this.api.getBalance(this.accountId(), fa.id, this.asOf() || null).pipe(take(1)).subscribe({
      next: (balance) => {
        this.balance.set(balance);
        // El libro no depende de `asOf`: NOT_YET_OPEN (fecha anterior a la apertura) sí tiene apertura; solo NOT_INITIALIZED no.
        this.initialized.set(balance.status !== 'NOT_INITIALIZED');
      },
      error: (error: unknown) => {
        this.balance.set(null);
        const code = (error as { error?: { code?: string } } | null)?.error?.code;
        if (code === 'FINANCIAL_ACCOUNT_NOT_INITIALIZED') {
          this.initialized.set(false);
        } else if (code === 'ASOF_BEFORE_OPENING') {
          this.initialized.set(true);
        }
        this.balanceError.set(liquidityErrorMessage(error));
      }
    });
  }

  focusOpening(): void {
    document.querySelector<HTMLElement>('[data-testid="opening-date"]')?.focus();
  }

  onOpeningSaved(): void {
    this.refreshKey.update((value) => value + 1);
    this.loadBalance();
  }

  private loadAll(accountId: number): void {
    const id = Number(this.route.snapshot.paramMap.get('financialAccountId'));
    this.store.loadMembers(accountId).pipe(take(1)).subscribe();
    this.accountError.set(null);
    this.api.getFinancialAccount(accountId, id).pipe(take(1)).subscribe({
      next: (fa) => {
        this.account.set(fa);
        this.loadBalance();
      },
      error: (error: unknown) => this.accountError.set(liquidityErrorMessage(error))
    });
  }
}
