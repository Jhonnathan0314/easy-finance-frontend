import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';

import { ReceivablesApiService } from '../../core/receivables/receivables-api.service';
import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { TermsView } from '../../shared/models';
import { ReceivableTermsComponent, termsSummaryText } from './receivable-terms.component';
import { httpError, originalTerms, receivable, setValue, text } from './receivables.fixtures';
import { buildTermsBody, buildTermsGroup, termsErrors } from './terms-fields.component';

describe('ReceivableTermsComponent (EF-06)', () => {
  let api: jasmine.SpyObj<ReceivablesApiService>;
  let fixture: ComponentFixture<ReceivableTermsComponent>;
  let root: HTMLElement;
  const amendment: TermsView = { ...originalTerms, id: 32, versionNumber: 2, scope: 'AMENDMENT', scheduleKind: 'FIXED_AMOUNT', agreedInstallmentCount: null, installmentAmount: 300000, interestPolicy: 'STATED_RATE', statedPeriodicRate: 0.015, effective: { date: '2026-01-01', precision: 'YEAR' }, reason: 'Renegociación' };
  const voided: TermsView = { ...originalTerms, id: 33, versionNumber: 3, status: 'VOIDED', voidReason: 'Duplicada', voidedAt: '2026-02-01T00:00:00Z' };

  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(ReceivableTermsComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('receivable', receivable);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  }

  const click = (selector: string) => {
    (root.querySelector(selector) as HTMLElement).click();
    fixture.detectChanges();
  };
  const set = (control: string, value: string) => {
    setValue(root, `[formcontrolname="${control}"]`, value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    api = jasmine.createSpyObj<ReceivablesApiService>('ReceivablesApiService', ['listTerms', 'registerTerms', 'voidTerms']);
    api.listTerms.and.returnValue(of([originalTerms, amendment, voided]));
    api.registerTerms.and.returnValue(of({ terms: amendment, voided: null, replayed: false }));
    api.voidTerms.and.returnValue(of({ voided }));
    TestBed.configureTestingModule({ providers: [ReceivablesStore, { provide: ReceivablesApiService, useValue: api }] });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('summarises original terms without inventing pending installments or schedules', () => {
    expect(termsSummaryText(originalTerms)).toMatch(/Pactado: 12 cuotas de .*450\.000,00 \(mensual\)/);
    expect(termsSummaryText(originalTerms)).not.toMatch(/pendiente/i);
    expect(termsSummaryText(amendment)).toContain('1,50 %');
    create();
    expect(text(fixture)).toContain('Original: Pactado: 12 cuotas');
    expect(text(fixture)).toContain('Vigentes:');
    expect(text(fixture)).not.toMatch(/cuotas pendientes/i);
  });

  it('shows full history including voided versions with their reason', () => {
    create();
    expect(root.querySelectorAll('.tm-item').length).toBe(3);
    expect(root.querySelectorAll('.tm-item.voided').length).toBe(1);
    expect(text(fixture)).toContain('Anulada: Duplicada');
    expect(text(fixture)).toContain('2026 (solo año)');
    expect(text(fixture)).toContain('Sin fecha');
  });

  it('shows empty and error states', () => {
    api.listTerms.and.returnValue(of([]));
    create();
    expect(root.querySelector('.tm-empty')).toBeTruthy();
    api.listTerms.and.returnValue(throwError(() => httpError(404, 'RECEIVABLE_NOT_FOUND')));
    create();
    expect(root.querySelector('[role="alert"]')!.textContent).toContain('no existe');
  });

  it('hides write actions when not writable', () => {
    create({ canWrite: false });
    expect(root.querySelector('.tm-correct')).toBeNull();
    expect(root.querySelector('#tm-new-amendment')).toBeNull();
  });

  it('registers an amendment validating required data and sending informational terms only', () => {
    create();
    click('#tm-new-amendment');
    click('.tm-save');
    expect(api.registerTerms).not.toHaveBeenCalled();
    expect(root.querySelector('ul[role="alert"]')!.textContent).toContain('razón');
    set('scheduleKind', 'FIXED_INSTALLMENTS');
    set('agreedInstallmentCount', '6');
    set('installmentAmount', '100000.50');
    set('periodicity', 'MONTHLY');
    set('interestPolicy', 'STATED_RATE');
    set('ratePercent', '1.5');
    set('reason', 'Renegociación');
    const changed = jasmine.createSpy('changed');
    fixture.componentInstance.changed.subscribe(changed);
    click('.tm-save');
    const args = api.registerTerms.calls.mostRecent().args;
    expect(args[3]).toEqual(jasmine.objectContaining({ scope: 'AMENDMENT', scheduleKind: 'FIXED_INSTALLMENTS', agreedInstallmentCount: 6, installmentAmount: 100000.5, periodicity: 'MONTHLY', interestPolicy: 'STATED_RATE', statedPeriodicRate: 0.015, effectivePrecision: 'UNKNOWN', effectiveDate: null }));
    expect(args[3].replacesVersionId).toBeUndefined();
    expect(changed).toHaveBeenCalled();
    expect(text(fixture)).toContain('Condiciones guardadas');
  });

  it('corrects a version sending replacesVersionId and preloading the form', () => {
    create();
    (root.querySelectorAll('.tm-correct')[0] as HTMLElement).click();
    fixture.detectChanges();
    expect((root.querySelector('[formcontrolname="agreedInstallmentCount"]') as HTMLInputElement).value).toBe('12');
    set('reason', 'Corrección');
    click('.tm-save');
    expect(api.registerTerms.calls.mostRecent().args[3].replacesVersionId).toBe(31);
    expect(api.registerTerms.calls.mostRecent().args[3].scope).toBe('ORIGINAL');
  });

  it('prevents double submit and reuses the key on retry', () => {
    const pending = new Subject<never>();
    api.registerTerms.and.returnValues(pending, throwError(() => httpError(422, 'TERMS_INVALID')), of({ terms: amendment, voided: null, replayed: false }));
    create();
    click('#tm-new-amendment');
    set('reason', 'Cambio');
    const key = fixture.componentInstance.currentIdempotencyKey;
    click('.tm-save');
    click('.tm-save');
    expect(api.registerTerms).toHaveBeenCalledTimes(1);
    expect((root.querySelector('.tm-save') as HTMLButtonElement).disabled).toBeTrue();
    pending.error(httpError(422, 'TERMS_INVALID'));
    fixture.detectChanges();
    expect(text(fixture)).toContain('no son coherentes');
    click('.tm-save');
    expect(api.registerTerms.calls.argsFor(1)[2]).toBe(key);
    set('reason', 'Otro cambio');
    expect(fixture.componentInstance.currentIdempotencyKey).not.toBe(key);
  });

  it('voids a version with a mandatory reason', () => {
    create();
    click('.tm-void');
    click('.tm-void-confirm');
    expect(api.voidTerms).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('Escribe el motivo');
    setValue(root, '.tm-void-reason', 'Registrada por error');
    click('.tm-void-confirm');
    expect(api.voidTerms).toHaveBeenCalledOnceWith(1, 5, 31, jasmine.any(String), 'Registrada por error');
  });

  it('form helpers: validate and build bodies without calendar/accrual fields', () => {
    const group = buildTermsGroup();
    expect(termsErrors(group, '2026-12-10')).toEqual(['Indica la razón de estas condiciones.']);
    group.patchValue({ reason: 'x', effectivePrecision: 'EXACT', effectiveDate: '2027-01-01' });
    expect(termsErrors(group, '2026-12-10')).toContain('La vigencia no puede ser futura.');
    group.patchValue({ scheduleKind: 'FIXED_AMOUNT', installmentAmount: '10.123', interestPolicy: 'STATED_RATE', ratePercent: '150' });
    expect(termsErrors(group, '2026-12-10').length).toBeGreaterThanOrEqual(4);
    group.reset({ scheduleKind: 'UNSPECIFIED', interestPolicy: 'NONE', effectivePrecision: 'MONTH', effectiveDate: '2026-03', reason: ' ok ' });
    expect(buildTermsBody(group, 'AMENDMENT')).toEqual({ scope: 'AMENDMENT', scheduleKind: 'UNSPECIFIED', interestPolicy: 'NONE', effectiveDate: '2026-03-01', effectivePrecision: 'MONTH', reason: 'ok', notes: null });
  });
});
