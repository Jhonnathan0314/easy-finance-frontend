import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, take } from 'rxjs';

import { AuthService } from '../auth/auth.service';
import { AuthStore } from '../auth/auth.store';
import { GENERAL_DEBT_MESSAGES, GENERIC_ERROR_MESSAGE, interestOnlyMessage } from '../../features/debts/interest-only/interest-only-errors';
import { flowsMessage, isFlowsPath } from '../financial-flows/financial-flows.utils';
import { RECORD_REFERENCED_BY_CARD_MESSAGE, cardMessage, isCardsPath } from '../cards/cards-errors';
import { assetMessage, assetReferenceMessage, isAssetsPath } from '../assets/assets-errors';
import { isFundsPath, fundMessage, fundReferenceMessage } from '../funds/funds-errors';
import { isLiquidityPath, liquidityMessage } from '../liquidity/liquidity-errors';
import { receivableMessage } from '../../features/receivables/receivable-errors';
import { reconciliationMessage } from '../../features/debts/reconciliation/reconciliation-messages';
import { enumLabel } from '../../shared/ui/enum-labels';
import { AccountStore } from '../state/account.store';
import { GlobalErrorStore } from '../state/global-error.store';
import { ThemeService } from '../theme/theme.service';

interface NavigationItem {
  label: string;
  segment: string | string[] | null;
}

