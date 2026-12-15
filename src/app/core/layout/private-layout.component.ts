import { Component, DestroyRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, take } from 'rxjs';

import { AuthService } from '../auth/auth.service';
import { AuthStore } from '../auth/auth.store';
import { isFlowsPath } from '../financial-flows/financial-flows.utils';
import { isCardsPath } from '../cards/cards-errors';
import { isAssetsPath } from '../assets/assets-errors';
import { isFundsPath } from '../funds/funds-errors';
import { isLiquidityPath } from '../liquidity/liquidity-errors';
import { enumLabel } from '../../shared/ui/enum-labels';
import { IconComponent } from '../../shared/ui/icon.component';
import { NAVIGATION_GROUPS, NavigationGroup, NavigationItem, activeGroupId, isItemActive, itemSegments } from './navigation';
import { resolveErrorMessage } from '../errors/error-messages';
import { AccountStore } from '../state/account.store';
import { GlobalErrorStore } from '../state/global-error.store';
import { ThemeService } from '../theme/theme.service';

const NAV_GROUPS_STORAGE_KEY = 'easyFinance.nav.openGroups';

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
  imports: [RouterLink, RouterOutlet, IconComponent],
  styleUrl: './private-layout.component.scss',
  template: `
    <div class="layout">
      @if (menuOpen()) {
        <div class="sidebar-backdrop" (click)="closeMenu()" aria-hidden="true"></div>
      }
      <aside id="main-sidebar" class="sidebar" [class.open]="menuOpen()" aria-label="Navegación principal">
        <a class="brand" routerLink="/app/accounts">
          <span class="brand-mark">EF</span>
          <span>Easy Finance</span>
        </a>

        <nav class="nav" aria-label="Secciones de Easy Finance">
          @for (group of navigationGroups; track group.id) {
            <section class="nav-group" [class.open]="isGroupOpen(group)">
              <button
                type="button"
                class="nav-group-toggle"
                [attr.aria-expanded]="isGroupOpen(group)"
                [attr.aria-controls]="'nav-group-' + group.id"
                [attr.aria-disabled]="isActiveGroup(group) ? 'true' : null"
                (click)="toggleGroup(group)"
              >
                <span>{{ group.label }}</span>
                <ef-icon name="chevron" class="nav-chevron" />
              </button>
              <div class="nav-group-items" [id]="'nav-group-' + group.id" [hidden]="!isGroupOpen(group)">
                  @for (item of group.items; track item.label) {
                    <a
                      [routerLink]="accountLink(item)"
                      [class.active]="isActive(item)"
                      [attr.aria-current]="isActive(item) ? 'page' : null"
                      [class.disabled]="item.segment && !accountStore.hasSelectedAccount()"
                      [attr.aria-disabled]="item.segment && !accountStore.hasSelectedAccount() ? 'true' : null"
                      [attr.title]="item.segment && !accountStore.hasSelectedAccount() ? 'Selecciona una cuenta primero' : null"
                      (click)="closeMenu()"
                    >
                      <ef-icon [name]="item.icon" />
                      <span>{{ item.label }}</span>
                    </a>
                  }
              </div>
            </section>
          }
        </nav>
      </aside>

      <div class="content">
        <header class="topbar">
          <button
            type="button"
            class="menu-toggle"
            aria-controls="main-sidebar"
            [attr.aria-expanded]="menuOpen()"
            aria-label="Abrir menú de navegación"
            (click)="toggleMenu()"
          >
            <ef-icon [name]="menuOpen() ? 'close' : 'menu'" />
            <span>Menú</span>
          </button>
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
            <a class="profile-link" routerLink="/app/profile">Mi perfil</a>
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

  /** Texto en español por código estable: la resolución vive en `core/errors/error-messages.ts` y la comparten todas las pantallas. */
  protected bannerMessage(error: { code: string; message: string; path?: string }): string {
    return resolveErrorMessage(error);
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

  protected readonly navigationGroups: readonly NavigationGroup[] = NAVIGATION_GROUPS;
  /** Aplanado de los grupos: se conserva para consumidores que solo necesitan la lista de entradas. */
  protected readonly navigation: NavigationItem[] = NAVIGATION_GROUPS.flatMap((group) => group.items);

  protected readonly menuOpen = signal(false);
  private readonly openGroups = signal<ReadonlySet<string>>(this.loadOpenGroups());
  private readonly activeGroup = computed(() => activeGroupId(this.currentUrl()));

  ngOnInit(): void {
    this.currentUrl.set(this.router.url);
    this.revealActiveGroup();
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
        this.revealActiveGroup();
        this.menuOpen.set(false);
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
    const segments = itemSegments(item);
    return accountId ? ['/app/accounts', String(accountId), ...segments] : ['/app/accounts'];
  }

  protected isActive(item: NavigationItem): boolean {
    return isItemActive(item, this.currentUrl());
  }

  protected isActiveGroup(group: NavigationGroup): boolean {
    return this.activeGroup() === group.id;
  }

  /** El grupo de la ruta activa permanece abierto; el resto lo decide la persona usuaria y se recuerda. */
  protected isGroupOpen(group: NavigationGroup): boolean {
    return this.isActiveGroup(group) || this.openGroups().has(group.id);
  }

  protected toggleGroup(group: NavigationGroup): void {
    if (this.isActiveGroup(group)) {
      return;
    }

    const next = new Set(this.openGroups());
    if (!next.delete(group.id)) {
      next.add(group.id);
    }
    this.persistOpenGroups(next);
  }

  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  /** Escape cierra el menú móvil esté donde esté el foco (botón del menú o enlaces del panel). */
  @HostListener('document:keydown.escape')
  protected closeMenu(): void {
    this.menuOpen.set(false);
  }

  private revealActiveGroup(): void {
    const id = this.activeGroup();
    if (id && !this.openGroups().has(id)) {
      this.persistOpenGroups(new Set(this.openGroups()).add(id));
    }
  }

  private persistOpenGroups(groups: Set<string>): void {
    this.openGroups.set(groups);
    try {
      globalThis.localStorage?.setItem(NAV_GROUPS_STORAGE_KEY, JSON.stringify([...groups]));
    } catch {
      // Sin almacenamiento disponible: el estado solo vive en memoria.
    }
  }

  private loadOpenGroups(): Set<string> {
    try {
      const stored = JSON.parse(globalThis.localStorage?.getItem(NAV_GROUPS_STORAGE_KEY) ?? 'null');
      if (Array.isArray(stored)) {
        return new Set(stored.filter((id): id is string => typeof id === 'string'));
      }
    } catch {
      // Valor corrupto: se usa el valor por defecto.
    }
    return new Set([NAVIGATION_GROUPS[0].id]);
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
