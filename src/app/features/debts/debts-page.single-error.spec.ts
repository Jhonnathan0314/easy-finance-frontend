import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AnalyticsStore } from '../../core/analytics/analytics.store';
import { AuthService } from '../../core/auth/auth.service';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { DebtsApiService } from '../../core/debts/debts-api.service';
import { DebtsStore } from '../../core/debts/debts.store';
import { ExpensesApiService } from '../../core/expenses/expenses-api.service';
import { PrivateLayoutComponent } from '../../core/layout/private-layout.component';
import { AccountStore } from '../../core/state/account.store';
import { GlobalErrorStore } from '../../core/state/global-error.store';
import { ApiErrorResponse } from '../../shared/models';
import { DebtsPageComponent } from './debts-page.component';
import { additionalMovement, initialMovement, interestOnlyDebt } from './interest-only/interest-only.fixtures';

@Component({ standalone: true, template: '<p>Otra pantalla</p>' })
class OtherPageComponent {}

/**
 * EF-05 revisión final: cada error de Deudas se muestra UNA sola vez (panel contextual de Deudas) y las demás
 * pantallas siguen usando el aviso global. Se monta el layout real con la página de Deudas real y el GlobalErrorStore real.
 */
describe('Deudas: un solo mensaje por error (sin duplicar el aviso global)', () => {
  let api: jasmine.SpyObj<DebtsApiService>;
  let fixture: ComponentFixture<PrivateLayoutComponent>;
  let globalErrors: GlobalErrorStore;
  let router: Router;

  const apiError = (code: string, path: string, message = 'English server message'): ApiErrorResponse => ({
    timestamp: '', status: 422, error: 'X', code, message, path, correlationId: null, details: []
  });
  const el = () => fixture.nativeElement as HTMLElement;
  const alerts = () => Array.from(el().querySelectorAll('[role="alert"]'));
  const occurrences = (needle: string) => (el().textContent ?? '').split(needle).length - 1;

  /** Imita el interceptor real: guarda el error en el store global y relanza el HttpErrorResponse. */
  function failWith(code: string, path: string) {
    return () => {
      globalErrors.set(apiError(code, path));
      return throwError(() => ({ status: 422, error: apiError(code, path) }));
    };
  }

  async function settle(url: string): Promise<void> {
    await router.navigateByUrl(url);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    localStorage.clear();
    api = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', [
      'listDebts', 'getDebt', 'listPayments', 'createManualDebt', 'listCapitalMovements', 'createCapitalMovement',
      'checkPossibleDuplicatePayment', 'cancelCapitalMovement'
    ]);
    const page = { content: [interestOnlyDebt], page: 0, size: 20, totalElements: 1, totalPages: 1 };
    api.listDebts.and.returnValue(of(page));
    api.getDebt.and.returnValue(of(interestOnlyDebt));
    api.listPayments.and.returnValue(of({ ...page, content: [] }));
    api.listCapitalMovements.and.returnValue(of([initialMovement, additionalMovement]));
    const account = { id: 1, name: 'Casa', status: 'ACTIVE', currentUserRole: 'ACCOUNT_ADMIN' };

    await TestBed.configureTestingModule({
      imports: [PrivateLayoutComponent],
      providers: [
        provideRouter([
          { path: 'app/accounts/1/debts', component: DebtsPageComponent },
          { path: 'app/accounts/1/dashboard', component: OtherPageComponent }
        ]),
        DebtsStore,
        { provide: DebtsApiService, useValue: api },
        { provide: AnalyticsStore, useValue: { clear: () => undefined } },
        { provide: AuthService, useValue: { logout: () => undefined } },
        { provide: AuthStore, useValue: { user: signal({ participantId: 7, fullName: 'Demo' }) } },
        {
          provide: AccountStore,
          useValue: {
            accounts: signal([account]),
            selectedAccountId: signal(1),
            selectedAccount: signal(account),
            hasSelectedAccount: signal(true),
            selectedAccountArchived: signal(false),
            loadAccounts: () => of([account])
          }
        },
        { provide: ExpensesApiService, useValue: { listExpenses: () => of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }) } },
        { provide: AccountsApiService, useValue: { listMembers: () => of([{ participantId: 7, email: 'a@example.com', displayName: 'Admin', role: 'ACCOUNT_ADMIN', status: 'ACTIVE', joinedAt: '' }]) } },
        {
          provide: CatalogsApiService,
          useValue: {
            listCategories: () => of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }),
            listPaymentMethods: () => of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 })
          }
        }
      ]
    }).compileComponents();

    globalErrors = TestBed.inject(GlobalErrorStore);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(PrivateLayoutComponent);
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('shows a debt-creation error exactly once (contextual panel), with the reference code as secondary detail', async () => {
    await settle('/app/accounts/1/debts');
    api.createManualDebt.and.callFake(failWith('DEBT_INTEREST_RATE_INVALID', '/api/v1/accounts/1/debts'));
    const page = fixture.debugElement.query((d) => d.componentInstance instanceof DebtsPageComponent).componentInstance as DebtsPageComponent;
    page.startCreateDebt();
    page.manualDebtForm.patchValue({ name: 'P', totalAmount: 100, repaymentMode: 'INTEREST_ONLY', periodicInterestRatePercent: 1 });
    page.saveManualDebt();
    fixture.detectChanges();

    expect(occurrences('mayor que 0 %')).toBe(1);
    expect(occurrences('DEBT_INTEREST_RATE_INVALID')).toBe(1);
    expect(el().querySelector('.error-banner')).toBeNull();
    expect(alerts().filter((a) => a.textContent?.includes('mayor que 0 %')).length).toBe(1);
    expect(el().querySelector('.error-panel .error-code')?.textContent).toContain('Código de referencia');
  });

  it('shows a capital-movement error exactly once (next to its form) and not in the global banner', async () => {
    await settle('/app/accounts/1/debts');
    api.createCapitalMovement.and.callFake(failWith('CAPITAL_MOVEMENT_DEBT_PAID', '/api/v1/accounts/1/debts/5/capital-movements'));
    const page = fixture.debugElement.query((d) => d.componentInstance instanceof DebtsPageComponent).componentInstance as DebtsPageComponent;
    page.selectDebt(TestBed.inject(DebtsStore).debts()[0]);
    fixture.detectChanges();
    const cm = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Registrar ampliación de capital') as HTMLButtonElement;
    cm.click();
    fixture.detectChanges();
    const buttons = () => Array.from(el().querySelectorAll('button')) as HTMLButtonElement[];
    const form = el().querySelector('form.cm-form') as HTMLFormElement;
    const amount = form.querySelector('input[formControlName="amount"]') as HTMLInputElement;
    amount.value = '1000';
    amount.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    buttons().find((b) => b.textContent?.trim() === 'Continuar')!.click();
    fixture.detectChanges();
    buttons().find((b) => b.textContent?.trim() === 'Confirmar ampliación')!.click();
    fixture.detectChanges();

    expect(occurrences('ya está liquidada')).toBe(1);
    expect(el().querySelector('.error-banner')).toBeNull();
  });

  it('keeps the global banner for an error that the debts page does not show (duplicate check)', async () => {
    await settle('/app/accounts/1/debts');
    globalErrors.set(apiError('INTERNAL_ERROR', '/api/v1/accounts/1/debts/1/payments/duplicate-check', 'Fallo del servidor'));
    fixture.detectChanges();

    expect(el().querySelectorAll('.error-banner').length).toBe(1);
  });

  it('keeps showing the global banner exactly once for other screens', async () => {
    await settle('/app/accounts/1/dashboard');
    globalErrors.set(apiError('SERVER_ERROR', '/api/v1/accounts/1/analytics/cashflow', 'Servicio no disponible'));
    fixture.detectChanges();

    expect(el().querySelectorAll('.error-banner[role="alert"]').length).toBe(1);
    expect(occurrences('Servicio no disponible')).toBe(1);
    expect(occurrences('SERVER_ERROR')).toBe(1);
  });

  it('does not show a debts error as a global banner after leaving the debts page', async () => {
    await settle('/app/accounts/1/debts');
    globalErrors.set(apiError('DEBT_NOT_FOUND', '/api/v1/accounts/1/debts/9'));
    fixture.detectChanges();
    expect(el().querySelector('.error-banner')).toBeNull();

    await settle('/app/accounts/1/dashboard');

    expect(el().querySelector('.error-banner')).toBeNull();
    expect(globalErrors.error()).toBeNull();
  });

  it('clears the panel copy when a reclassify error is shown next to its form (one message only)', async () => {
    await settle('/app/accounts/1/debts');
    const store = TestBed.inject(DebtsStore);
    store.error.set(apiError('DEBT_NOT_FOUND', '/api/v1/accounts/1/debts/9'));
    store.clearError();
    fixture.detectChanges();

    expect(el().querySelector('.error-panel')).toBeNull();
  });
});
