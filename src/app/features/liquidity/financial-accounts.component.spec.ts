import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { LinkView } from '../../core/liquidity/liquidity.models';
import { FinancialAccountsComponent, currentLink } from './financial-accounts.component';
import { bank, cash, liquidityProviders } from './liquidity.fixtures';

describe('FinancialAccountsComponent (EF-08)', () => {
  let fixture: ComponentFixture<FinancialAccountsComponent>;
  const q = (testid: string) => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;

  function setup(options: Parameters<typeof liquidityProviders>[0] = {}, history: LinkView[] = [{ id: 1, financialAccountId: 11, effectiveFrom: '2026-12-15', effectiveTo: null, status: 'ACTIVE', backdated: false, createdAt: '' }]) {
    const ctx = liquidityProviders(options);
    ctx.api.getPaymentMethodLinkHistory.and.returnValue(of(history));
    TestBed.configureTestingModule({ imports: [FinancialAccountsComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(FinancialAccountsComponent);
    fixture.detectChanges();
    return ctx.api;
  }

  it('ADMIN sees creation, edit, inactivate and link controls', () => {
    setup();
    expect(q('new-account')).not.toBeNull();
    expect(q('fa-edit-11')).not.toBeNull();
    expect(q('fa-toggle-11')?.textContent).toContain('Inactivar');
    expect(q('link-save-101')).not.toBeNull();
    expect(q('read-only-notice')).toBeNull();
  });

  it('MEMBER is read-only: no write controls, explanatory notice, still sees data', () => {
    setup({ role: 'ACCOUNT_MEMBER' });
    expect(q('new-account')).toBeNull();
    expect(q('fa-edit-11')).toBeNull();
    expect(q('fa-toggle-11')).toBeNull();
    expect(q('link-save-101')).toBeNull();
    expect(q('link-select-101')).toBeNull();
    expect(q('read-only-notice')?.textContent).toContain('administrador');
    expect(q('fa-row-11')).not.toBeNull();
    expect(q('link-current-101')?.textContent).toContain('Bancolombia');
  });

  it('shows the link notice: effective from today, no reinterpretation, previous movements unassigned', () => {
    setup();
    const notice = q('link-notice')?.textContent ?? '';
    expect(notice).toContain('desde hoy');
    expect(notice).toContain('no reinterpreta movimientos anteriores');
    expect(notice).toContain('sin asignar');
  });

  it('shows «Sin vincular» when the method has no open link and lists compatible accounts only', () => {
    setup({}, []);
    expect(q('link-current-101')?.textContent).toContain('Sin vincular');
    const options = Array.from((q('link-select-101') as HTMLSelectElement).options).map((o) => o.textContent?.trim());
    expect(options).toContain('Bancolombia');
    expect(options).not.toContain('Visa');
    const creditOptions = Array.from((q('link-select-102') as HTMLSelectElement).options).map((o) => o.textContent?.trim());
    expect(creditOptions).toContain('Visa');
    expect(creditOptions).not.toContain('Bancolombia');
  });

  it('saves a link sending only financialAccountId (never effectiveFrom) and refreshes history', () => {
    const api = setup({}, []);
    api.setPaymentMethodLink.and.returnValue(of({ paymentMethodId: 101, change: 'CREATED', current: null, previous: null }));
    const select = q('link-select-101') as HTMLSelectElement;
    select.value = '11';
    select.dispatchEvent(new Event('change'));
    (q('link-save-101') as HTMLButtonElement).click();
    expect(api.setPaymentMethodLink).toHaveBeenCalledWith(1, 101, { financialAccountId: 11 });
    expect(api.getPaymentMethodLinkHistory.calls.count()).toBeGreaterThan(2);
    fixture.detectChanges();
    expect(q('link-success')?.textContent).toContain('desde hoy');
  });

  it('unlinks with null and translates link errors by code', () => {
    const api = setup();
    api.setPaymentMethodLink.and.returnValue(throwError(() => ({ status: 422, error: { code: 'LINK_EFFECTIVE_FROM_NOT_AFTER_CURRENT', message: 'English' } })));
    const select = q('link-select-101') as HTMLSelectElement;
    select.value = '';
    select.dispatchEvent(new Event('change'));
    (q('link-save-101') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(api.setPaymentMethodLink).toHaveBeenCalledWith(1, 101, { financialAccountId: null });
    expect(q('link-error-101')?.textContent).toContain('posterior a la del vínculo actual');
  });

  it('shows link history with validity', () => {
    setup({}, [
      { id: 2, financialAccountId: 12, effectiveFrom: '2026-12-10', effectiveTo: null, status: 'ACTIVE', backdated: false, createdAt: '' },
      { id: 1, financialAccountId: 11, effectiveFrom: '2026-12-15', effectiveTo: '2026-12-19', status: 'CLOSED', backdated: false, createdAt: '' }
    ]);
    (q('link-history-101') as HTMLButtonElement).click();
    fixture.detectChanges();
    const rows = q('link-history-rows-101')?.textContent ?? '';
    expect(rows).toContain('desde 2026-12-15 hasta 2026-12-19');
    expect(rows).toContain('(vigente)');
    expect(q('link-current-101')?.textContent).toContain('Efectivo');
  });

  it('creates an account, translating duplicate-name errors', () => {
    const api = setup();
    api.createFinancialAccount.and.returnValue(of({ ...cash, id: 99, name: 'Caja menor' }));
    (q('new-account') as HTMLButtonElement).click();
    fixture.detectChanges();
    fixture.componentInstance.form.patchValue({ name: 'Caja menor', kind: 'CASH', owner: '' });
    fixture.componentInstance.save();
    expect(api.createFinancialAccount).toHaveBeenCalledWith(1, { name: 'Caja menor', kind: 'CASH', ownerParticipantId: null });
    api.createFinancialAccount.and.returnValue(throwError(() => ({ status: 409, error: { code: 'FINANCIAL_ACCOUNT_NAME_DUPLICATED' } })));
    (q('new-account') as HTMLButtonElement).click();
    fixture.detectChanges();
    fixture.componentInstance.form.patchValue({ name: 'Caja menor', kind: 'CASH', owner: '' });
    fixture.componentInstance.save();
    fixture.detectChanges();
    expect(q('account-form-error')?.textContent).toContain('Ya existe una cuenta financiera activa');
  });

  it('sends clearOwner when an owned account becomes shared and inactivates with the HAS_BALANCE message on failure', () => {
    const api = setup();
    api.updateFinancialAccount.and.returnValue(of(bank));
    fixture.componentInstance.startEdit(fixture.componentInstance['store'].accountById(11)!);
    fixture.componentInstance.form.patchValue({ owner: '' });
    fixture.componentInstance.save();
    expect(api.updateFinancialAccount).toHaveBeenCalledWith(1, 11, { name: 'Bancolombia', ownerParticipantId: null, clearOwner: true });
    api.updateFinancialAccount.and.returnValue(throwError(() => ({ status: 422, error: { code: 'FINANCIAL_ACCOUNT_HAS_BALANCE' } })));
    (q('fa-toggle-11') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(q('fa-error')?.textContent).toContain('saldo no es cero');
  });

  it('currentLink picks the open link with the latest validity', () => {
    expect(currentLink(undefined)).toBeNull();
    expect(currentLink([{ id: 1, financialAccountId: 5, effectiveFrom: '2026-12-01', effectiveTo: '2026-12-10', status: 'x', backdated: false, createdAt: '' }])).toBeNull();
  });
});
