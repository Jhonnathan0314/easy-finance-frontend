import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CardTermsComponent } from './card-terms.component';
import { cardsProviders, httpError, terms, termsList } from './cards.fixtures';

describe('CardTermsComponent (EF-11 condiciones)', () => {
  let fixture: ComponentFixture<CardTermsComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function setup(canWrite = true, list = termsList()) {
    const ctx = cardsProviders();
    ctx.api.termsHistory.and.returnValue(of(list));
    TestBed.configureTestingModule({ imports: [CardTermsComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(CardTermsComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('financialAccountId', 13);
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.detectChanges();
    return ctx;
  }

  it('shows the current terms with declared basis and the history', () => {
    setup();
    expect(q('terms-current')?.textContent).toContain('10.000.000');
    expect(q('terms-current')?.textContent).toContain('corte el día 15');
    expect(q('terms-rates')?.textContent).toContain('no se usan para calcular intereses');
    expect(q('terms-history')?.textContent).toContain('2025-01-01');
  });

  it('shows the missing state when there are no terms', () => {
    setup(true, { financialAccountId: 13, basis: 'DECLARED', versions: [] });
    expect(q('terms-missing')?.textContent).toContain('No estimable');
  });

  it('submits FIXED_DAY + DAYS_AFTER_CUT with a generated key and shows replay', () => {
    const { api } = setup();
    const c = fixture.componentInstance;
    c.form.patchValue({ effectiveFrom: '2026-12-01', creditLimit: 12_000_000, cutRule: 'FIXED_DAY', cutDay: 31, dueRule: 'DAYS_AFTER_CUT', dueDays: 20, eaRate: 30 });
    fixture.detectChanges();
    expect(q('terms-hint')?.textContent).toContain('último día del mes');
    api.createTerms.and.returnValue(of(terms({ replayed: true })));
    c.submit();
    const request = api.createTerms.calls.mostRecent().args[2];
    expect(request).toEqual(jasmine.objectContaining({ effectiveFrom: '2026-12-01', creditLimit: 12_000_000, cutRule: 'FIXED_DAY', cutDay: 31, dueRule: 'DAYS_AFTER_CUT', dueDays: 20, dueDay: null, eaRate: 30 }));
    expect(request.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect(request.idempotencyKey.length).toBeLessThanOrEqual(100);
    fixture.detectChanges();
    expect(q('terms-success')?.textContent).toContain('reintento seguro');
  });

  it('warns about the transition when the cut day changes, and PER_STATEMENT has no day field', () => {
    setup();
    fixture.componentInstance.form.patchValue({ cutDay: 20 });
    fixture.detectChanges();
    expect(q('terms-hint')?.textContent).toContain('período de transición');
    fixture.componentInstance.form.patchValue({ cutRule: 'PER_STATEMENT', dueRule: 'PER_STATEMENT' });
    fixture.detectChanges();
    expect(q('terms-cut-day')).toBeNull();
    expect(q('terms-due-days')).toBeNull();
  });

  it('requires the cut day with FIXED_DAY before calling the server', () => {
    const { api } = setup();
    fixture.componentInstance.form.patchValue({ cutRule: 'FIXED_DAY', cutDay: null, dueRule: 'DAYS_AFTER_CUT', dueDays: 20 });
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(api.createTerms).not.toHaveBeenCalled();
    expect(q('terms-form-error')?.textContent).toContain('día de corte');
  });

  it('keeps the key on retry and maps 422 CARD_TERMS_OVERLAP and 403 CARD_ACCOUNT_NOT_ALLOWED to Spanish', () => {
    const { api } = setup();
    const c = fixture.componentInstance;
    c.form.patchValue({ cutDay: 15, dueDays: 20 });
    const key = c.idempotencyKey;
    api.createTerms.and.returnValue(throwError(() => httpError(422, 'CARD_TERMS_OVERLAP')));
    c.submit();
    fixture.detectChanges();
    expect(q('terms-form-error')?.textContent).toContain('vigencia se cruza');
    expect(c.idempotencyKey).toBe(key);
    api.createTerms.and.returnValue(throwError(() => httpError(403, 'CARD_ACCOUNT_NOT_ALLOWED')));
    c.submit();
    fixture.detectChanges();
    expect(q('terms-form-error')?.textContent).toContain('titular de la tarjeta');
  });

  it('is read only without write permission', () => {
    setup(false);
    expect(q('terms-form')).toBeNull();
    expect(q('terms-readonly')).not.toBeNull();
  });
});
