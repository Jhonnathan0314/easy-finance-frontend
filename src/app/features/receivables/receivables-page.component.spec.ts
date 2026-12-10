import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { ReceivablesApiService } from '../../core/receivables/receivables-api.service';
import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { AccountStore } from '../../core/state/account.store';
import { RecPage, ReceivableView } from '../../shared/models';
import { ReceivablesPageComponent, isModuleUnavailable } from './receivables-page.component';
import { accountStoreStub, httpError, receivable, setValue, summary, text, unknownDateReceivable } from './receivables.fixtures';

describe('ReceivablesPageComponent (EF-06)', () => {
  let api: jasmine.SpyObj<ReceivablesApiService>;
  let fixture: ComponentFixture<ReceivablesPageComponent>;
  let root: HTMLElement;
  const page = (items: ReceivableView[]): RecPage<ReceivableView> => ({ items, page: 0, size: 20, totalElements: items.length, totalPages: 1 });

  function create(status: 'ACTIVE' | 'ARCHIVED' = 'ACTIVE'): void {
    (TestBed.inject(AccountStore) as unknown as { selectedAccount: { set(v: unknown): void } }).selectedAccount.set({ id: 1, name: 'Cuenta sintética', status });
    fixture = TestBed.createComponent(ReceivablesPageComponent);
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<ReceivablesApiService>('ReceivablesApiService', ['listReceivables', 'getSummary']);
    api.listReceivables.and.returnValue(of(page([receivable, unknownDateReceivable])));
    api.getSummary.and.returnValue(of(summary));
    TestBed.configureTestingModule({
      providers: [ReceivablesStore, provideRouter([]), { provide: ReceivablesApiService, useValue: api }, { provide: AccountStore, useValue: accountStoreStub() }]
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('states that receivables are not liquidity or bank balance', () => {
    create();
    expect(text(fixture)).toContain('no son liquidez');
    expect(text(fixture)).toContain('saldo bancario');
  });

  it('lists cards with outstanding, recovered-since-registration and interest collected as separate figures', () => {
    create();
    const cards = root.querySelectorAll('.card');
    expect(cards.length).toBe(2);
    const first = cards[0].textContent!.replace(/\s+/g, ' ');
    expect(first).toContain('Préstamo sintético');
    expect(first).toContain('Tercero Uno');
    expect(first).toContain('Capital pendiente actual');
    expect(first).toMatch(/3\.749\.999,50/);
    expect(first).toContain('Recuperado desde el registro');
    expect(first).toMatch(/1\.250\.000,50/);
    expect(first).toContain('Intereses cobrados (registrados)');
    expect(first).toMatch(/80\.000,00/);
    expect(api.listReceivables).toHaveBeenCalledWith(1, jasmine.objectContaining({ state: 'ACTIVE', sort: 'outstanding', descending: true }));
  });

  it('shows the summary with outstanding highlighted and recovered/interest separated, plus period notes', () => {
    create();
    expect(root.querySelector('.figure.main')!.textContent).toContain('Capital pendiente');
    expect(root.querySelector('.sum-recovered')!.textContent).toMatch(/1\.250\.000,50/);
    expect(root.querySelector('.sum-interest')!.textContent).toMatch(/80\.000,00/);
    expect(text(fixture)).toContain('no son liquidez ni saldo bancario');
    expect(text(fixture)).toContain('NO se incluye en el flujo de caja general');
    expect(text(fixture)).toContain('2026-02 (aprox.)');
    expect(text(fixture)).toContain('sin sin fecha'.replace('sin sin', 'sin'));
  });

  it('shows loading states', () => {
    api.listReceivables.and.returnValue(new Subject());
    api.getSummary.and.returnValue(new Subject());
    create();
    expect(text(fixture)).toContain('Cargando cuentas por cobrar');
    expect(text(fixture)).toContain('Cargando resumen');
    expect(root.querySelector('[role="status"][aria-live="polite"]')).toBeTruthy();
  });

  it('shows an empty state with a call to action', () => {
    api.listReceivables.and.returnValue(of(page([])));
    create();
    expect(root.querySelector('.rp-empty')!.textContent).toContain('No hay cuentas por cobrar');
    expect(root.querySelector('.rp-new')).toBeTruthy();
  });

  it('shows a translated error with retry', () => {
    api.listReceivables.and.returnValues(throwError(() => httpError(403, 'ACCOUNT_NOT_ACTIVE')), of(page([receivable])));
    create();
    expect(root.querySelector('[role="alert"]')!.textContent).toContain('no está activa');
    (root.querySelector('.rp-retry') as HTMLElement).click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.card').length).toBe(1);
  });

  it('degrades to «Módulo no disponible» when the backend has no receivables endpoint', () => {
    api.listReceivables.and.returnValue(throwError(() => httpError(404)));
    create();
    expect(text(fixture)).toContain('Módulo no disponible');
    expect(root.querySelector('.cards')).toBeNull();
    expect(isModuleUnavailable(httpError(404))).toBeTrue();
    expect(isModuleUnavailable(httpError(404, 'RECEIVABLE_NOT_FOUND'))).toBeFalse();
    expect(isModuleUnavailable(httpError(500))).toBeFalse();
  });

  it('hides creation for non-writable accounts', () => {
    create('ARCHIVED');
    expect(root.querySelector('.rp-new')).toBeNull();
    expect(text(fixture)).toContain('solo puedes consultar');
  });

  it('reloads with the selected state and sort', () => {
    create();
    setValue(root, '#rp-state', 'PAID');
    expect(api.listReceivables.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ state: 'PAID' }));
    setValue(root, '#rp-sort', 'name-asc');
    expect(api.listReceivables.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ sort: 'name', descending: false }));
    setValue(root, '#rp-state', '');
    expect(api.listReceivables.calls.mostRecent().args[1]?.state).toBeNull();
  });

  it('controls have labels (select elements wrapped in label)', () => {
    create();
    root.querySelectorAll('select').forEach((select) => expect(select.closest('label')).withContext(select.id).toBeTruthy());
  });
});
