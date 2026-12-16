import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { bank, card, liquidityProviders } from './liquidity.fixtures';
import { OpeningBalanceFormComponent } from './opening-balance-form.component';

describe('OpeningBalanceFormComponent (EF-08)', () => {
  let fixture: ComponentFixture<OpeningBalanceFormComponent>;
  const q = (testid: string) => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;
  const view = { id: 1, financialAccountId: 11, balanceDate: '2026-12-14', amount: 100, note: null, status: 'ACTIVE', createdAt: '', replayed: false, replacedPrevious: false };

  function setup(options: Parameters<typeof liquidityProviders>[0] = {}, opening: { balanceDate: string | null; amount: number | null } | null = null, account = bank) {
    const ctx = liquidityProviders(options);
    ctx.api.setOpeningBalance.and.returnValue(of(view));
    TestBed.configureTestingModule({ imports: [OpeningBalanceFormComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(OpeningBalanceFormComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('account', account);
    fixture.componentRef.setInput('opening', opening);
    fixture.detectChanges();
    return ctx.api;
  }

  it('explains that the balance is at close of day and only later movements count', () => {
    setup();
    const text = q('opening-explain')?.textContent ?? '';
    expect(text).toContain('al cierre');
    expect(text).toContain('posteriores');
    expect(q('opening-missing')?.textContent).toContain('aún no tiene saldo de apertura');
  });

  it('shows the current opening and warns that a new one replaces it', () => {
    setup({}, { balanceDate: '2026-12-14', amount: 1_000_000 });
    expect(q('opening-current')?.textContent).toContain('1.000.000');
    expect(q('opening-current')?.textContent).toContain('14/12/2026');
    expect(fixture.nativeElement.textContent).toContain('obsoletas');
  });

  it('MEMBER cannot register an opening', () => {
    setup({ role: 'ACCOUNT_MEMBER' });
    expect(q('opening-form')).toBeNull();
    expect(q('opening-readonly')).not.toBeNull();
  });

  it('labels the field as debt for credit cards', () => {
    setup({}, null, card);
    expect(fixture.nativeElement.textContent).toContain('Deuda al cierre');
  });

  it('sends date, amount, note and a stable idempotencyKey (same on retry, new after an edit)', () => {
    const api = setup();
    fixture.componentInstance.form.patchValue({ balanceDate: '2026-12-05', amount: 1500000.5, note: ' inicial ' });
    const key = fixture.componentInstance.idempotencyKey;
    api.setOpeningBalance.and.returnValue(throwError(() => ({ status: 0 })));
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.idempotencyKey).toBe(key);
    api.setOpeningBalance.and.returnValue(of(view));
    fixture.componentInstance.submit();
    expect(api.setOpeningBalance.calls.allArgs().map((a) => a[2].idempotencyKey)).toEqual([key, key]);
    expect(api.setOpeningBalance.calls.mostRecent().args[2]).toEqual({ balanceDate: '2026-12-05', amount: 1500000.5, note: 'inicial', idempotencyKey: key });
    fixture.componentInstance.form.patchValue({ amount: 1 });
    expect(fixture.componentInstance.idempotencyKey).not.toBe(key);
  });

  it('emits saved and reports replay / replacement', () => {
    const api = setup();
    let saved = 0;
    fixture.componentInstance.saved.subscribe(() => saved++);
    fixture.componentInstance.form.patchValue({ balanceDate: '2026-12-05', amount: 10 });
    api.setOpeningBalance.and.returnValue(of({ ...view, replayed: true }));
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(q('opening-success')?.textContent).toContain('ya estaba registrada');
    fixture.componentInstance.form.patchValue({ amount: 11 });
    api.setOpeningBalance.and.returnValue(of({ ...view, replacedPrevious: true }));
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(q('opening-success')?.textContent).toContain('Reemplazó');
    expect(saved).toBe(2);
  });

  it('rejects a future date locally and translates OPENING_BALANCE_COVERS_TRANSFERS', () => {
    const api = setup();
    fixture.componentInstance.form.patchValue({ balanceDate: '2999-01-01', amount: 10 });
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(api.setOpeningBalance).not.toHaveBeenCalled();
    expect(q('opening-error')?.textContent).toContain('no puede ser futura');
    fixture.componentInstance.form.patchValue({ balanceDate: '2026-12-05' });
    api.setOpeningBalance.and.returnValue(throwError(() => ({ status: 422, error: { code: 'OPENING_BALANCE_COVERS_TRANSFERS', message: 'English' } })));
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(q('opening-error')?.textContent).toContain('transferencias posteriores');
  });
});
