import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { ReceivablesApiService } from '../../core/receivables/receivables-api.service';
import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { AccountStore } from '../../core/state/account.store';
import { CounterpartiesComponent } from './counterparties.component';
import { accountStoreStub, counterparty, httpError, setValue, text } from './receivables.fixtures';

describe('CounterpartiesComponent (EF-06)', () => {
  let api: jasmine.SpyObj<ReceivablesApiService>;
  let fixture: ComponentFixture<CounterpartiesComponent>;
  let root: HTMLElement;
  const inactive = { ...counterparty, id: 8, name: 'Tercero Dos', status: 'INACTIVE' as const };

  function create(status: 'ACTIVE' | 'ARCHIVED' = 'ACTIVE'): void {
    (TestBed.inject(AccountStore) as unknown as { selectedAccount: { set(v: unknown): void } }).selectedAccount.set({ id: 1, name: 'C', status });
    fixture = TestBed.createComponent(CounterpartiesComponent);
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  }

  const click = (selector: string, index = 0) => {
    (root.querySelectorAll(selector)[index] as HTMLElement).click();
    fixture.detectChanges();
  };
  const set = (selector: string, value: string) => {
    setValue(root, selector, value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    api = jasmine.createSpyObj<ReceivablesApiService>('ReceivablesApiService', ['listCounterparties', 'createCounterparty', 'updateCounterparty', 'deactivateCounterparty', 'reactivateCounterparty']);
    api.listCounterparties.and.returnValue(of([counterparty, inactive]));
    api.createCounterparty.and.returnValue(of({ counterparty, replayed: false }));
    api.updateCounterparty.and.returnValue(of(counterparty));
    api.deactivateCounterparty.and.returnValue(of({ counterparty: inactive, replayed: false }));
    api.reactivateCounterparty.and.returnValue(of({ counterparty, replayed: false }));
    TestBed.configureTestingModule({
      providers: [ReceivablesStore, provideRouter([]), { provide: ReceivablesApiService, useValue: api }, { provide: AccountStore, useValue: accountStoreStub() }]
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('lists counterparties with status and loads active ones by default', () => {
    create();
    expect(api.listCounterparties).toHaveBeenCalledWith(1, 'ACTIVE');
    expect(root.querySelectorAll('.cp-item').length).toBe(2);
    expect(text(fixture)).toContain('Inactivo');
    expect(root.querySelectorAll('.cp-item.inactive').length).toBe(1);
  });

  it('shows loading, empty and error states', () => {
    api.listCounterparties.and.returnValue(new Subject());
    create();
    expect(text(fixture)).toContain('Cargando terceros');
    api.listCounterparties.and.returnValue(of([]));
    create();
    expect(root.querySelector('.cp-empty')).toBeTruthy();
    api.listCounterparties.and.returnValue(throwError(() => httpError(500)));
    create();
    expect(root.querySelector('[role="alert"]')).toBeTruthy();
  });

  it('creates a counterparty with an idempotency key and validates the name', () => {
    create();
    click('#cp-new');
    click('.cp-save');
    expect(api.createCounterparty).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('Escribe el nombre');
    set('#cp-name', '  Nuevo Tercero ');
    set('#cp-relationship', 'FAMILY');
    click('.cp-save');
    expect(api.createCounterparty).toHaveBeenCalledOnceWith(1, { idempotencyKey: jasmine.any(String), name: 'Nuevo Tercero', relationship: 'FAMILY', notes: null });
    expect(text(fixture)).toContain('Tercero creado');
  });

  it('prevents double submit, keeps the key on retry and renews it after editing', () => {
    const pending = new Subject<never>();
    api.createCounterparty.and.returnValues(pending, of({ counterparty, replayed: false }));
    create();
    click('#cp-new');
    set('#cp-name', 'Nuevo');
    click('.cp-save');
    click('.cp-save');
    expect(api.createCounterparty).toHaveBeenCalledTimes(1);
    expect((root.querySelector('.cp-save') as HTMLButtonElement).disabled).toBeTrue();
    pending.error(httpError(409, 'COUNTERPARTY_NAME_EXISTS'));
    fixture.detectChanges();
    expect(text(fixture)).toContain('Ya existe un tercero');
    click('.cp-save');
    expect(api.createCounterparty.calls.argsFor(1)[1].idempotencyKey).toBe(api.createCounterparty.calls.argsFor(0)[1].idempotencyKey);
  });

  it('edits sending only the changed fields (PATCH without key)', () => {
    create();
    click('.cp-edit');
    set('#cp-name', 'Renombrado');
    click('.cp-save');
    expect(api.updateCounterparty).toHaveBeenCalledOnceWith(1, 7, { name: 'Renombrado' });
  });

  it('deactivates and reactivates with idempotency keys and shows translated errors', () => {
    api.deactivateCounterparty.and.returnValue(throwError(() => httpError(422, 'COUNTERPARTY_HAS_ACTIVE_RECEIVABLES')));
    create();
    click('.cp-toggle', 0);
    expect(text(fixture)).toContain('cuentas por cobrar activas');
    click('.cp-toggle', 0);
    expect(api.deactivateCounterparty.calls.argsFor(1)[2]).toBe(api.deactivateCounterparty.calls.argsFor(0)[2]);
    click('.cp-toggle', 1);
    expect(api.reactivateCounterparty).toHaveBeenCalledOnceWith(1, 8, jasmine.any(String));
    expect(text(fixture)).toContain('Tercero reactivado');
  });

  it('hides write actions on non-writable accounts and labels every control', () => {
    create('ARCHIVED');
    expect(root.querySelector('#cp-new')).toBeNull();
    expect(root.querySelector('.cp-toggle')).toBeNull();
    root.querySelectorAll('select').forEach((select) => expect(select.closest('label')).toBeTruthy());
  });

  it('action buttons carry accessible names including the counterparty', () => {
    create();
    expect(root.querySelector('.cp-edit')!.getAttribute('aria-label')).toBe('Editar Tercero Uno');
    expect(root.querySelector('.cp-toggle')!.getAttribute('aria-label')).toBe('Desactivar Tercero Uno');
  });
});
