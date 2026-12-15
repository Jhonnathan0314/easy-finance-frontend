import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AuthService } from '../auth/auth.service';
import { AuthStore } from '../auth/auth.store';
import { AccountStore } from '../state/account.store';
import { GlobalErrorStore } from '../state/global-error.store';
import { PrivateLayoutComponent, isHandledByCardsPage } from './private-layout.component';

describe('PrivateLayoutComponent', () => {
  let fixture: ComponentFixture<PrivateLayoutComponent>;
  let accountStore: {
    accounts: ReturnType<typeof signal>;
    selectedAccount: ReturnType<typeof signal>;
    selectedAccountId: ReturnType<typeof signal>;
    hasSelectedAccount: ReturnType<typeof signal>;
    selectedAccountArchived: ReturnType<typeof signal>;
    loadAccounts: jasmine.Spy;
    clear: jasmine.Spy;
    clearSelectedAccount: jasmine.Spy;
    selectAccount: jasmine.Spy;
  };
  let router: Router;

  beforeEach(async () => {
    localStorage.removeItem('easyFinance.theme');
    const selectedAccount = {
      id: 1,
      name: 'Casa',
      description: null,
      status: 'ACTIVE',
      currentUserRole: 'ACCOUNT_ADMIN',
      createdAt: '',
      updatedAt: ''
    };
    const secondAccount = {
      ...selectedAccount,
      id: 2,
      name: 'Empresa'
    };
    const selectedAccountSignal = signal<typeof selectedAccount | null>(selectedAccount);
    const selectedAccountIdSignal = signal<number | null>(1);
    const hasSelectedAccountSignal = signal(true);

    accountStore = {
      accounts: signal([selectedAccount, secondAccount]),
      selectedAccount: selectedAccountSignal,
      selectedAccountId: selectedAccountIdSignal,
      hasSelectedAccount: hasSelectedAccountSignal,
      selectedAccountArchived: signal(false),
      loadAccounts: jasmine.createSpy('loadAccounts').and.returnValue(of([selectedAccount, secondAccount])),
      clear: jasmine.createSpy('clear'),
      clearSelectedAccount: jasmine.createSpy('clearSelectedAccount').and.callFake(() => {
        selectedAccountSignal.set(null);
        selectedAccountIdSignal.set(null);
        hasSelectedAccountSignal.set(false);
      }),
      selectAccount: jasmine.createSpy('selectAccount').and.callFake((account) => {
        selectedAccountSignal.set(account);
        selectedAccountIdSignal.set(account.id);
        hasSelectedAccountSignal.set(true);
      })
    };

    await TestBed.configureTestingModule({
      imports: [PrivateLayoutComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { logout: jasmine.createSpy('logout') } },
        { provide: AuthStore, useValue: { user: signal({ fullName: 'Demo User', email: 'demo@example.com' }) } },
        { provide: GlobalErrorStore, useValue: { error: signal(null), clear: jasmine.createSpy('clear') } },
        {
          provide: AccountStore,
          useValue: accountStore
        }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(PrivateLayoutComponent);
    fixture.detectChanges();
  });

  describe('global error banner (Spanish by stable code)', () => {
    const banner = (error: { code: string; message: string; path: string }) =>
      (fixture.componentInstance as unknown as { bannerMessage(e: typeof error): string }).bannerMessage(error);

    it('translates EF-05 and general debt codes and never shows the English text for unknown debt codes', () => {
      expect(banner({ code: 'CAPITAL_MOVEMENT_DEBT_PAID', message: 'English', path: '/api/v1/accounts/1/debts/5/capital-movements' })).toContain('liquidada');
      expect(banner({ code: 'DEBT_PAYMENT_EXCEEDS_REMAINING_BALANCE', message: 'English', path: '/api/v1/accounts/1/debts/5/payments' })).toBe('El pago supera el saldo pendiente.');
      expect(banner({ code: 'NEW_UNKNOWN', message: 'English', path: '/api/v1/accounts/1/debts' })).toContain('No se pudo completar');
      expect(banner({ code: 'NEW_UNKNOWN', message: 'Texto del servidor', path: '/api/v1/accounts/1/expenses' })).toBe('Texto del servidor');
    });
  });

  it('shows the selected account and role', () => {
    const text = fixture.nativeElement.textContent;

    expect(text).toContain('Casa');
    expect(text).toContain('Administrador');
  });

  it('does not render the topbar account select', () => {
    const select = fixture.nativeElement.querySelector('select');

    expect(select).toBeNull();
  });

  it('renders the change account button', () => {
    const text = fixture.nativeElement.textContent;

    expect(text).toContain('Cambiar de cuenta');
  });

  it('shows a link to the profile page next to the user name', () => {
    const link = fixture.nativeElement.querySelector('.user-context a') as HTMLAnchorElement;

    expect(link.textContent).toContain('Mi perfil');
    expect(link.getAttribute('href')).toBe('/app/profile');
  });

  it('keeps the summary in navigation and hides Analytics placeholder link', () => {
    const text = fixture.nativeElement.textContent;

    expect(text).toContain('Resumen general');
    expect(text).toContain('Consulta financiera');
  });

  it('shows the Consulta financiera menu entry at the account-scoped analytics route', () => {
    const link = (Array.from(fixture.nativeElement.querySelectorAll('nav a')) as HTMLAnchorElement[]).find((item) => item.textContent?.trim() === 'Consulta financiera');

    expect(link).toBeDefined();
    expect(link?.getAttribute('href')).toBe('/app/accounts/1/analytics');
  });

  it('shows the Cuentas financieras menu entry pointing at the selected account liquidity page', () => {
    const link = (Array.from(fixture.nativeElement.querySelectorAll('nav a')) as HTMLAnchorElement[]).find((item) => item.textContent?.trim() === 'Cuentas financieras');

    expect(link).toBeDefined();
    expect(link?.getAttribute('href')).toBe('/app/accounts/1/liquidity');
  });

  it('EF-11: shows the Tarjetas menu entry pointing at the selected account cards page', () => {
    const link = (Array.from(fixture.nativeElement.querySelectorAll('nav a')) as HTMLAnchorElement[]).find((item) => item.textContent?.trim() === 'Tarjetas de crédito');

    expect(link).toBeDefined();
    expect(link?.getAttribute('href')).toBe('/app/accounts/1/cards');
  });

  it('EF-11: card errors are handled in their own page and translated in the global banner', () => {
    expect(isHandledByCardsPage('/api/v1/accounts/1/card-accounts/13/statements', '/app/accounts/1/cards/13')).toBeTrue();
    expect(isHandledByCardsPage('/api/v1/accounts/1/card-accounts/13/statements', '/app/accounts/1/expenses')).toBeFalse();
    const banner = (error: { code: string; message: string; path: string }) => (fixture.componentInstance as unknown as { bannerMessage(e: typeof error): string }).bannerMessage(error);
    expect(banner({ code: 'CARD_ACCOUNT_NOT_ALLOWED', message: 'English', path: '/api/v1/accounts/1/card-accounts/13/movements' })).toContain('titular de la tarjeta');
    expect(banner({ code: 'RECORD_REFERENCED_BY_CARD', message: 'English', path: '/api/v1/accounts/1/expenses/5' })).toContain('movimiento de tarjeta');
  });

  it('shows the Fondos menu entry pointing at the selected account funds page', () => {
    const link = (Array.from(fixture.nativeElement.querySelectorAll('nav a')) as HTMLAnchorElement[]).find((item) => item.textContent?.trim() === 'Fondos');

    expect(link).toBeDefined();
    expect(link?.getAttribute('href')).toBe('/app/accounts/1/funds');
  });

  it('shows the Metas de ahorro menu entry with separate Fondos child segments', () => {
    const link = (Array.from(fixture.nativeElement.querySelectorAll('nav a')) as HTMLAnchorElement[]).find((item) => item.textContent?.trim() === 'Metas de ahorro');

    expect(link).toBeDefined();
    expect(link?.getAttribute('href')).toBe('/app/accounts/1/funds/goals');
  });

  it('shows the Activos and Patrimonio menu entries pointing at the selected account', () => {
    const links = Array.from(fixture.nativeElement.querySelectorAll('nav a')) as HTMLAnchorElement[];

    expect(links.find((item) => item.textContent?.trim() === 'Activos')?.getAttribute('href')).toBe('/app/accounts/1/assets');
    expect(links.find((item) => item.textContent?.trim() === 'Patrimonio neto')?.getAttribute('href')).toBe('/app/accounts/1/net-worth');
  });

  it('translates EF-12 errors in the global banner (record referenced by an asset)', () => {
    const banner = (error: { code: string; message: string; path: string }) => (fixture.componentInstance as unknown as { bannerMessage(e: typeof error): string }).bannerMessage(error);

    expect(banner({ code: 'RECORD_REFERENCED_BY_ASSET', message: 'English', path: '/api/v1/accounts/1/incomes/5' })).toContain('activo');
    expect(banner({ code: 'ASSET_HAS_ACTIVE_DISPOSAL', message: 'English', path: '/api/v1/accounts/1/assets/3/valuations/2/cancel' })).toContain('venta vigente');
  });

  it('shows the Flujos financieros menu entry pointing at the selected account financial-flows page', () => {
    const link = (Array.from(fixture.nativeElement.querySelectorAll('nav a')) as HTMLAnchorElement[]).find((item) => item.textContent?.trim() === 'Flujos financieros');

    expect(link).toBeDefined();
    expect(link?.getAttribute('href')).toBe('/app/accounts/1/financial-flows');
  });

  it('navigates to accounts when clicking change account', () => {
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    const button = buttons.find(
      (item): item is HTMLButtonElement => item.textContent?.trim() === 'Cambiar de cuenta'
    );

    button?.click();

    expect(accountStore.selectAccount).not.toHaveBeenCalled();
    expect(accountStore.clearSelectedAccount).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/app/accounts']);
  });

  it('shows a theme toggle button next to the user context', () => {
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('.user-context button')) as HTMLButtonElement[];
    const themeButton = buttons.find((button) => button.textContent?.includes('Modo'));

    expect(themeButton).toBeDefined();
  });

  it('toggles the theme and updates the document attribute when clicking the button', () => {
    const findThemeButton = () =>
      (Array.from(fixture.nativeElement.querySelectorAll('.user-context button')) as HTMLButtonElement[]).find((button) =>
        button.textContent?.includes('Modo')
      );

    const initialLabel = findThemeButton()?.textContent?.trim();

    findThemeButton()?.click();
    fixture.detectChanges();

    expect(document.documentElement.getAttribute('data-theme')).toBe(initialLabel === 'Modo oscuro' ? 'dark' : 'light');
    expect(findThemeButton()?.textContent?.trim()).not.toBe(initialLabel);
  });

  it('groups the menu, keeps the active group open and lets other groups collapse', () => {
    (fixture.componentInstance as unknown as { currentUrl: { set(url: string): void } }).currentUrl.set('/app/accounts/1/forecasts');
    fixture.detectChanges();
    const toggles = Array.from(fixture.nativeElement.querySelectorAll('.nav-group-toggle')) as HTMLButtonElement[];
    const analysis = toggles.find((item) => item.textContent?.includes('Análisis y avisos'))!;
    const daily = toggles.find((item) => item.textContent?.includes('Día a día'))!;

    expect(analysis.getAttribute('aria-expanded')).toBe('true');
    expect(daily.getAttribute('aria-expanded')).toBe('false');
    expect((fixture.nativeElement.querySelector('#nav-group-dia-a-dia') as HTMLElement).hidden).toBeTrue();
    analysis.click();
    fixture.detectChanges();
    expect(analysis.getAttribute('aria-expanded')).toBe('true');
    daily.click();
    fixture.detectChanges();
    expect(daily.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('a[aria-current="page"]')?.textContent?.trim()).toBe('Proyecciones financieras');
  });

  it('toggles the mobile menu and closes it with Escape', () => {
    const toggle = fixture.nativeElement.querySelector('.menu-toggle') as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#main-sidebar').classList.contains('open')).toBeTrue();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#main-sidebar').classList.contains('open')).toBeFalse();
  });
});
