import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { FinancialAccountDetailComponent } from './financial-account-detail.component';
import { balanceView, bank, card, liquidityProviders } from './liquidity.fixtures';

describe('FinancialAccountDetailComponent (EF-08)', () => {
  let fixture: ComponentFixture<FinancialAccountDetailComponent>;
  const q = (testid: string) => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;

  function setup(account = bank, balance = balanceView, balanceError?: unknown, role: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER' = 'ACCOUNT_ADMIN') {
    const ctx = liquidityProviders({ role });
    ctx.api.getFinancialAccount.and.returnValue(of(account));
    ctx.api.getBalance.and.returnValue(balanceError ? throwError(() => balanceError) : of(balance));
    TestBed.configureTestingModule({
      imports: [FinancialAccountDetailComponent],
      providers: [provideRouter([]), ...ctx.providers, { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => String(account.id) } } } }]
    });
    fixture = TestBed.createComponent(FinancialAccountDetailComponent);
    fixture.detectChanges();
    return ctx.api;
  }

  it('renders the computed balance, breakdown with loans/money lent/collections and COMPLETE coverage without a data warning', () => {
    setup();
    expect(q('balance-computed')?.textContent).toContain('1.350.000');
    expect(q('balance-loan-proceeds')?.textContent).toContain('2.000.000');
    expect(q('balance-money-lent')?.textContent).toContain('300.000');
    expect(q('balance-collections')?.textContent).toContain('120.000');
    expect(q('warning-coverage-complete')).not.toBeNull();
    expect(q('warning-coverage-partial')).toBeNull();
    expect(q('warning-structural')).toBeNull();
    expect(q('warning-data')).toBeNull();
    expect(q('opening-balance')).not.toBeNull();
    // Simplificación: el detalle ya no incluye el libro; la conciliación se abre bajo demanda.
    expect(q('ledger')).toBeNull();
    expect(q('compare-bank')).not.toBeNull();
    expect(q('reconciliation')).toBeNull();
  });

  it('shows the data warning separately when movements are unassigned', () => {
    setup(bank, { ...balanceView, unassigned: { count: 4, amount: -80_000, inflows: 0, outflows: -80_000 }, dataWarnings: [{ code: 'UNASSIGNED_MOVEMENTS' }], completeness: 'PARTIAL', limitations: [{ code: 'UNASSIGNED_MOVEMENTS', details: { count: 4, net: -80_000 } }] });
    expect(q('warning-data')?.textContent).toContain('4 movimientos sin cuenta asignada');
    expect(q('warning-coverage-partial')?.textContent).toContain('no se puede declarar completo');
    expect(q('limitation-UNASSIGNED_MOVEMENTS')?.textContent).toContain('4 movimientos');
  });

  it('shows the not-initialized state and keeps the opening form available', () => {
    setup(bank, { ...balanceView, status: 'NOT_INITIALIZED', computedBalance: null, openingAmount: null, balanceDate: null });
    expect(q('opening-missing')).not.toBeNull();
    expect(q('balance-computed')).toBeNull();
  });

  it('cards show debt, charges and payments and no reconciliation', () => {
    setup(card, { ...balanceView, financialAccountId: 13, kind: 'CREDIT_CARD', accountClass: 'LIABILITY', charges: 300_000, payments: 100_000, computedBalance: 500_000 });
    expect(q('balance-panel')?.textContent).toContain('Deuda calculada');
    expect(q('balance-panel')?.textContent).toContain('Compras con la tarjeta');
    expect(q('reconciliation')).toBeNull();
    expect(q('no-reconciliation')).not.toBeNull();
  });

  it('translates balance errors (ASOF_BEFORE_OPENING)', () => {
    setup(bank, balanceView, { status: 422, error: { code: 'ASOF_BEFORE_OPENING', message: 'English' } });
    expect(q('balance-error')?.textContent).toContain('anterior al saldo de apertura');
  });

  it('does not load a ledger or show a pending-ledger panel when the account has no opening; the opening form stays available', () => {
    const api = setup(bank, { ...balanceView, status: 'NOT_INITIALIZED', computedBalance: null, openingAmount: null, balanceDate: null });
    expect(api.getMovements).not.toHaveBeenCalled();
    expect(q('ledger')).toBeNull();
    expect(q('ledger-pending')).toBeNull();
    expect(q('opening-missing')).not.toBeNull();
  });

  it('shows the computed balance after the opening is registered, still without requesting a ledger', () => {
    const api = setup(bank, { ...balanceView, status: 'NOT_INITIALIZED', computedBalance: null, openingAmount: null, balanceDate: null });
    api.getBalance.and.returnValue(of(balanceView));
    fixture.componentInstance.onOpeningSaved();
    fixture.detectChanges();
    expect(api.getMovements).not.toHaveBeenCalled();
    expect(q('balance-computed')?.textContent).toContain('1.350.000');
  });
});
