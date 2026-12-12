import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { liquidityProviders, previewView, reconciliation } from './liquidity.fixtures';
import { ReconciliationComponent } from './reconciliation.component';

describe('ReconciliationComponent (EF-08)', () => {
  let fixture: ComponentFixture<ReconciliationComponent>;
  const q = (testid: string) => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;

  function setup(options: Parameters<typeof liquidityProviders>[0] = {}, history = [reconciliation()]) {
    const ctx = liquidityProviders(options);
    ctx.api.listReconciliations.and.returnValue(of(history));
    ctx.api.previewReconciliation.and.returnValue(of(previewView));
    ctx.api.createReconciliation.and.returnValue(of(reconciliation({ id: 5 })));
    TestBed.configureTestingModule({ imports: [ReconciliationComponent], providers: [provideRouter([]), ...ctx.providers] });
    fixture = TestBed.createComponent(ReconciliationComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('financialAccountId', 11);
    fixture.detectChanges();
    return ctx.api;
  }

  function preview(): void {
    fixture.componentInstance.form.patchValue({ asOfDate: '2026-12-10', declaredBalance: 1_400_000 });
    fixture.componentInstance.preview();
    fixture.detectChanges();
  }

  it('states explicitly that no automatic adjustments are generated', () => {
    setup();
    expect(q('recon-no-adjust')?.textContent).toContain('No se generan ajustes automáticos');
  });

  it('preview shows computed, difference, unassigned and difference-after-unassigned plus SEPARATE warnings', () => {
    const api = setup();
    preview();
    expect(api.previewReconciliation).toHaveBeenCalledWith(1, 11, { asOfDate: '2026-12-10', declaredBalance: 1_400_000 });
    expect(q('recon-computed')?.textContent).toContain('1.350.000');
    expect(q('recon-difference')?.textContent).toContain('50.000');
    expect(q('recon-unassigned')?.textContent).toContain('30.000');
    expect(q('recon-difference-after')?.textContent).toContain('80.000');
    expect(q('warning-coverage-partial')?.textContent).toContain('Cobertura parcial');
    expect(q('warning-data')?.textContent).toContain('2 movimientos sin cuenta asignada');
    expect(q('warning-coverage-partial')).not.toBe(q('warning-data'));
    expect(fixture.nativeElement.textContent).not.toContain('EF-09 pendiente');
  });

  it('registers with the preview planHash and a stable idempotencyKey', () => {
    const api = setup();
    preview();
    const key = fixture.componentInstance.idempotencyKey;
    api.createReconciliation.and.returnValue(throwError(() => ({ status: 0 })));
    fixture.componentInstance.register();
    expect(fixture.componentInstance.idempotencyKey).toBe(key);
    api.createReconciliation.and.returnValue(of(reconciliation({ id: 5 })));
    fixture.componentInstance.register();
    fixture.detectChanges();
    expect(api.createReconciliation.calls.allArgs().map((a) => a[2])).toEqual([
      { asOfDate: '2026-12-10', declaredBalance: 1_400_000, idempotencyKey: key, planHash: 'plan-hash-1' },
      { asOfDate: '2026-12-10', declaredBalance: 1_400_000, idempotencyKey: key, planHash: 'plan-hash-1' }
    ]);
    expect(q('recon-registered')?.textContent).toContain('Conciliación registrada');
    expect(fixture.componentInstance.idempotencyKey).not.toBe(key);
  });

  it('handles RECONCILIATION_PREVIEW_STALE: drops the preview, renews the key and asks to recalculate', () => {
    const api = setup();
    preview();
    const key = fixture.componentInstance.idempotencyKey;
    api.createReconciliation.and.returnValue(throwError(() => ({ status: 409, error: { code: 'RECONCILIATION_PREVIEW_STALE', message: 'English' } })));
    fixture.componentInstance.register();
    fixture.detectChanges();
    expect(q('recon-error')?.textContent).toContain('Los movimientos cambiaron');
    expect(q('recon-preview-result')).toBeNull();
    expect(fixture.componentInstance.idempotencyKey).not.toBe(key);
    expect(q('recon-register')).toBeNull();
  });

  it('editing the form discards the preview and renews the key', () => {
    setup();
    preview();
    const key = fixture.componentInstance.idempotencyKey;
    fixture.componentInstance.form.patchValue({ declaredBalance: 1 });
    fixture.detectChanges();
    expect(q('recon-preview-result')).toBeNull();
    expect(fixture.componentInstance.idempotencyKey).not.toBe(key);
  });

  it('history marks stale reconciliations as «Obsoleta» and shows statuses', () => {
    setup({}, [reconciliation({ id: 1, stale: true }), reconciliation({ id: 2, status: 'MATCHED', difference: 0 }), reconciliation({ id: 3, status: 'CANCELLED' })]);
    expect(q('recon-stale-1')?.textContent).toContain('Obsoleta');
    expect(q('recon-stale-2')).toBeNull();
    expect(q('recon-status-1')?.textContent).toContain('Diferencia abierta');
    expect(q('recon-status-2')?.textContent).toContain('Cuadra');
    expect(q('recon-status-3')?.textContent).toContain('Anulada');
    expect(q('recon-cancel-3')).toBeNull();
  });

  it('explains an open difference with a legacy cause (PENDING_EF09 is no longer offered) and requires the note', () => {
    const api = setup();
    api.explainReconciliation.and.returnValue(of(reconciliation({ status: 'DIFFERENCE_EXPLAINED', causeCode: 'PENDING_EF09', note: 'préstamo' })));
    (q('recon-explain-1') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.causes).not.toContain('PENDING_EF09');
    fixture.componentInstance.explainForm.patchValue({ cause: 'PENDING_EF09', note: '' });
    expect(fixture.componentInstance.explainForm.invalid).toBeTrue();
    fixture.componentInstance.explainForm.patchValue({ note: 'Préstamo recibido' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Esperable mientras EF-09');
    fixture.componentInstance.explain();
    expect(api.explainReconciliation).toHaveBeenCalledWith(1, 11, 1, 'PENDING_EF09', 'Préstamo recibido');
    fixture.componentInstance.startExplain(reconciliation());
    fixture.componentInstance.explainForm.patchValue({ cause: 'UNREGISTERED_MOVEMENT', note: 'Falta un gasto' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No se crea ningún ajuste');
  });

  it('cancels a reconciliation and translates errors', () => {
    const api = setup();
    api.cancelReconciliation.and.returnValue(of(reconciliation({ status: 'CANCELLED' })));
    (q('recon-cancel-1') as HTMLButtonElement).click();
    fixture.detectChanges();
    fixture.componentInstance.cancelForm.patchValue({ reason: 'error' });
    fixture.componentInstance.cancel();
    expect(api.cancelReconciliation).toHaveBeenCalledWith(1, 11, 1, 'error');
    api.cancelReconciliation.and.returnValue(throwError(() => ({ status: 404, error: { code: 'RECONCILIATION_NOT_FOUND' } })));
    fixture.componentInstance.startCancel(reconciliation());
    fixture.componentInstance.cancel();
    fixture.detectChanges();
    expect(q('recon-item-error')?.textContent).toContain('no existe');
  });

  it('MEMBER only reads the history: no preview form nor actions', () => {
    setup({ role: 'ACCOUNT_MEMBER' });
    expect(q('recon-form')).toBeNull();
    expect(q('recon-readonly')).not.toBeNull();
    expect(q('recon-explain-1')).toBeNull();
    expect(q('recon-cancel-1')).toBeNull();
    expect(q('recon-item-1')).not.toBeNull();
  });

  it('shows historical reconciliations by their stored coverage without claiming «pendiente de EF-09»', () => {
    setup({}, [
      reconciliation({ id: 7, completeness: 'PARTIAL_EF09_PENDING', structuralWarnings: [{ code: 'BALANCE_PARTIAL_EF09_PENDING' }] }),
      reconciliation({ id: 8, completeness: 'PARTIAL', limitations: [{ code: 'UNDATED_FINANCING_MOVEMENTS', details: { count: 1, amount: 50000000 } }] }),
      reconciliation({ id: 9, completeness: 'COMPLETE' })
    ]);
    expect(q('recon-item-7')?.textContent).toContain('anterior a la integración de préstamos y cobros');
    expect(q('recon-item-7')?.textContent).not.toContain('EF-09 pendiente');
    expect(q('recon-item-8')?.textContent).toContain('Cobertura parcial al conciliar');
    expect(q('recon-item-8')?.textContent).toContain('sin fecha exacta');
    expect(q('recon-legacy-partial')?.closest('[data-testid="recon-item-9"]')).toBeNull();
    expect(q('recon-item-9')?.textContent).not.toContain('Cobertura parcial');
  });
});
