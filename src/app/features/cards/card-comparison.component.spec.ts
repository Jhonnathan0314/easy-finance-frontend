import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { StatementComparisonView } from '../../core/cards/cards.models';
import { CardComparisonComponent } from './card-comparison.component';
import { cardsProviders, comparison, httpError, reconciliation } from './cards.fixtures';

describe('CardComparisonComponent (EF-11 conciliación de extracto)', () => {
  let fixture: ComponentFixture<CardComparisonComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function setup(view: StatementComparisonView = comparison(), canWrite = true, history = [reconciliation()]) {
    const ctx = cardsProviders();
    ctx.api.comparison.and.returnValue(of(view));
    ctx.api.listReconciliations.and.returnValue(of(history));
    TestBed.configureTestingModule({ imports: [CardComparisonComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(CardComparisonComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('financialAccountId', 13);
    fixture.componentRef.setInput('statementId', 9);
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.detectChanges();
    return ctx;
  }

  it('compares declared vs calculated per component with basis badges and difference', () => {
    setup();
    expect(q('cmp-row-PURCHASES')?.textContent).toContain('800.000');
    expect(q('cmp-row-PURCHASES')?.textContent).toContain('750.000');
    expect(q('cmp-row-PURCHASES')?.textContent).toContain('50.000');
    expect(q('cmp-row-INTEREST')?.textContent).toContain('No comparable');
    const bases = Array.from(fixture.nativeElement.querySelectorAll('[data-testid="cmp-row-PURCHASES"] [data-testid="basis-badge"]')).map((b) => (b as HTMLElement).dataset['basis']);
    expect(bases).toEqual(['DECLARED', 'CALCULATED']);
    expect(q('cmp-total-difference')?.textContent).toContain('50.000');
  });

  it('states that reconciling changes nothing and offers NO adjustment, expense or payment creation controls', () => {
    setup();
    expect(q('cmp-no-adjust')?.textContent).toContain('No cambia datos');
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')).map((b) => (b as HTMLElement).textContent?.toLowerCase() ?? '');
    expect(buttons.some((t) => /ajust|crear gasto|crear pago|corregir/.test(t))).toBeFalse();
    const options = Array.from(fixture.nativeElement.querySelectorAll('option')).map((o) => (o as HTMLElement).textContent?.trim());
    expect(options).toEqual(jasmine.arrayContaining(['Compra no registrada', 'Pago no registrado', 'Error del banco', 'Redondeo', 'Otra causa']));
  });

  it('submits the chosen closed-list cause per component with a key and writes nothing else', () => {
    const { api } = setup(comparison(), true, []);
    const group = fixture.componentInstance.form.controls.causes.at(0);
    group.patchValue({ causeCode: 'UNRECORDED_PURCHASE', explainedAmount: 50_000, note: 'falta compra' });
    fixture.componentInstance.submit();
    fixture.detectChanges();
    const [, , statementId, request] = api.reconcile.calls.mostRecent().args;
    expect(statementId).toBe(9);
    expect(request.causes).toEqual([{ component: 'PURCHASES', causeCode: 'UNRECORDED_PURCHASE', explainedAmount: 50_000, note: 'falta compra' }]);
    expect(request.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect(api.createMovement).not.toHaveBeenCalled();
    expect(q('cmp-success')?.textContent).toContain('No se creó ni modificó ningún dato');
  });

  it('rejects an explained amount above the difference locally and maps RECONCILIATION_CAUSE_INVALID', () => {
    const { api } = setup(comparison(), true, []);
    const group = fixture.componentInstance.form.controls.causes.at(0);
    group.patchValue({ causeCode: 'OTHER', explainedAmount: 999_999 });
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(api.reconcile).not.toHaveBeenCalled();
    expect(q('cmp-form-error')?.textContent).toContain('no puede superar');
    group.patchValue({ explainedAmount: 10 });
    api.reconcile.and.returnValue(throwError(() => httpError(422, 'RECONCILIATION_CAUSE_INVALID')));
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(q('cmp-form-error')?.textContent).toContain('causa de la lista');
  });

  it('flags a stale reconciliation with a warning and a button that reloads the current comparison', () => {
    const { api } = setup(comparison(), true, [reconciliation({ stale: true })]);
    expect(q('recon-stale-1')?.textContent).toContain('obsoleta');
    const before = api.comparison.calls.count();
    (q('recon-redo') as HTMLButtonElement).click();
    expect(api.comparison.calls.count()).toBe(before + 1);
  });

  it('does not show the redo button when the statement cannot be reconciled', () => {
    setup(comparison({ reconcilable: false, completeness: 'PARTIAL', limitations: [{ code: 'STATEMENT_BEFORE_OPENING' }] }), true, [reconciliation({ stale: true })]);
    expect(q('cmp-not-reconcilable')).not.toBeNull();
    expect(q('cmp-form')).toBeNull();
    expect(q('recon-redo')).toBeNull();
    expect(q('limitation-STATEMENT_BEFORE_OPENING')?.textContent).toContain('solo lectura');
  });

  it('reuses the EF-08 completeness component: partial with limitations, or complete', () => {
    setup(comparison({ completeness: 'PARTIAL', limitations: [{ code: 'ACCOUNT_NOT_INITIALIZED' }] }));
    expect(q('warning-coverage-partial')).not.toBeNull();
    TestBed.resetTestingModule();
    setup();
    expect(q('warning-coverage-complete')).not.toBeNull();
  });

  it('is read only without permission and maps load errors', () => {
    setup(comparison(), false);
    expect(q('cmp-form')).toBeNull();
    expect(q('cmp-readonly')).not.toBeNull();
    TestBed.resetTestingModule();
    const ctx = cardsProviders();
    ctx.api.comparison.and.returnValue(throwError(() => httpError(422, 'STATEMENT_NOT_RECONCILABLE')));
    TestBed.configureTestingModule({ imports: [CardComparisonComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(CardComparisonComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('financialAccountId', 13);
    fixture.componentRef.setInput('statementId', 9);
    fixture.detectChanges();
    expect(q('cmp-error')?.textContent).toContain('no se puede conciliar');
  });
});
