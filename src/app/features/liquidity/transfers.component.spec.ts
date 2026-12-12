import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { liquidityProviders, transfer } from './liquidity.fixtures';
import { TransfersComponent } from './transfers.component';

describe('TransfersComponent (EF-08)', () => {
  let fixture: ComponentFixture<TransfersComponent>;
  const q = (testid: string) => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;
  const optionLabels = (testid: string) => Array.from((q(testid) as HTMLSelectElement).options).map((o) => o.textContent?.trim() ?? '');

  function setup(options: Parameters<typeof liquidityProviders>[0] = {}) {
    const ctx = liquidityProviders(options);
    ctx.api.createTransfer.and.returnValue(of(transfer()));
    TestBed.configureTestingModule({ imports: [TransfersComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(TransfersComponent);
    fixture.detectChanges();
    return ctx.api;
  }

  function fill(from: string, to: string, amount = 50000): void {
    fixture.componentInstance.form.patchValue({ from, to, amount, date: '2026-12-10' });
    fixture.detectChanges();
  }

  it('«Retiro a efectivo» offers bank/wallet origins and cash destinations, and derives ASSET_TRANSFER withdrawal', () => {
    setup();
    (q('shortcut-withdrawal') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(optionLabels('transfer-from').join('|')).toContain('Bancolombia');
    expect(optionLabels('transfer-from').join('|')).not.toContain('Efectivo (');
    expect(optionLabels('transfer-from').join('|')).not.toContain('Visa');
    expect(optionLabels('transfer-to').join('|')).toContain('Efectivo');
    expect(optionLabels('transfer-to').join('|')).not.toContain('Bancolombia');
    fill('11', '12');
    expect(q('derived-kind')?.textContent).toContain('Transferencia entre cuentas');
    expect(q('derived-kind')?.textContent).toContain('retiro a efectivo');
    expect(q('derived-kind')?.textContent).toContain('liquidez total no cambia');
  });

  it('«Pago de tarjeta» offers only credit cards as destination (never as origin) and derives LIABILITY_PAYMENT', () => {
    setup();
    (q('shortcut-card') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(optionLabels('transfer-to').filter((l) => l && l !== 'Selecciona')).toEqual(['Visa (Tarjeta de crédito (pasivo))']);
    expect(optionLabels('transfer-from').join('|')).not.toContain('Visa');
    fill('11', '13');
    expect(q('derived-kind')?.textContent).toContain('Pago de tarjeta (pasivo)');
    expect(q('derived-kind')?.textContent).toContain('deuda de la tarjeta');
  });

  it('keeps the same idempotencyKey on a retry after an error and sends it with the request', () => {
    const api = setup();
    fill('11', '12');
    const key = fixture.componentInstance.idempotencyKey;
    api.createTransfer.and.returnValue(throwError(() => ({ status: 0 })));
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.idempotencyKey).toBe(key);
    api.createTransfer.and.returnValue(of(transfer()));
    fixture.componentInstance.submit();
    const keys = api.createTransfer.calls.allArgs().map((args) => args[1].idempotencyKey);
    expect(keys).toEqual([key, key]);
    expect(key.length).toBeGreaterThanOrEqual(8);
    expect(api.createTransfer.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ fromFinancialAccountId: 11, toFinancialAccountId: 12, amount: 50000, transferDate: '2026-12-10' }));
  });

  it('generates a NEW key when the form is edited and after a successful transfer', () => {
    setup();
    fill('11', '12');
    const first = fixture.componentInstance.idempotencyKey;
    fixture.componentInstance.form.patchValue({ amount: 60000 });
    const edited = fixture.componentInstance.idempotencyKey;
    expect(edited).not.toBe(first);
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(fixture.componentInstance.idempotencyKey).not.toBe(edited);
    expect(q('transfer-success')?.textContent).toContain('Transferencia registrada');
  });

  it('reports a replayed transfer as already registered', () => {
    const api = setup();
    api.createTransfer.and.returnValue(of(transfer({ replayed: true })));
    fill('11', '12');
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(q('transfer-success')?.textContent).toContain('ya estaba registrada');
  });

  it('translates TRANSFER_* errors by code', () => {
    const api = setup();
    fill('11', '12');
    for (const [code, expected] of [
      ['TRANSFER_BEFORE_OPENING', 'posterior al saldo de apertura'],
      ['TRANSFER_SOURCE_NOT_LIQUID', 'tarjeta de crédito'],
      ['TRANSFER_ACCOUNT_INACTIVE', 'inactiva'],
      ['IDEMPOTENCY_KEY_REUSED', 'datos distintos']
    ]) {
      api.createTransfer.and.returnValue(throwError(() => ({ status: 422, error: { code, message: 'English' } })));
      fixture.componentInstance.submit();
      fixture.detectChanges();
      expect(q('transfer-error')?.textContent).toContain(expected);
    }
  });

  it('rejects future dates and same-account locally without calling the API', () => {
    const api = setup();
    fill('11', '11');
    fixture.componentInstance.submit();
    expect(api.createTransfer).not.toHaveBeenCalled();
    fixture.componentInstance.form.patchValue({ from: '11', to: '12', date: '2999-01-01' });
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(q('transfer-error')?.textContent).toContain('no puede ser futura');
    expect(api.createTransfer).not.toHaveBeenCalled();
  });

  it('MEMBER only sees their own accounts and gets a notice; ADMIN sees all', () => {
    setup({ role: 'ACCOUNT_MEMBER' });
    const joined = optionLabels('transfer-from').join('|');
    expect(joined).toContain('Nequi');
    expect(joined).toContain('Efectivo Ana');
    expect(joined).not.toContain('Bancolombia');
    expect(joined).not.toContain('Caja hogar');
    expect(q('member-transfer-notice')?.textContent).toContain('titular');
    TestBed.resetTestingModule();
    setup();
    expect(optionLabels('transfer-from').join('|')).toContain('Bancolombia');
    expect(q('member-transfer-notice')).toBeNull();
  });

  it('archived account is read-only for transfers', () => {
    setup({ archived: true });
    expect(q('transfer-form')).toBeNull();
  });

  it('lists with filters, marks cancelled, and cancels with a reason', () => {
    const ctx = liquidityProviders();
    ctx.api.listTransfers.and.returnValue(of({ content: [transfer({ id: 1 }), transfer({ id: 2, status: 'CANCELLED', cancelReason: 'duplicada' })], page: 0, size: 20, totalElements: 2, totalPages: 1 }));
    ctx.api.cancelTransfer.and.returnValue(of(transfer({ status: 'CANCELLED' })));
    TestBed.configureTestingModule({ imports: [TransfersComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(TransfersComponent);
    fixture.detectChanges();
    expect(q('transfer-row-2')?.textContent).toContain('Anulada');
    expect(q('transfer-row-2')?.textContent).toContain('duplicada');
    expect(q('transfer-cancel-2')).toBeNull();
    fixture.componentInstance.fKind.set('LIABILITY_PAYMENT');
    (q('filter-apply') as HTMLButtonElement).click();
    expect(ctx.api.listTransfers.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ kind: 'LIABILITY_PAYMENT', page: 0 }));
    (q('transfer-cancel-1') as HTMLButtonElement).click();
    fixture.detectChanges();
    fixture.componentInstance.confirmCancel(transfer({ id: 1 }), 'monto equivocado');
    expect(ctx.api.cancelTransfer).toHaveBeenCalledWith(1, 1, 'monto equivocado');
  });

  it('EF-10: shows a Spanish message when the transfer is referenced by fund contributions (409)', () => {
    const ctx = liquidityProviders();
    ctx.api.listTransfers.and.returnValue(of({ content: [transfer({ id: 1 })], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    ctx.api.cancelTransfer.and.returnValue(throwError(() => ({ status: 409, error: { code: 'TRANSFER_REFERENCED_BY_FUND', message: 'English' } })));
    TestBed.configureTestingModule({ imports: [TransfersComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(TransfersComponent);
    fixture.detectChanges();
    fixture.componentInstance.confirmCancel(transfer({ id: 1 }), 'monto equivocado');
    expect(fixture.componentInstance.cancelError()).toContain('aportes de un fondo');
    expect(fixture.componentInstance.cancelError()).not.toContain('English');
  });
});