function isDebtsRoute(url: string): boolean {
  return /\/debts(\/|\?|#|$)/.test(url);
}

/**
 * Los errores de las operaciones de deudas se muestran una sola vez, en la página de Deudas (panel con role="alert" o
 * mensaje junto al formulario). La comprobación de posibles duplicados es una ayuda opcional sin mensaje propio, así que
 * se queda en el aviso global.
 */
export function isHandledByDebtsPage(errorPath: string | undefined, url: string): boolean {
  const path = errorPath ?? '';

  return /\/debts(\/|\?|$)/.test(path) && !path.includes('/duplicate-check') && isDebtsRoute(url);
}

/** EF-06: los errores de Por cobrar se muestran junto a la acción en su propia página, no en el aviso global. */
export function isHandledByReceivablesPage(errorPath: string | undefined, url: string): boolean {
  return /\/(receivables|counterparties)(\/|\?|$)/.test(errorPath ?? '') && /\/receivables(\/|\?|#|$)/.test(url);
}

/** EF-08: los errores de Liquidez se muestran junto a la acción en su propia página, no en el aviso global. */
export function isHandledByLiquidityPage(errorPath: string | undefined, url: string): boolean {
  return isLiquidityPath(errorPath) && /\/liquidity(\/|\?|#|$)/.test(url);
}

/** EF-10: los errores de Fondos se muestran junto a la acción en su propia pantalla (el indicador de gastos maneja los suyos). */
export function isHandledByFundsPage(errorPath: string | undefined, url: string): boolean {
  return isFundsPath(errorPath) && (/\/fund-coverage(\/|\?|$)/.test(errorPath ?? '') || /\/funds(\/|\?|#|$)/.test(url) || /\/expenses(\/|\?|#|$)/.test(url));
}

/** EF-12: los errores de Activos y Patrimonio se muestran junto a la acción en su propia pantalla. */
export function isHandledByAssetsPage(errorPath: string | undefined, url: string): boolean {
  return isAssetsPath(errorPath) && /\/(assets|net-worth)(\/|\?|#|$)/.test(url);
}

/** EF-11: los errores de Tarjetas se muestran junto a la acción en su propia pantalla. */
export function isHandledByCardsPage(errorPath: string | undefined, url: string): boolean {
  return isCardsPath(errorPath) && /\/cards(\/|\?|#|$)/.test(url);
}

/** EF-09: los errores de Flujos financieros se muestran en su propia pantalla, no en el aviso global. */
export function isHandledByFlowsPage(errorPath: string | undefined, url: string): boolean {
  return isFlowsPath(errorPath) && /\/financial-flows(\/|\?|#|$)/.test(url);
}

@Component({
  selector: 'ef-private-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  styleUrl: './private-layout.component.scss',
  template: `
    <div class="layout">
      <aside class="sidebar" aria-label="Navegacion principal">
        <a class="brand" routerLink="/app/accounts">
          <span class="brand-mark">EF</span>
          <span>Easy Finance</span>
        </a>

        <nav class="nav">
          @for (item of navigation; track item.label) {
            <a
              [routerLink]="accountLink(item)"
              routerLinkActive="active"
              [class.disabled]="item.segment && !accountStore.hasSelectedAccount()"
              [routerLinkActiveOptions]="{ exact: item.segment === null }"
            >
              {{ item.label }}
            </a>
          }
        </nav>
      </aside>

      <div class="content">
        <header class="topbar">
          <div class="account-context">
            @if (accountStore.selectedAccount(); as account) {
              <span>Cuenta</span>
              <strong class="account-name">{{ account.name }}</strong>
              <span class="account-role">{{ enumLabel(account.currentUserRole) }}</span>
            } @else {
              <span>Cuenta</span>
              <strong class="account-name">Sin seleccionar</strong>
            }
            <button type="button" class="secondary-action" (click)="goToAccounts()">Cambiar de cuenta</button>
          </div>

          <div class="user-context">
            <span>{{ authStore.user()?.fullName ?? authStore.user()?.email }}</span>
            <a routerLink="/app/profile">Mi perfil</a>
            <button type="button" (click)="themeService.toggle()">
              {{ themeService.theme() === 'dark' ? 'Modo claro' : 'Modo oscuro' }}
            </button>
            <button type="button" (click)="logout()">Salir</button>
          </div>
        </header>

        @if (bannerError(); as error) {
          <section class="error-banner" role="alert">
            <strong class="error-text">{{ bannerMessage(error) }}</strong>
            <small class="error-ref">Código de referencia: {{ error.code }}</small>
            @if (error.correlationId) {
              <small>ID de correlación: {{ error.correlationId }}</small>
            }
            <button type="button" (click)="errorStore.clear()">Cerrar</button>
          </section>
        }

        @if (!accountStore.hasSelectedAccount()) {
          <section class="account-banner">
            Selecciona o crea una cuenta para comenzar a registrar movimientos.
          </section>
        }

        @if (accountStore.selectedAccountArchived()) {
          <section class="account-banner archived">
            Esta cuenta esta archivada. Las operaciones de escritura se bloquearan en las siguientes fases.
          </section>
        }

        <main class="main">
          <router-outlet />
        </main>
      </div>
    </div>
  `
})
export class PrivateLayoutComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  protected readonly accountStore = inject(AccountStore);
  protected readonly errorStore = inject(GlobalErrorStore);

  /** Texto en español por código estable (EF-03 / EF-05); en Deudas un código desconocido muestra un texto genérico, no el inglés del servidor. */
  protected bannerMessage(error: { code: string; message: string; path?: string }): string {
    return (
      (isCardsPath(error.path) ? cardMessage(error.code) : null) ??
      (isAssetsPath(error.path) ? assetMessage(error.code) : null) ??
      assetReferenceMessage(error.code) ??
      (isFundsPath(error.path) ? fundMessage(error.code) : null) ??
      fundReferenceMessage(error.code) ??
      (error.code === 'RECORD_REFERENCED_BY_CARD' ? RECORD_REFERENCED_BY_CARD_MESSAGE : null) ??
      (isFlowsPath(error.path) ? flowsMessage(error.code) : null) ??
      (isLiquidityPath(error.path) ? liquidityMessage(error.code) : null) ??
      (/\/(receivables|counterparties)(\/|\?|$)/.test(error.path ?? '') ? receivableMessage(error.code) : null) ??
      interestOnlyMessage(error.code) ??
      reconciliationMessage(error.code) ??
      (error.path?.includes('/debts') ? GENERAL_DEBT_MESSAGES[error.code] : undefined) ??
      (error.path?.includes('/debts') ? GENERIC_ERROR_MESSAGE : error.message)
    );
  }
  protected readonly themeService = inject(ThemeService);

  /** Ruta actual: la página de Deudas muestra sus propios errores junto a la acción, así que el aviso global no los repite. */
  private readonly currentUrl = signal('');

  protected readonly bannerError = computed(() => {
    const error = this.errorStore.error();

    return error && !isHandledByDebtsPage(error.path, this.currentUrl()) && !isHandledByReceivablesPage(error.path, this.currentUrl()) && !isHandledByLiquidityPage(error.path, this.currentUrl()) && !isHandledByFlowsPage(error.path, this.currentUrl()) && !isHandledByFundsPage(error.path, this.currentUrl()) && !isHandledByCardsPage(error.path, this.currentUrl()) && !isHandledByAssetsPage(error.path, this.currentUrl()) ? error : null;
  });
  protected readonly enumLabel = enumLabel;
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly navigation: NavigationItem[] = [
    { label: 'Cuentas', segment: null },
    { label: 'Acciones rápidas', segment: 'quick-actions' },
    { label: 'Dashboard', segment: 'dashboard' },
    { label: 'Consulta financiera', segment: 'analytics' },
    { label: 'Gastos', segment: 'expenses' },
    { label: 'Deudas', segment: 'debts' },
    { label: 'Por cobrar', segment: 'receivables' },
    { label: 'Liquidez', segment: 'liquidity' },
    { label: 'Tarjetas', segment: 'cards' },
    { label: 'Fondos', segment: 'funds' },
    { label: 'Metas de ahorro', segment: ['funds', 'goals'] },
    { label: 'Proyectos', segment: 'projects' },
    { label: 'Alertas', segment: 'alerts' },
    { label: 'Activos', segment: 'assets' },
    { label: 'Patrimonio', segment: 'net-worth' },
    { label: 'Flujos financieros', segment: 'financial-flows' },
    { label: 'Presupuestos', segment: 'budgets' },
    { label: 'Ingresos', segment: 'income' },
    { label: 'Catalogos', segment: 'catalogs' },
    { label: 'Importaciones', segment: 'imports' },
    { label: 'Exportaciones', segment: 'exports' }
    ,{ label: 'Auditoría', segment: 'audit' }
  ];

  ngOnInit(): void {
    this.currentUrl.set(this.router.url);
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
        // Un error de Deudas ya mostrado (o descartado) en su página no debe reaparecer como aviso global en otra pantalla.
        const error = this.errorStore.error();
        if (error && isHandledByDebtsPage(error.path, '/debts') && !isDebtsRoute(event.urlAfterRedirects)) {
          this.errorStore.clear();
        }
      });
    this.accountStore.loadAccounts().pipe(take(1)).subscribe({ error: () => undefined });
  }

  accountLink(item: NavigationItem): string[] {
    if (!item.segment) {
      return ['/app/accounts'];
    }

    const accountId = this.accountStore.selectedAccountId();
    const segments = Array.isArray(item.segment) ? item.segment : [item.segment];
    return accountId ? ['/app/accounts', String(accountId), ...segments] : ['/app/accounts'];
  }

  goToAccounts(): void {
    void this.router.navigate(['/app/accounts']);
  }

  logout(): void {
    this.authService.logout();
    this.accountStore.clear();
    void this.router.navigate(['/login']);
  }
}
