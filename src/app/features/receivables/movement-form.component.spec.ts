import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';

import { ReceivablesApiService } from '../../core/receivables/receivables-api.service';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { MovementResult } from '../../shared/models';
import { MovementFormComponent } from './movement-form.component';
import { httpError, movement, previewResult, receivable, setValue, text } from './receivables.fixtures';

describe('MovementFormComponent (EF-06)', () => {
  let api: jasmine.SpyObj<ReceivablesApiService>;
  let fixture: ComponentFixture<MovementFormComponent>;
  let root: HTMLElement;
  const result: MovementResult = { movement: movement(), replaced: null, receivable, warnings: [], replayed: false };

  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(MovementFormComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('receivable', receivable);
    fixture.componentRef.setInput('paymentMethods', [{ id: 3, label: 'Efectivo' }]);
    fixture.componentRef.setInput('participants', [{ id: 2, label: 'Ana' }]);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  }

  function set(control: string, value: string): void {
    setValue(root, `[formcontrolname="${control}"]`, value);
    fixture.detectChanges();
  }

  /** Cobro con efecto de caja (preseleccionado CASH_INFLOW) y datos mínimos válidos. */
  function fillCollection(): void {
    set('capitalAmount', '250000.50');
    set('interestAmount', '20000');
    set('date', '2026-02-10');
    set('paymentMethodId', '3');
    set('participantId', '2');
  }

  const click = (selector: string) => {
    root.querySelector<HTMLElement>(selector)!.click();
    fixture.detectChanges();
  };

  beforeEach(() => {
    api = jasmine.createSpyObj<ReceivablesApiService>('ReceivablesApiService', ['previewMovement', 'previewReplacement', 'registerMovement', 'replaceMovement']);
    api.previewMovement.and.returnValue(of(previewResult));
    api.previewReplacement.and.returnValue(of(previewResult));
    api.registerMovement.and.returnValue(of(result));
    api.replaceMovement.and.returnValue(of({ ...result, replaced: movement({ status: 'CANCELLED' }) }));
    TestBed.configureTestingModule({ providers: [ReceivablesStore, { provide: ReceivablesApiService, useValue: api }] });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('D4: disables payment methods of a foreign account for a MEMBER and warns; others stay enabled', () => {
    TestBed.overrideProvider(LiquidityStore, { useValue: { isMethodForeign: (id: number | null | undefined) => id === 3, loadMethodAccess: () => undefined } });
    create({ paymentMethods: [{ id: 3, label: 'Efectivo' }, { id: 4, label: 'Nequi' }] });
    const options = Array.from(root.querySelectorAll<HTMLOptionElement>('[formcontrolname="paymentMethodId"] option'));
    expect(options.find((o) => o.textContent?.includes('Efectivo'))?.disabled).toBeTrue();
    expect(options.find((o) => o.textContent?.includes('Nequi'))?.disabled).toBeFalse();
    expect(root.querySelector('[data-testid="foreign-method-note"]')?.textContent).toContain('de las que eres titular');
  });

  it('has labelled fields, a labelled form and a disabled confirm button before preview', () => {
    create();
    expect(root.querySelector('form')?.getAttribute('aria-labelledby')).toBeTruthy();
    expect(text(fixture)).toContain('Capital cobrado');
    expect(text(fixture)).toContain('Interés cobrado');
    expect(root.querySelectorAll('label.field').length).toBeGreaterThan(5);
    expect(root.querySelector<HTMLButtonElement>('.mf-confirm')!.disabled).toBeTrue();
  });

  it('blocks the preview and lists errors when the form is invalid (decimals, missing data)', () => {
    create();
    set('capitalAmount', '10.255');
    click('.mf-preview');
    expect(api.previewMovement).not.toHaveBeenCalled();
    expect(root.querySelector('ul[role="alert"]')).toBeTruthy();
    expect(text(fixture)).toContain('2 decimales');
  });

  it('previews: shows resulting balance, translated warnings and the cash notice (not integrated into general cashflow)', () => {
    create();
    fillCollection();
    click('.mf-preview');
    expect(api.previewMovement).toHaveBeenCalledOnceWith(1, 5, jasmine.objectContaining({ type: 'COLLECTION', capitalAmount: 250000.5, interestAmount: 20000, cashEffect: 'CASH_INFLOW', paymentMethodId: 3, participantId: 2, date: '2026-02-10', datePrecision: 'EXACT' }));
    const content = text(fixture);
    expect(content).toContain('Capital pendiente resultante');
    expect(content).toMatch(/3\.500\.000,00/);
    expect(content).toContain('cronología');
    expect(content).toContain('NO se incluye en el flujo de caja general');
    expect(root.querySelector<HTMLButtonElement>('.mf-confirm')!.disabled).toBeFalse();
  });

  it('editing the form after the preview invalidates it', () => {
    create();
    fillCollection();
    click('.mf-preview');
    set('capitalAmount', '1');
    expect(root.querySelector('.preview')).toBeNull();
    expect(root.querySelector<HTMLButtonElement>('.mf-confirm')!.disabled).toBeTrue();
  });

  it('confirms with previewHash and idempotencyKey and emits the result', () => {
    create();
    const done = jasmine.createSpy('done');
    fixture.componentInstance.done.subscribe(done);
    fillCollection();
    click('.mf-preview');
    const key = fixture.componentInstance.currentIdempotencyKey;
    click('.mf-confirm');
    expect(api.registerMovement).toHaveBeenCalledOnceWith(1, 5, { idempotencyKey: key, movement: jasmine.any(Object), previewHash: 'hash-abc-123' });
    expect(done).toHaveBeenCalledWith(result);
    expect(fixture.componentInstance.currentIdempotencyKey).not.toBe(key);
  });

  it('prevents double submit while the request is in flight', () => {
    const pending = new Subject<MovementResult>();
    api.registerMovement.and.returnValue(pending);
    create();
    fillCollection();
    click('.mf-preview');
    click('.mf-confirm');
    expect(root.querySelector<HTMLButtonElement>('.mf-confirm')!.disabled).toBeTrue();
    expect(text(fixture)).toContain('Guardando');
    fixture.componentInstance.confirm();
    fixture.componentInstance.confirm();
    expect(api.registerMovement).toHaveBeenCalledTimes(1);
    pending.next(result);
    pending.complete();
  });

  it('reuses the same idempotencyKey when retrying after an error and renews it only after editing', () => {
    api.registerMovement.and.returnValues(throwError(() => httpError(422, 'COLLECTION_EXCEEDS_OUTSTANDING')), of(result));
    create();
    fillCollection();
    click('.mf-preview');
    const key = fixture.componentInstance.currentIdempotencyKey;
    click('.mf-confirm');
    expect(text(fixture)).toContain('supera el capital pendiente');
    expect(text(fixture)).not.toContain('English server message');
    click('.mf-confirm');
    expect(api.registerMovement.calls.argsFor(0)[2].idempotencyKey).toBe(key);
    expect(api.registerMovement.calls.argsFor(1)[2].idempotencyKey).toBe(key);

    create();
    fillCollection();
    const first = fixture.componentInstance.currentIdempotencyKey;
    set('capitalAmount', '99');
    expect(fixture.componentInstance.currentIdempotencyKey).not.toBe(first);
  });

  it('on RECEIVABLE_PREVIEW_STALE explains and re-previews automatically', () => {
    api.registerMovement.and.returnValue(throwError(() => httpError(409, 'RECEIVABLE_PREVIEW_STALE')));
    create();
    fillCollection();
    click('.mf-preview');
    click('.mf-confirm');
    expect(api.previewMovement).toHaveBeenCalledTimes(2);
    expect(text(fixture)).toContain('El saldo cambió');
    expect(root.querySelector('.preview')).toBeTruthy();
  });

  it('shows translated preview errors', () => {
    api.previewMovement.and.returnValue(throwError(() => httpError(422, 'RECEIVABLE_PAID')));
    create();
    fillCollection();
    click('.mf-preview');
    expect(text(fixture)).toContain('ya está saldada');
    expect(root.querySelector('.preview')).toBeNull();
  });

  it('sends an explicit external reference for ALREADY_RECORDED_ELSEWHERE and flags it as declared', () => {
    create();
    set('capitalAmount', '100');
    set('interestAmount', '0');
    set('datePrecision', 'UNKNOWN');
    set('cashEffect', 'NONE');
    set('cashNoneReason', 'ALREADY_RECORDED_ELSEWHERE');
    set('referenceKind', 'EXTERNAL_DOCUMENT');
    expect(text(fixture)).toContain('declarada, no verificada');
    set('referenceText', 'Recibo 123 del banco');
    click('.mf-preview');
    expect(api.previewMovement.calls.mostRecent().args[2]).toEqual(
      jasmine.objectContaining({ cashEffect: 'NONE', cashNoneReason: 'ALREADY_RECORDED_ELSEWHERE', cashReferenceKind: 'EXTERNAL_DOCUMENT', cashReferenceText: 'Recibo 123 del banco', date: null, datePrecision: 'UNKNOWN' })
    );
    expect(api.previewMovement.calls.mostRecent().args[2].cashReferenceId).toBeUndefined();
  });

  it('sends an EF_EXPENSE reference with its id and never a text', () => {
    create({ type: 'DISBURSEMENT' });
    set('capitalAmount', '100');
    set('datePrecision', 'UNKNOWN');
    set('cashEffect', 'NONE');
    set('cashNoneReason', 'ALREADY_RECORDED_ELSEWHERE');
    set('referenceKind', 'EF_EXPENSE');
    set('referenceId', '15');
    click('.mf-preview');
    const body = api.previewMovement.calls.mostRecent().args[2];
    expect(body.cashReferenceKind).toBe('EF_EXPENSE');
    expect(body.cashReferenceId).toBe(15);
    expect(body.cashReferenceText).toBeUndefined();
    expect(body.interestAmount).toBeUndefined();
  });

  it('replace mode preloads the movement, requires a reason and previews/confirms the replacement', () => {
    const original = movement({ capitalAmount: 100, interestAmount: 5 });
    create({ mode: 'replace', replacing: original });
    expect((root.querySelector('[formcontrolname="capitalAmount"]') as HTMLInputElement).value).toBe('100');
    click('.mf-preview');
    expect(api.previewReplacement).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('motivo del reemplazo');
    setValue(root, '#mf-reason-' + root.querySelector('input[maxlength="500"]')!.id.split('-').pop(), 'Corrección de monto');
    fixture.detectChanges();
    click('.mf-preview');
    expect(api.previewReplacement).toHaveBeenCalledOnceWith(1, 5, 11, jasmine.objectContaining({ capitalAmount: 100 }), 'Corrección de monto');
    click('.mf-confirm');
    expect(api.replaceMovement).toHaveBeenCalledOnceWith(1, 5, 11, jasmine.objectContaining({ reason: 'Corrección de monto', previewHash: 'hash-abc-123' }));
  });

  it('escape closes the form unless a submission is in progress', fakeAsync(() => {
    create();
    const cancelled = jasmine.createSpy('cancelled');
    fixture.componentInstance.cancelled.subscribe(cancelled);
    fixture.componentInstance.onEscape();
    expect(cancelled).toHaveBeenCalledTimes(1);
    flush();
    tick();
  }));
});
