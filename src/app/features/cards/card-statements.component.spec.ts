import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CardStatementsComponent } from './card-statements.component';
import { cardsProviders, httpError, statement } from './cards.fixtures';

describe('CardStatementsComponent (EF-11 extractos)', () => {
  let fixture: ComponentFixture<CardStatementsComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const click = (id: string) => {
    (q(id) as HTMLButtonElement).click();
    fixture.detectChanges();
  };

  function setup(canWrite = true, rows = [statement()]) {
    const ctx = cardsProviders();
    ctx.api.listStatements.and.returnValue(of({ content: rows, page: 0, size: 50, totalElements: rows.length, totalPages: 1 }));
    TestBed.configureTestingModule({ imports: [CardStatementsComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(CardStatementsComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('financialAccountId', 13);
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.detectChanges();
    return ctx;
  }

  it('lists declared statements with declared minimum, total and payment total', () => {
    setup();
    expect(q('statement-9')?.textContent).toContain('1.030.000');
    expect(q('statement-minimum')?.textContent).toContain('150.000');
    expect(q('statement-9')?.textContent).toContain('Activo');
  });

  it('shows «No declarado» for a statement without minimum and the read-only badge for statements before the opening', () => {
    setup(true, [statement({ minimumKnown: false, minimumPayment: undefined, warnings: [{ code: 'STATEMENT_BEFORE_OPENING' }] })]);
    expect(q('statement-minimum')?.textContent).toContain('No declarado');
    expect(q('statement-warning-STATEMENT_BEFORE_OPENING')?.textContent).toContain('Solo lectura');
  });

  it('shows the empty state', () => {
    setup(true, []);
    expect(q('statements-empty')).not.toBeNull();
  });

  it('cancels with a reason (min 5) and refreshes', () => {
    const { api } = setup();
    click('statement-cancel-9');
    expect(q('statement-cancel-box')).not.toBeNull();
    fixture.componentInstance.reason.set('xx');
    click('statement-cancel-confirm');
    expect(api.cancelStatement).not.toHaveBeenCalled();
    expect(q('statement-cancel-error')?.textContent).toContain('motivo');
    fixture.componentInstance.reason.set('Error de digitación');
    click('statement-cancel-confirm');
    expect(api.cancelStatement).toHaveBeenCalledWith(1, 13, 9, 'Error de digitación');
    expect(q('statements-notice')?.textContent).toContain('anulado');
  });

  it('maps STATEMENT_NOT_ACTIVE when the cancel conflicts', () => {
    const { api } = setup();
    api.cancelStatement.and.returnValue(throwError(() => httpError(409, 'STATEMENT_NOT_ACTIVE')));
    click('statement-cancel-9');
    fixture.componentInstance.reason.set('Motivo válido');
    click('statement-cancel-confirm');
    expect(q('statement-cancel-error')?.textContent).toContain('ya está anulado');
  });

  it('opens the replace form prefilled and the declare form', () => {
    setup();
    click('statement-replace-9');
    expect(q('statement-form')).not.toBeNull();
    expect(q('st-reason')).not.toBeNull();
    fixture.componentInstance.closeForm();
    fixture.detectChanges();
    click('statement-declare');
    expect(q('statement-form')).not.toBeNull();
    expect(q('st-reason')).toBeNull();
  });

  it('opens the reconciliation of a statement', () => {
    setup();
    click('statement-compare-9');
    expect(q('card-comparison')).not.toBeNull();
  });

  it('hides write actions without permission', () => {
    setup(false);
    expect(q('statement-cancel-9')).toBeNull();
    expect(q('statement-replace-9')).toBeNull();
    expect(q('statement-declare')).toBeNull();
    expect(q('statements-readonly')).not.toBeNull();
    expect(q('statement-compare-9')).not.toBeNull();
  });
});
