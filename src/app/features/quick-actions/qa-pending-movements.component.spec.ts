import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';

import { AutomationApiService } from '../../core/automation/automation-api.service';
import { PendingMovementView, PendingMovementsView, ResolvePendingResult } from '../../core/automation/automation.models';
import { AccountStore } from '../../core/state/account.store';
import { QaPendingMovementsComponent, pendingReasonText } from './qa-pending-movements.component';

describe('QaPendingMovementsComponent', () => {
  const expense: PendingMovementView = {
    messageId: 'm-1',
    kind: 'EXPENSE',
    date: '2026-12-20',
    amount: 45000,
    description: 'Cafe Juan',
    suggestedCategory: 'Comida',
    allowedCategories: ['Comida', 'Transporte'],
    participantId: 7,
    paymentMethodId: 3,
    financialAccountId: null,
    reason: 'NEW_MERCHANT_OR_PAYEE',
    canRegister: true
  };
  const income: PendingMovementView = { ...expense, messageId: 'm-2', kind: 'INCOME', description: 'Nomina', suggestedCategory: null, allowedCategories: ['Salario'], reason: 'INCOME_RULE_NOT_ALLOWED' };
  const view = (items: PendingMovementView[], extra: Partial<PendingMovementsView> = {}): PendingMovementsView => ({
    status: 'ACTIVE',
    writeAuthorized: true,
    halted: false,
    pendingCount: items.length,
    items,
    ...extra
  });

  function configure(initial: PendingMovementsView, resolveResult: Observable<ResolvePendingResult> = of({ outcome: 'REGISTERED', reason: null })) {
    let current = initial;
    const getPending = jasmine.createSpy('getPending').and.callFake(() => of(current));
    const resolve = jasmine.createSpy('resolve').and.callFake(() => resolveResult);
    TestBed.configureTestingModule({
      imports: [QaPendingMovementsComponent],
      providers: [
        { provide: AutomationApiService, useValue: { getPending, resolve } },
        { provide: AccountStore, useValue: { selectedAccountId: signal(1) } }
      ]
    });
    const fixture = TestBed.createComponent(QaPendingMovementsComponent);
    fixture.componentRef.setInput('participants', [{ id: 7, name: 'Ana' }]);
    fixture.componentRef.setInput('paymentMethods', [{ id: 3, name: 'Visa' }]);
    const counts: number[] = [];
    fixture.componentInstance.countChange.subscribe((count) => counts.push(count));
    fixture.detectChanges();

    return { fixture, getPending, resolve, counts, setNext: (next: PendingMovementsView) => (current = next) };
  }

  const q = (fixture: ComponentFixture<QaPendingMovementsComponent>, id: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const click = (fixture: ComponentFixture<QaPendingMovementsComponent>, id: string, index = 0) => {
    (Array.from((fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${id}"]`))[index] as HTMLButtonElement).click();
    fixture.detectChanges();
  };

  afterEach(() => TestBed.resetTestingModule());

  it('explains a disabled automation', () => {
    const { fixture } = configure(view([], { status: 'DISABLED', writeAuthorized: false }));

    expect(q(fixture, 'qa-pending-disabled')?.textContent).toContain('La automatización está deshabilitada');
    expect(q(fixture, 'qa-pending-retry')).toBeNull();
  });

  it('explains an unavailable automation and reloads on retry', () => {
    const { fixture, getPending } = configure(view([], { status: 'UNAVAILABLE' }));

    expect(q(fixture, 'qa-pending-unavailable')?.textContent).toContain('no está disponible en este momento');
    click(fixture, 'qa-pending-retry');

    expect(getPending).toHaveBeenCalledTimes(2);
  });

  it('shows the empty state', () => {
    const { fixture, counts } = configure(view([]));

    expect(q(fixture, 'qa-pending-empty')?.textContent).toContain('No hay movimientos por confirmar');
    expect(counts).toEqual([0]);
  });

  it('warns when writing is not authorized or the automation is halted', () => {
    const { fixture } = configure(view([expense], { writeAuthorized: false, halted: true }));

    expect(q(fixture, 'qa-pending-unauthorized')?.textContent).toContain('El registro autónomo no está autorizado');
    expect(q(fixture, 'qa-pending-halted')).not.toBeNull();
  });

  it('lists each movement with resolved names and the translated reason', () => {
    const { fixture, counts } = configure(view([expense]));
    const item = q(fixture, 'qa-pending-item') as HTMLElement;
    const text = item.textContent ?? '';

    expect(text).toContain('Gasto');
    expect(text).toContain('Ana');
    expect(text).toContain('Visa');
    expect(text).toContain('Comercio o beneficiario nuevo');
    expect((item.querySelector('input[type="text"]') as HTMLInputElement).value).toBe('Cafe Juan');
    expect((item.querySelector('select') as HTMLSelectElement).value).toBe('Comida');
    expect(counts).toEqual([1]);
  });

  it('treats fields omitted by the backend (null is not serialized) as absent', () => {
    const omitted = { ...income, financialAccountId: 9 } as Partial<PendingMovementView>;
    delete omitted.paymentMethodId;
    const { fixture } = configure(view([omitted as PendingMovementView]));
    const text = (q(fixture, 'qa-pending-item') as HTMLElement).textContent ?? '';

    expect(text).toContain('Cuenta financiera n.º 9');
    expect(text).not.toContain('undefined');
  });

  it('shows the remember checkbox only for expenses', () => {
    const { fixture } = configure(view([expense, income]));
    const items = (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="qa-pending-item"]');

    expect(items[0].querySelector('input[type="checkbox"]')).not.toBeNull();
    expect(items[1].querySelector('input[type="checkbox"]')).toBeNull();
  });

  it('offers only "No registrar" when the movement cannot be registered', () => {
    const { fixture } = configure(view([{ ...expense, canRegister: false }]));

    expect(q(fixture, 'qa-pending-register')).toBeNull();
    expect(q(fixture, 'qa-pending-dismiss')).not.toBeNull();
  });

  it('registers with the edited values, removes the item and reloads', () => {
    const { fixture, resolve, getPending, setNext } = configure(view([expense]));
    const item = q(fixture, 'qa-pending-item') as HTMLElement;
    const description = item.querySelector('input[type="text"]') as HTMLInputElement;
    description.value = 'Cafe del centro';
    description.dispatchEvent(new Event('input'));
    const select = item.querySelector('select') as HTMLSelectElement;
    select.value = 'Transporte';
    select.dispatchEvent(new Event('change'));
    const remember = item.querySelector('input[type="checkbox"]') as HTMLInputElement;
    remember.checked = true;
    remember.dispatchEvent(new Event('change'));
    setNext(view([]));
    click(fixture, 'qa-pending-register');

    expect(resolve).toHaveBeenCalledOnceWith(1, 'm-1', { action: 'REGISTER', description: 'Cafe del centro', category: 'Transporte', remember: true });
    expect(getPending).toHaveBeenCalledTimes(2);
    expect(q(fixture, 'qa-pending-item')).toBeNull();
    expect(q(fixture, 'qa-pending-feedback')?.textContent).toContain('registrado');
  });

  it('never sends remember for incomes', () => {
    const { fixture, resolve } = configure(view([income]));
    const select = q(fixture, 'qa-pending-item')?.querySelector('select') as HTMLSelectElement;
    select.value = 'Salario';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    click(fixture, 'qa-pending-register');

    expect(resolve.calls.mostRecent().args[2].remember).toBeFalse();
  });

  it('dismisses a movement', () => {
    const { fixture, resolve, setNext } = configure(view([expense]), of({ outcome: 'DISMISSED', reason: null }));
    setNext(view([]));
    click(fixture, 'qa-pending-dismiss');

    expect(resolve.calls.mostRecent().args[2].action).toBe('DISMISS');
    expect(q(fixture, 'qa-pending-item')).toBeNull();
    expect(q(fixture, 'qa-pending-feedback')?.textContent).toContain('descartado');
  });

  it('keeps a STILL_PENDING movement and shows the translated reason', () => {
    const { fixture } = configure(view([expense]), of({ outcome: 'STILL_PENDING', reason: 'CATEGORY_MISMATCH' }));
    click(fixture, 'qa-pending-register');

    expect(q(fixture, 'qa-pending-item')).not.toBeNull();
    expect(q(fixture, 'qa-pending-item-message')?.textContent).toContain('La categoría no coincide con el movimiento');
  });

  it('warns when the movement was clarified but not registered', () => {
    const { fixture, setNext } = configure(view([expense]), of({ outcome: 'NOT_REGISTERED', reason: 'NO_ACTIVE_GRANT' }));
    setNext(view([]));
    click(fixture, 'qa-pending-register');

    expect(q(fixture, 'qa-pending-feedback')?.textContent).toContain('Aclarado pero no registrado: No hay una autorización vigente');
  });

  it('warns about a duplicate', () => {
    const { fixture, setNext } = configure(view([expense]), of({ outcome: 'DUPLICATE', reason: null }));
    setNext(view([]));
    click(fixture, 'qa-pending-register');

    expect(q(fixture, 'qa-pending-feedback')?.textContent).toContain('ya estaba registrado');
  });

  it('treats UNCERTAIN as a warning: no success, no retry, item removed and list reloaded', () => {
    const { fixture, resolve, getPending, setNext } = configure(view([expense]), of({ outcome: 'UNCERTAIN', reason: null }));
    setNext(view([]));
    click(fixture, 'qa-pending-register');
    const feedback = q(fixture, 'qa-pending-feedback');

    expect(feedback?.textContent).toContain('No lo repitas');
    expect(feedback?.querySelector('.success')).toBeNull();
    expect(feedback?.querySelector('.notice')).not.toBeNull();
    expect(q(fixture, 'qa-pending-item')).toBeNull();
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(getPending).toHaveBeenCalledTimes(2);
  });

  it('shows an error for FAILED and for HTTP errors without retrying', () => {
    const failed = configure(view([expense]), of({ outcome: 'FAILED', reason: null }));
    click(failed.fixture, 'qa-pending-register');
    expect(q(failed.fixture, 'qa-pending-item-message')?.textContent).toContain('No se pudo completar la acción');
    TestBed.resetTestingModule();

    const http = configure(view([expense]), throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'AUTOMATION_RESOLUTION_REJECTED', message: 'La categoría no es válida.' } })));
    click(http.fixture, 'qa-pending-register');
    expect(q(http.fixture, 'qa-pending-item-message')?.textContent).toContain('La categoría no es válida.');
    expect(http.resolve).toHaveBeenCalledTimes(1);
    TestBed.resetTestingModule();

    const remember = configure(view([expense]), throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'AUTOMATION_RESOLUTION_REJECTED', message: 'Resolution rejected: REMEMBER_CATEGORY_NOT_AUTHORIZED' } })));
    click(remember.fixture, 'qa-pending-register');
    expect(q(remember.fixture, 'qa-pending-item-message')?.textContent).toContain('desmarcando la opción Recordar');
    TestBed.resetTestingModule();

    const gone = configure(view([expense]), throwError(() => new HttpErrorResponse({ status: 404 })));
    click(gone.fixture, 'qa-pending-dismiss');
    expect(q(gone.fixture, 'qa-pending-item-message')?.textContent).toContain('ya no está en la cola');
  });

  it('disables the movement actions while a resolution is in flight and sends only once', () => {
    const pending = new Subject<ResolvePendingResult>();
    const { fixture, resolve } = configure(view([expense]), pending);
    click(fixture, 'qa-pending-register');

    expect((q(fixture, 'qa-pending-register') as HTMLButtonElement).disabled).toBeTrue();
    expect((q(fixture, 'qa-pending-dismiss') as HTMLButtonElement).disabled).toBeTrue();
    (q(fixture, 'qa-pending-register') as HTMLButtonElement).click();
    fixture.componentInstance.resolve(expense, 'DISMISS');

    expect(resolve).toHaveBeenCalledTimes(1);
    pending.next({ outcome: 'STILL_PENDING', reason: 'WITHDRAWAL' });
    pending.complete();
    fixture.detectChanges();

    expect((q(fixture, 'qa-pending-register') as HTMLButtonElement).disabled).toBeFalse();
  });

  it('translates known reason codes (with suffix) and falls back to the raw code', () => {
    expect(pendingReasonText('AUTH_FAILED:401')).toBe('Falló la autorización');
    expect(pendingReasonText('RECIPIENT_UNKNOWN')).toBe('No se pudo identificar al destinatario');
    expect(pendingReasonText('OWNER_PRODUCT_MISMATCH')).toBe('El destinatario no coincide con el titular del producto bancario');
    expect(pendingReasonText('SHADOW')).toContain('modo de prueba');
    expect(pendingReasonText('SOMETHING_NEW')).toBe('SOMETHING_NEW');
  });
});
