import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CardOpeningComponent } from './card-opening.component';
import { cardsProviders, httpError, opening } from './cards.fixtures';

describe('CardOpeningComponent (EF-11 composición de apertura)', () => {
  let fixture: ComponentFixture<CardOpeningComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function setup(view = opening(), canWrite = true) {
    const ctx = cardsProviders();
    ctx.api.getOpeningComposition.and.returnValue(of(view));
    TestBed.configureTestingModule({ imports: [CardOpeningComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(CardOpeningComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('financialAccountId', 13);
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.detectChanges();
    return ctx;
  }

  it('shows declared total, calculated installment capital and calculated revolving balance (not editable)', () => {
    setup();
    expect(q('opening-declared')?.textContent).toContain('3.000.000');
    expect(q('opening-installments')?.textContent).toContain('1.000.000');
    expect(q('opening-revolving')?.textContent).toContain('2.000.000');
    expect(q('opening-comp-status')?.textContent).toContain('coincide');
    expect(q('opening-comp-form')?.querySelector('[formControlName="revolvingBalance"]')).toBeNull();
  });

  it('warns without adjusting anything on mismatch and on installment capital above the declared total', () => {
    setup(opening({ status: 'CARD_OPENING_MISMATCH', difference: 500_000, warnings: [{ code: 'CARD_OPENING_MISMATCH' }, { code: 'INSTALLMENT_CAPITAL_EXCEEDS_DECLARED_TOTAL' }] }));
    expect(q('opening-comp-status')?.textContent).toContain('difiere');
    expect(q('opening-warning-CARD_OPENING_MISMATCH')?.textContent).toContain('No se ajusta nada');
    expect(q('opening-warning-INSTALLMENT_CAPITAL_EXCEEDS_DECLARED_TOTAL')?.textContent).toContain('supera el total declarado');
  });

  it('shows the missing composition state', () => {
    setup({ financialAccountId: 13, replayed: false, warnings: [{ code: 'CARD_OPENING_COMPOSITION_MISSING' }] });
    expect(q('opening-comp-missing')?.textContent).toContain('contarse dos veces');
    expect(q('opening-warning-CARD_OPENING_COMPOSITION_MISSING')).not.toBeNull();
  });

  it('PUTs the declared total with a generated key and shows replay', () => {
    const { api } = setup();
    api.setOpeningComposition.and.returnValue(of(opening({ replayed: true })));
    fixture.componentInstance.form.patchValue({ declaredTotal: 3_000_000, note: ' nota ' });
    fixture.componentInstance.submit();
    fixture.detectChanges();
    const request = api.setOpeningComposition.calls.mostRecent().args[2];
    expect(request.declaredTotal).toBe(3_000_000);
    expect(request.note).toBe('nota');
    expect(request.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect(q('opening-comp-success')?.textContent).toContain('reintento seguro');
  });

  it('rejects more than 2 decimals locally and maps CARD_OPENING_COMPOSITION_INVALID', () => {
    const { api } = setup();
    fixture.componentInstance.form.patchValue({ declaredTotal: 10.123 });
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(api.setOpeningComposition).not.toHaveBeenCalled();
    expect(q('opening-comp-form-error')?.textContent).toContain('2 decimales');
    api.setOpeningComposition.and.returnValue(throwError(() => httpError(422, 'CARD_OPENING_COMPOSITION_INVALID')));
    fixture.componentInstance.form.patchValue({ declaredTotal: 10 });
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(q('opening-comp-form-error')?.textContent).toContain('composición de apertura no es válida');
  });

  it('is read only without permission', () => {
    setup(opening(), false);
    expect(q('opening-comp-form')).toBeNull();
    expect(q('opening-comp-readonly')).not.toBeNull();
  });
});
