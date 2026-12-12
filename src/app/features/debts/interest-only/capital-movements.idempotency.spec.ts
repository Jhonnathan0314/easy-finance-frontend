import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';

import { AnalyticsStore } from '../../../core/analytics/analytics.store';
import { DebtsApiService } from '../../../core/debts/debts-api.service';
import { DebtsStore } from '../../../core/debts/debts.store';
import { CreateCapitalMovementResponse } from '../../../shared/models';
import { CapitalMovementsComponent } from './capital-movements.component';
import { additionalMovement, initialMovement, interestOnlyDebt } from './interest-only.fixtures';

/** Idempotencia / doble envío de ampliaciones, y teclado / foco del panel de movimientos de capital. */
describe('CapitalMovementsComponent idempotency, keyboard and focus', () => {
  let api: jasmine.SpyObj<DebtsApiService>;
  let fixture: ComponentFixture<CapitalMovementsComponent>;
  let component: CapitalMovementsComponent;
  const created: CreateCapitalMovementResponse = { movement: { ...additionalMovement, id: 3 }, debt: interestOnlyDebt };

  const el = () => fixture.nativeElement as HTMLElement;
  const button = (label: string) => Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === label) as HTMLButtonElement | undefined;

  function click(label: string): void {
    const found = button(label);
    expect(found).withContext(`botón «${label}»`).toBeTruthy();
    found!.click();
    fixture.detectChanges();
  }

  function openAndFill(amount = 10000000): void {
    click('Registrar ampliación de capital');
    component.form.patchValue({ amount });
    fixture.detectChanges();
    click('Continuar');
  }

  function keyOn(target: Element, key: string, init: KeyboardEventInit = {}): void {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
    fixture.detectChanges();
  }

  beforeEach(() => {
    localStorage.clear();
    api = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', ['listCapitalMovements', 'createCapitalMovement', 'cancelCapitalMovement', 'getDebt']);
    api.listCapitalMovements.and.returnValue(of([initialMovement, additionalMovement]));
    api.getDebt.and.returnValue(of(interestOnlyDebt));
    api.createCapitalMovement.and.returnValue(of(created));
    TestBed.configureTestingModule({
      providers: [DebtsStore, { provide: DebtsApiService, useValue: api }, { provide: AnalyticsStore, useValue: { clear: () => undefined } }]
    });
    fixture = TestBed.createComponent(CapitalMovementsComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('debt', interestOnlyDebt);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.nativeElement.remove();
    TestBed.resetTestingModule();
  });

  describe('idempotencyKey', () => {
    it('sends a key between 8 and 100 characters', () => {
      openAndFill();
      click('Confirmar ampliación');

      const request = api.createCapitalMovement.calls.mostRecent().args[2];
      expect(request.idempotencyKey?.length).toBeGreaterThanOrEqual(8);
      expect(request.idempotencyKey?.length).toBeLessThanOrEqual(100);
    });

    it('reuses the same key when retrying the SAME submission after an error', () => {
      api.createCapitalMovement.and.returnValue(throwError(() => ({ status: 503 })));
      openAndFill();
      click('Confirmar ampliación');
      const first = api.createCapitalMovement.calls.mostRecent().args[2].idempotencyKey;

      click('Continuar');
      click('Confirmar ampliación');
      const second = api.createCapitalMovement.calls.mostRecent().args[2].idempotencyKey;

      expect(api.createCapitalMovement).toHaveBeenCalledTimes(2);
      expect(second).toBe(first);
    });

    it('regenerates the key when the content changes', () => {
      api.createCapitalMovement.and.returnValue(throwError(() => ({ status: 503 })));
      openAndFill(10000000);
      click('Confirmar ampliación');
      const first = api.createCapitalMovement.calls.mostRecent().args[2].idempotencyKey;

      component.form.patchValue({ amount: 12000000 });
      fixture.detectChanges();
      click('Continuar');
      click('Confirmar ampliación');

      expect(api.createCapitalMovement.calls.mostRecent().args[2].idempotencyKey).not.toBe(first);
    });

    it('regenerates the key after a success and when the form is opened again', () => {
      openAndFill();
      click('Confirmar ampliación');
      const first = api.createCapitalMovement.calls.mostRecent().args[2].idempotencyKey;

      openAndFill();
      click('Confirmar ampliación');
      const second = api.createCapitalMovement.calls.mostRecent().args[2].idempotencyKey;

      expect(second).not.toBe(first);
    });

    it('treats a repeated submission answered with 200 (existing movement) exactly like a 201', () => {
      // El cliente HTTP no distingue 200 de 201: ambos devuelven el mismo cuerpo con el movimiento ya existente.
      api.createCapitalMovement.and.returnValues(of(created), of(created));
      openAndFill();
      click('Confirmar ampliación');
      expect(el().textContent).toContain('Ampliación registrada');
      expect(component.showForm()).toBeFalse();
      expect(api.listCapitalMovements).toHaveBeenCalled();
    });

    it('explains an idempotency conflict (409) in Spanish and keeps the key unchanged', () => {
      api.createCapitalMovement.and.returnValue(throwError(() => ({ status: 409, error: { code: 'CAPITAL_MOVEMENT_IDEMPOTENCY_CONFLICT', message: 'Conflict' } })));
      openAndFill();
      click('Confirmar ampliación');

      expect(el().textContent).toContain('vuelve a abrirlo');
      expect(el().textContent).not.toContain('CAPITAL_MOVEMENT_IDEMPOTENCY_CONFLICT');
    });
  });

  describe('idempotencyKey is mandatory (never a request without it)', () => {
    const sentKeys = () => api.createCapitalMovement.calls.allArgs().map((args) => args[2].idempotencyKey);

    it('always sends a non-empty key: first submit, retry after an error, and after reopening the form', () => {
      api.createCapitalMovement.and.returnValues(throwError(() => ({ status: 503 })), throwError(() => ({ status: 503 })), of(created), of(created));
      openAndFill();
      click('Confirmar ampliación');
      click('Continuar');
      click('Confirmar ampliación');
      click('Continuar');
      click('Confirmar ampliación');
      openAndFill();
      click('Confirmar ampliación');

      const keys = sentKeys();
      expect(keys.length).toBe(4);
      keys.forEach((key) => {
        expect(typeof key).toBe('string');
        expect((key as string).length).toBeGreaterThanOrEqual(8);
        expect((key as string).length).toBeLessThanOrEqual(100);
      });
    });

    it('still sends a key if the stored one was lost', () => {
      openAndFill();
      (component as unknown as { idempotencyKey: string }).idempotencyKey = '';
      click('Confirmar ampliación');

      expect(sentKeys()[0]).toBeTruthy();
    });

    it('shows a clear Spanish message for a 400 VALIDATION_ERROR about idempotencyKey', () => {
      api.createCapitalMovement.and.returnValue(
        throwError(() => ({ status: 400, error: { code: 'VALIDATION_ERROR', message: 'Validation failed', details: [{ field: 'idempotencyKey', message: 'must not be blank' }] } }))
      );
      openAndFill();
      click('Confirmar ampliación');

      expect(el().textContent).toContain('No se pudo identificar la solicitud. Cierra el formulario y vuelve a intentarlo.');
      expect(el().textContent).not.toContain('must not be blank');
    });
  });

  describe('approximate dates are not shown as exact days', () => {
    it('confirmation shows «Aprox. mes año» for an approximate date, the full day for exact and «Fecha desconocida» otherwise', () => {
      click('Registrar ampliación de capital');
      component.form.patchValue({ amount: 5000, datePrecision: 'APPROXIMATE', movementDate: '2025-12-01' });
      fixture.detectChanges();
      click('Continuar');
      expect(el().querySelector('.confirm-date')?.textContent).toContain('Aprox. dic 2025');
      expect(el().querySelector('.confirm-date')?.textContent).not.toContain('2025-12-01');

      click('Editar');
      component.form.patchValue({ datePrecision: 'EXACT', movementDate: '2025-12-10' });
      fixture.detectChanges();
      click('Continuar');
      expect(el().querySelector('.confirm-date')?.textContent).toContain('2025-12-10');

      click('Editar');
      component.form.patchValue({ datePrecision: 'UNKNOWN' });
      fixture.detectChanges();
      click('Continuar');
      expect(el().querySelector('.confirm-date')?.textContent).toContain('Fecha desconocida');
    });

    it('the history never contains the ISO day of an approximate movement', () => {
      expect(el().textContent).toContain('Aprox. dic 2025');
      expect(el().textContent).not.toContain('2025-12-01');
    });

    it('explains in the form that an approximate date is shown as month and year', () => {
      click('Registrar ampliación de capital');
      component.form.patchValue({ datePrecision: 'APPROXIMATE' });
      fixture.detectChanges();

      expect(el().textContent).toContain('se mostrará solo el mes y el año');
    });
  });

  describe('double submission guard', () => {
    it('disables the confirm button while the request is in flight and ignores a second click', () => {
      const pending = new Subject<CreateCapitalMovementResponse>();
      api.createCapitalMovement.and.returnValue(pending);
      openAndFill();

      const confirm = button('Confirmar ampliación')!;
      confirm.click();
      fixture.detectChanges();

      expect(api.createCapitalMovement).toHaveBeenCalledTimes(1);
      expect(button('Guardando…')?.disabled).toBeTrue();
      component.confirmCreate();
      expect(api.createCapitalMovement).toHaveBeenCalledTimes(1);

      pending.next(created);
      pending.complete();
      fixture.detectChanges();
      expect(component.submitting()).toBeFalse();
    });
  });

  describe('keyboard and focus', () => {
    it('moves focus to the amount field when the form opens and back to the trigger on Escape', fakeAsync(() => {
      const trigger = button('Registrar ampliación de capital')!;
      trigger.focus();
      trigger.click();
      fixture.detectChanges();
      tick();
      fixture.detectChanges();

      expect(document.activeElement).toBe(el().querySelector('input[formControlName="amount"]'));

      keyOn(document.activeElement!, 'Escape');
      tick();
      fixture.detectChanges();

      expect(component.showForm()).toBeFalse();
      expect(document.activeElement?.id).toBe('cm-open-form');
      flush();
    }));

    it('Escape on the confirmation goes back to editing (does not close the form)', fakeAsync(() => {
      click('Registrar ampliación de capital');
      tick();
      component.form.patchValue({ amount: 5 });
      fixture.detectChanges();
      click('Continuar');
      tick();
      fixture.detectChanges();

      expect(document.activeElement?.textContent?.trim()).toBe('Confirmar ampliación');
      keyOn(document.activeElement!, 'Escape');
      tick();

      expect(component.confirming()).toBeFalse();
      expect(component.showForm()).toBeTrue();
      flush();
    }));

    it('Enter in the amount field submits the form (goes to the confirmation)', () => {
      click('Registrar ampliación de capital');
      component.form.patchValue({ amount: 7 });
      fixture.detectChanges();
      const form = el().querySelector('form.cm-form') as HTMLFormElement;
      form.dispatchEvent(new Event('submit'));
      fixture.detectChanges();

      expect(component.confirming()).toBeTrue();
      expect(el().querySelector('[role="alertdialog"]')).toBeTruthy();
    });

    it('cancel confirmation: focuses the safe button, Escape closes it and returns focus to «Anular»', fakeAsync(() => {
      const anular = button('Anular')!;
      anular.focus();
      anular.click();
      fixture.detectChanges();
      tick();

      expect(document.activeElement?.textContent?.trim()).toBe('Volver');
      keyOn(document.activeElement!, 'Escape');
      tick();
      fixture.detectChanges();

      expect(component.cancelling()).toBeNull();
      expect(document.activeElement?.getAttribute('data-cancel-id')).toBe('2');
      flush();
    }));

    it('keeps a logical tab order: amount, precision, (date), cash effect, reason, notes, then actions', () => {
      click('Registrar ampliación de capital');
      const order = Array.from(el().querySelectorAll('form.cm-form input, form.cm-form select, form.cm-form textarea, form.cm-form button'))
        .map((n) => (n.getAttribute('formControlName') ?? n.textContent?.trim()) as string);

      expect(order).toEqual(['amount', 'datePrecision', 'cashEffect', 'cashEffect', 'cashNoneReason', 'notes', 'Continuar', 'Cancelar']);
      expect(el().querySelectorAll('[tabindex]:not([tabindex="-1"]):not([tabindex="0"])').length).toBe(0);
    });

    it('exposes labelled regions and live messages for assistive technology', () => {
      click('Registrar ampliación de capital');
      const form = el().querySelector('form.cm-form')!;
      expect(form.getAttribute('aria-labelledby')).toBe('cm-form-title');
      expect(el().querySelector('#cm-form-title')).toBeTruthy();

      component.form.patchValue({ amount: 5 });
      fixture.detectChanges();
      click('Continuar');
      const dialog = el().querySelector('[role="alertdialog"]')!;
      expect(dialog.getAttribute('aria-labelledby')).toBe('cm-confirm-title');
      expect(dialog.getAttribute('aria-describedby')).toBe('cm-confirm-desc');

      api.createCapitalMovement.and.returnValue(of(created));
      click('Confirmar ampliación');
      const status = el().querySelector('[role="status"][aria-live="polite"]');
      expect(status?.textContent).toContain('Ampliación registrada');
    });

    it('shows a loading text while the list loads', () => {
      const pending = new Subject<never[]>();
      api.listCapitalMovements.and.returnValue(pending);
      fixture.componentRef.setInput('debt', { ...interestOnlyDebt, id: 8 });
      fixture.detectChanges();

      expect(el().textContent).toContain('Cargando movimientos…');
      pending.next([]);
      pending.complete();
      fixture.detectChanges();
      expect(el().textContent).not.toContain('Cargando movimientos…');
    });
  });
});
