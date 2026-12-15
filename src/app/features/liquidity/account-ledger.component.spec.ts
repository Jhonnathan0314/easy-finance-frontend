import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AccountLedgerComponent } from './account-ledger.component';
import { liquidityProviders } from './liquidity.fixtures';

describe('AccountLedgerComponent (EF-08)', () => {
  let fixture: ComponentFixture<AccountLedgerComponent>;
  const q = (testid: string) => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;
  const page = (n: number, totalPages = 2) => ({
    financialAccountId: 11,
    balanceDate: '2026-12-14',
    openingAmount: 1_000_000,
    content: [
      { date: '2026-12-16', sourceType: 'EXPENSE', sourceId: 1, description: 'Mercado', signedAmount: -20_000, runningBalance: 980_000, paymentMethodId: 101 },
      { date: '2026-12-17', sourceType: 'TRANSFER_IN', sourceId: 2, description: null, signedAmount: 100_000, runningBalance: 1_080_000, paymentMethodId: null }
    ],
    page: n,
    size: 50,
    totalElements: 80,
    totalPages
  });

  function setup(unassigned: { count: number; amount: number } | null = null) {
    const ctx = liquidityProviders();
    ctx.api.getMovements.and.returnValue(of(page(0)));
    TestBed.configureTestingModule({ imports: [AccountLedgerComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(AccountLedgerComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('financialAccountId', 11);
    fixture.componentRef.setInput('unassigned', unassigned);
    fixture.detectChanges();
    return ctx.api;
  }

  it('shows opening, running balance and source type labels', () => {
    setup();
    const text = q('ledger')?.textContent ?? '';
    expect(text).toContain('Apertura al cierre del 14/12/2026');
    expect(text).toContain('Gasto');
    expect(text).toContain('Transferencia recibida');
    expect(text).toContain('980.000');
  });

  it('paginates and applies the date range', () => {
    const api = setup();
    api.getMovements.and.returnValue(of(page(1)));
    fixture.componentInstance.from.set('2026-12-15');
    (q('ledger-next') as HTMLButtonElement).click();
    expect(api.getMovements.calls.mostRecent().args[2]).toEqual({ from: '2026-12-15', to: null, page: 1, size: 50 });
    fixture.detectChanges();
    expect((q('ledger-next') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('shows the unassigned bucket with a data-quality link and keeps it out of the table', () => {
    setup({ count: 2, amount: -5000 });
    expect(q('ledger-unassigned')?.textContent).toContain('2 movimientos sin cuenta asignada');
    expect(q('ledger-unassigned')?.querySelector('a')).not.toBeNull();
  });

  it('shows Spanish errors', () => {
    const api = setup();
    api.getMovements.and.returnValue(throwError(() => ({ status: 404, error: { code: 'FINANCIAL_ACCOUNT_NOT_FOUND' } })));
    fixture.componentInstance.load(0);
    fixture.detectChanges();
    expect(q('ledger-error')?.textContent).toContain('no existe');
  });
});
