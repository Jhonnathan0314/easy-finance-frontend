import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { StatementView } from '../../core/cards/cards.models';
import { CardStatementFormComponent } from './card-statement-form.component';
import { cardsProviders, httpError, statement } from './cards.fixtures';

describe('CardStatementFormComponent (EF-11 extracto)', () => {
  let fixture: ComponentFixture<CardStatementFormComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function setup(replacing: StatementView | null = null) {
    const ctx = cardsProviders();
    TestBed.configureTestingModule({ imports: [CardStatementFormComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(CardStatementFormComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('financialAccountId', 13);
    fixture.componentRef.setInput('replacing', replacing);
    fixture.detectChanges();
    return ctx;
  }

  const valid = { periodStart: '2026-10-16', cutDate: '2026-11-15', dueDate: '2026-12-05', statementTotal: 1_030_000 };

  it('declares a statement with real dates, optional minimum and a generated key (8-100)', () => {
    const { api } = setup();
    const saved: StatementView[] = [];
    fixture.componentInstance.saved.subscribe((s) => saved.push(s));
    fixture.componentInstance.form.patchValue({ ...valid, minimumPayment: 150_000, paymentTotal: 1_030_000 });
    fixture.componentInstance.submit();
    const request = api.declareStatement.calls.mostRecent().args[2];
    expect(request).toEqual(jasmine.objectContaining({ cutDate: '2026-11-15', dueDate: '2026-12-05', statementTotal: 1_030_000, minimumPayment: 150_000, reason: null }));
    expect(request.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect(request.idempotencyKey.length).toBeLessThanOrEqual(100);
    expect(saved.length).toBe(1);
  });

  it('sends the minimum as null when it is not declared (never 0)', () => {
    const { api } = setup();
    fixture.componentInstance.form.patchValue(valid);
    fixture.componentInstance.submit();
    expect(api.declareStatement.calls.mostRecent().args[2].minimumPayment).toBeNull();
  });

  it('warns when the components do not add up to the total but does not block saving', () => {
    const { api } = setup();
    fixture.componentInstance.form.patchValue({ ...valid, previousBalance: 500_000, purchases: 400_000 });
    fixture.detectChanges();
    expect(q('st-inconsistent')?.textContent).toContain('Diferencia');
    expect(q('st-inconsistent')?.textContent).toContain('manda el banco');
    fixture.componentInstance.submit();
    expect(api.declareStatement).toHaveBeenCalled();
  });

  it('shows no inconsistency notice when the components match', () => {
    setup();
    fixture.componentInstance.form.patchValue({ ...valid, previousBalance: 1_000_000, fees: 30_000 });
    fixture.detectChanges();
    expect(q('st-inconsistent')).toBeNull();
  });

  it('rejects a future cut, a due date before the cut and a start after the cut', () => {
    const { api } = setup();
    const c = fixture.componentInstance;
    c.form.patchValue({ ...valid, cutDate: '2999-01-01' });
    c.submit();
    fixture.detectChanges();
    expect(q('st-error')?.textContent).toContain('no puede ser futura');
    c.form.patchValue({ ...valid, dueDate: '2026-11-01' });
    c.submit();
    fixture.detectChanges();
    expect(q('st-error')?.textContent).toContain('anterior al corte');
    c.form.patchValue({ ...valid, periodStart: '2026-12-01' });
    c.submit();
    fixture.detectChanges();
    expect(q('st-error')?.textContent).toContain('posterior al corte');
    expect(api.declareStatement).not.toHaveBeenCalled();
  });

  it('shows STATEMENT_BEFORE_OPENING after saving (read only, not reconcilable) in Spanish', () => {
    const { api } = setup();
    api.declareStatement.and.returnValue(of(statement({ warnings: [{ code: 'STATEMENT_BEFORE_OPENING' }] })));
    fixture.componentInstance.form.patchValue(valid);
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(q('st-warning-STATEMENT_BEFORE_OPENING')?.textContent).toContain('solo lectura');
  });

  it('replace mode prefills, requires a reason (5-500) and calls replace with it', () => {
    const { api } = setup(statement());
    const c = fixture.componentInstance;
    expect(c.form.controls.statementTotal.value).toBe(1_030_000);
    expect(q('st-reason')).not.toBeNull();
    c.submit();
    fixture.detectChanges();
    expect(q('st-error')?.textContent).toContain('motivo');
    expect(api.replaceStatement).not.toHaveBeenCalled();
    c.form.patchValue({ reason: 'Corrección de digitación' });
    c.submit();
    const [, , id, request] = api.replaceStatement.calls.mostRecent().args;
    expect(id).toBe(9);
    expect(request.reason).toBe('Corrección de digitación');
  });

  it('keeps the key on retry after a failure and maps STATEMENT_PERIOD_OVERLAP / IDEMPOTENCY_KEY_REUSED', () => {
    const { api } = setup();
    const c = fixture.componentInstance;
    c.form.patchValue(valid);
    const key = c.idempotencyKey;
    api.declareStatement.and.returnValue(throwError(() => httpError(422, 'STATEMENT_PERIOD_OVERLAP')));
    c.submit();
    fixture.detectChanges();
    expect(q('st-error')?.textContent).toContain('se cruza con otro extracto');
    expect(c.idempotencyKey).toBe(key);
    api.declareStatement.and.returnValue(throwError(() => httpError(409, 'IDEMPOTENCY_KEY_REUSED')));
    c.submit();
    fixture.detectChanges();
    expect(q('st-error')?.textContent).toContain('datos distintos');
  });
});
