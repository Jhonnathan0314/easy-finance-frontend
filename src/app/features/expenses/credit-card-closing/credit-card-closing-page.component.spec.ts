import { DialogService } from '../../../shared/dialog/dialog.service';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CatalogsApiService } from '../../../core/catalogs/catalogs-api.service';
import { CreditCardClosingStore } from '../../../core/expenses/credit-card-closing.store';
import { AccountStore } from '../../../core/state/account.store';
import { CreditCardClosingPreviewResponseDto, CreditCardClosingResultResponseDto, PaymentMethodResponseDto } from '../../../shared/models';
import { CreditCardClosingPageComponent } from './credit-card-closing-page.component';

describe('CreditCardClosingPageComponent', () => {
  const creditCard: PaymentMethodResponseDto = {
    id: 5,
    accountId: 1,
    name: 'Visa',
    description: null,
    type: 'CREDIT_CARD',
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: ''
  };
  const preview: CreditCardClosingPreviewResponseDto = {
    paymentMethodId: 5,
    from: '2026-05-01',
    to: '2026-05-31',
    totalAmount: 35000,
    totalCount: 2,
    byCategory: [{ categoryId: 2, categoryName: 'Groceries', amount: 35000, count: 2 }],
    expenses: [
      { id: 11, categoryId: 2, description: 'Mercado', amount: 20000, expenseDate: '2026-05-02' },
      { id: 12, categoryId: 2, description: 'Tienda', amount: 15000, expenseDate: '2026-05-03' }
    ] as unknown as CreditCardClosingPreviewResponseDto['expenses']
  };
  const result: CreditCardClosingResultResponseDto = {
    paymentMethodId: 5,
    from: '2026-05-01',
    to: '2026-05-31',
    totalAmount: 35000,
    updatedCount: 2
  };

  function configure(
    options: {
      role?: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER';
      preview?: CreditCardClosingPreviewResponseDto | null;
      result?: CreditCardClosingResultResponseDto | null;
      error?: { code: string; message: string } | null;
      paymentMethodId?: number | null;
    } = {}
  ) {
    const account = {
      id: 1,
      name: 'Casa',
      description: null,
      status: 'ACTIVE',
      currentUserRole: options.role ?? 'ACCOUNT_ADMIN',
      createdAt: '',
      updatedAt: ''
    };

    TestBed.configureTestingModule({
      imports: [CreditCardClosingPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(options.paymentMethodId ? { paymentMethodId: String(options.paymentMethodId) } : {}) } }
        },
        {
          provide: AccountStore,
          useValue: {
            selectedAccountId: signal(1),
            selectedAccount: signal(account)
          }
        },
        {
          provide: CatalogsApiService,
          useValue: {
            listPaymentMethods: jasmine.createSpy('listPaymentMethods').and.returnValue(
              of({ content: [creditCard], page: 0, size: 100, totalElements: 1, totalPages: 1 })
            ),
            listCategories: jasmine.createSpy('listCategories').and.returnValue(
              of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 })
            )
          }
        },
        {
          provide: CreditCardClosingStore,
          useValue: {
            preview: signal(options.preview ?? null),
            result: signal(options.result ?? null),
            isLoadingPreview: signal(false),
            isConfirming: signal(false),
            error: signal(options.error ?? null),
            calculate: jasmine.createSpy('calculate').and.returnValue(of(preview)),
            confirm: jasmine.createSpy('confirm').and.returnValue(of(result)),
            reset: jasmine.createSpy('reset')
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(CreditCardClosingPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => TestBed.resetTestingModule());

  function findButton(fixture: ComponentFixture<CreditCardClosingPageComponent>, label: string): HTMLButtonElement | undefined {
    const root = fixture.nativeElement as HTMLElement;

    return Array.from(root.querySelectorAll('button')).find((button) => button.textContent?.includes(label));
  }

  it('shows the EF-11 closing warnings of the preview and the result in Spanish without changing the closing', () => {
    const withWarning = configure({ preview: { ...preview, warnings: ['CLOSING_OVERLAPS_STATEMENT'] } });
    const previewWarning = (withWarning.nativeElement as HTMLElement).querySelector('[data-testid="closing-warning-CLOSING_OVERLAPS_STATEMENT"]');
    expect(previewWarning?.textContent).toContain('extracto declarado');
    expect(previewWarning?.textContent).toContain('no crea pagos');
    TestBed.resetTestingModule();
    const done = configure({ result: { ...result, warnings: ['CLOSING_OVERLAPS_STATEMENT'] } });
    expect((done.nativeElement as HTMLElement).querySelector('[data-testid="closing-result-warnings"]')).not.toBeNull();
    TestBed.resetTestingModule();
    const none = configure({ result });
    expect((none.nativeElement as HTMLElement).querySelector('[data-testid="closing-result-warnings"]')).toBeNull();
  });

  it('loads active credit cards on init', () => {
    const fixture = configure();
    const component = fixture.componentInstance;

    expect(component.creditCards()).toEqual([creditCard]);
  });

  it('preselects the requested card from the direct-access query parameter', () => {
    const fixture = configure({ paymentMethodId: 5 });

    expect(fixture.componentInstance.filterForm.controls.paymentMethodId.value).toBe(5);
    expect((fixture.nativeElement as HTMLElement).querySelector('#credit-card-closing-form')).not.toBeNull();
  });

  it('shows a warning instead of the form for non-admin users', () => {
    const fixture = configure({ role: 'ACCOUNT_MEMBER' });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Solo un administrador de la cuenta puede hacer el cierre de tarjeta.');
    expect(fixture.componentInstance.filterForm).toBeTruthy();
  });

  it('does not calculate when the filter form is invalid', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(CreditCardClosingStore);

    component.filterForm.patchValue({ paymentMethodId: 0, from: '', to: '' });
    component.calculate();

    expect(store.calculate).not.toHaveBeenCalled();
  });

  it('calculates the preview when the form is valid', () => {
    const fixture = configure();
    const component = fixture.componentInstance;
    const store = TestBed.inject(CreditCardClosingStore);

    component.filterForm.patchValue({ paymentMethodId: 5, from: '2026-05-01', to: '2026-05-31' });
    component.calculate();

    expect(store.calculate).toHaveBeenCalledWith(1, 5, '2026-05-01', '2026-05-31', [], 'PAID');
  });

  it('renders the category breakdown and total when a preview is available', () => {
    const fixture = configure({ preview });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Groceries');
    expect(findButton(fixture, 'Marcar como pagado')).toBeTruthy();
  });

  it('confirms the closing after user confirmation', async () => {
    const fixture = configure({ preview });
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    const component = fixture.componentInstance;
    const store = TestBed.inject(CreditCardClosingStore);

    component.confirmClosing(preview.paymentMethodId, preview.from, preview.to);

    await new Promise((resolve) => setTimeout(resolve));
    expect(store.confirm).toHaveBeenCalledWith(1, 5, '2026-05-01', '2026-05-31', [], 'PAID', [11, 12]);
  });

  it('only confirms the selected expenses and recalculates the totals', async () => {
    const fixture = configure({ preview });
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    const component = fixture.componentInstance;
    const store = TestBed.inject(CreditCardClosingStore);

    component.toggleExpense(12);
    component.confirmClosing(preview.paymentMethodId, preview.from, preview.to);

    await new Promise((resolve) => setTimeout(resolve));
    expect(component.selectedTotal()).toBe(20000);
    expect(component.selectedByCategory()).toEqual([{ categoryId: 2, categoryName: 'Groceries', amount: 20000, count: 1 }]);
    expect(store.confirm).toHaveBeenCalledWith(1, 5, '2026-05-01', '2026-05-31', [], 'PAID', [11]);
  });

  it('does not confirm the closing when the user cancels the dialog', async () => {
    const fixture = configure({ preview });
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(false);
    const component = fixture.componentInstance;
    const store = TestBed.inject(CreditCardClosingStore);

    component.confirmClosing(preview.paymentMethodId, preview.from, preview.to);

    await new Promise((resolve) => setTimeout(resolve));
    expect(store.confirm).not.toHaveBeenCalled();
  });

  it('shows the result summary after a successful closing', () => {
    const fixture = configure({ result });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('2');
    expect(findButton(fixture, 'Hacer otro cierre')).toBeTruthy();
  });
});
