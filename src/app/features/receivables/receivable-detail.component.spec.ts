import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { ReceivablesApiService } from '../../core/receivables/receivables-api.service';
import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { AccountStore } from '../../core/state/account.store';
import { ReceivableDetailComponent } from './receivable-detail.component';
import { accountStoreStub, httpError, movement, receivable, setValue, text, unknownDateReceivable } from './receivables.fixtures';

describe('ReceivableDetailComponent (EF-06)', () => {
  let api: jasmine.SpyObj<ReceivablesApiService>;
  let fixture: ComponentFixture<ReceivableDetailComponent>;
  let root: HTMLElement;

  const movements = [
    movement({ id: 1, type: 'OPENING_BALANCE', capitalAmount: 4000000, interestAmount: null, date: { date: null, precision: 'UNKNOWN' }, cashEffect: 'NONE' }),
    movement({ id: 2, type: 'COLLECTION', cashEffect: 'CASH_INFLOW' }),
    movement({ id: 3, status: 'CANCELLED', cancelKind: 'CANCELLED', cancelReason: 'Se registró dos veces', date: { date: '2026-01-01', precision: 'YEAR' } }),
    movement({ id: 4, status: 'CANCELLED', cancelKind: 'REPLACED', cancelReason: 'Corrección de monto' }),
    movement({ id: 5, cashEffect: 'NONE', cashNoneReason: 'ALREADY_RECORDED_ELSEWHERE', cashReferenceKind: 'EXTERNAL_DOCUMENT', cashReferenceText: 'Recibo 99', paymentMethodId: null, participantId: null }),
    movement({ id: 6, cashEffect: 'NONE', cashNoneReason: 'ALREADY_RECORDED_ELSEWHERE', cashReferenceKind: 'EF_EXPENSE', cashReferenceId: 44 })
  ];

  function create(status: 'ACTIVE' | 'ARCHIVED' = 'ACTIVE'): void {
    (TestBed.inject(AccountStore) as unknown as { selectedAccount: { set(v: unknown): void } }).selectedAccount.set({ id: 1, name: 'Cuenta sintética', status });
    fixture = TestBed.createComponent(ReceivableDetailComponent);
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  }

  const click = (selector: string) => {
    (root.querySelector(selector) as HTMLElement).click();
    fixture.detectChanges();
  };

  beforeEach(() => {
    api = jasmine.createSpyObj<ReceivablesApiService>('ReceivablesApiService', ['getReceivable', 'listMovements', 'listTerms', 'cancelMovement', 'cancelReceivable']);
    api.getReceivable.and.returnValue(of(receivable));
    api.listMovements.and.returnValue(of(movements));
    api.listTerms.and.returnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        ReceivablesStore,
        provideRouter([]),
        { provide: ReceivablesApiService, useValue: api },
        { provide: AccountStore, useValue: accountStoreStub() },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ receivableId: '5' }) } } },
        { provide: AccountsApiService, useValue: { listMembers: () => of([{ participantId: 2, displayName: 'Ana', email: 'a@x.co', status: 'ACTIVE' }]) } },
        { provide: CatalogsApiService, useValue: { listPaymentMethods: () => of({ content: [{ id: 3, name: 'Efectivo' }] }) } }
      ]
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('shows outstanding principal highlighted and the other figures separated', () => {
    create();
    expect(root.querySelector('.figure.main')!.textContent).toContain('Capital pendiente actual');
    expect(root.querySelector('.fig-outstanding')!.textContent).toMatch(/3\.749\.999,50/);
    expect(root.querySelector('.fig-recovered')!.textContent).toMatch(/1\.250\.000,50/);
    expect(root.querySelector('.fig-interest')!.textContent).toMatch(/80\.000,00/);
    const content = text(fixture);
    expect(content).toContain('Capital original reportado (informativo)');
    expect(content).toContain('Diferencia histórica inferida — no confirmada');
    expect(content).toContain('no son liquidez');
  });

  it('progress bar uses recovered / (opening + disbursed) only, and shows no bar without collections', () => {
    create();
    const bar = root.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('25'); // 1.250.000,5 / 5.000.000 = 25 %
    expect(bar.getAttribute('aria-label')).toBe('Recuperado desde el registro');

    api.getReceivable.and.returnValue(of(unknownDateReceivable));
    create();
    expect(root.querySelector('[role="progressbar"]')).toBeNull();
    expect(text(fixture)).toContain('Aún sin cobros registrados');
    expect(text(fixture)).toContain('Sin fecha');
    expect(text(fixture)).not.toContain('Diferencia histórica');
  });

  it('shows partial origin precision as-is (never as an exact date)', () => {
    create();
    expect(text(fixture)).toContain('Origen: mar 2024 (solo mes)');
    expect(text(fixture)).not.toContain('2024-03-01');
  });

  it('lists all movements including cancelled and replaced, with reasons, dimmed', () => {
    create();
    const items = root.querySelectorAll('.mv-item');
    expect(items.length).toBe(6);
    const content = text(fixture);
    expect(content).toContain('Saldo de apertura');
    expect(content).toContain('Anulado');
    expect(content).toContain('Reemplazado');
    expect(content).toContain('Se registró dos veces');
    expect(content).toContain('2026 (solo año)');
    expect(root.querySelectorAll('.mv-item.inactive').length).toBe(2);
    expect(root.querySelectorAll('.mv-replace').length).toBe(4);
  });

  it('presents external references as declared, not verified, and EF references with their id', () => {
    create();
    const refs = Array.from(root.querySelectorAll('.mv-reference')).map((el) => el.textContent);
    expect(refs[0]).toContain('declarado, no verificado');
    expect(refs[0]).toContain('Recibo 99');
    expect(refs[1]).toBe('Gasto de Easy Finance n.º 44');
  });

  it('keeps a permanent notice that the cash effect is not part of the general cashflow', () => {
    create();
    expect(root.querySelector('.rd-cash-notice')!.textContent).toContain('NO se incluye en el flujo de caja general');
  });

  it('shows loading, empty and error states', () => {
    api.getReceivable.and.returnValue(new Subject());
    create();
    expect(text(fixture)).toContain('Cargando cuenta por cobrar');

    api.getReceivable.and.returnValue(throwError(() => httpError(404, 'RECEIVABLE_NOT_FOUND')));
    create();
    expect(root.querySelector('[role="alert"]')!.textContent).toContain('no existe');
    expect(root.querySelector('.rd-retry')).toBeTruthy();

    api.getReceivable.and.returnValue(of(receivable));
    api.listMovements.and.returnValue(of([]));
    create();
    expect(root.querySelector('.rd-empty')).toBeTruthy();
  });

  it('does not offer cancelling the opening movement (the backend still enforces it)', () => {
    api.listMovements.and.returnValue(of([movement({ id: 1, type: 'OPENING_BALANCE', status: 'ACTIVE' }), movement({ id: 2, type: 'COLLECTION', status: 'ACTIVE' })]));
    create();
    const cancels = Array.from(root.querySelectorAll('.mv-cancel'));
    expect(cancels.length).toBe(1);
    expect(cancels[0].getAttribute('aria-label')).toContain('2');
  });

  it('hides write actions for archived accounts', () => {
    create('ARCHIVED');
    expect(root.querySelector('#rd-collect')).toBeNull();
    expect(root.querySelector('.mv-cancel')).toBeNull();
    expect(root.querySelector('#rd-cancel')).toBeNull();
  });

  it('opens the collection form with preview step', () => {
    create();
    click('#rd-collect');
    expect(root.querySelector('ef-movement-form')).toBeTruthy();
    expect(text(fixture)).toContain('Registrar cobro');
    expect(root.querySelector('.mf-preview')).toBeTruthy();
  });

  it('cancels a movement with a mandatory reason and a stable idempotency key', () => {
    api.cancelMovement.and.returnValue(of({ movement: movement(), receivable }));
    create();
    click('.mv-cancel');
    expect(root.querySelector('[role="alertdialog"]')).toBeTruthy();
    click('.reason-confirm');
    expect(api.cancelMovement).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('5 y 500 caracteres');
    setValue(root, '.reason-input', 'Registrado por error');
    fixture.detectChanges();
    click('.reason-confirm');
    expect(api.cancelMovement).toHaveBeenCalledOnceWith(1, 5, 2, jasmine.any(String), 'Registrado por error');
    expect(text(fixture)).toContain('Movimiento anulado');
  });

  it('shows translated blocking errors when cancelling and reuses the key on retry', () => {
    api.cancelMovement.and.returnValues(throwError(() => httpError(422, 'MOVEMENT_CANCEL_WOULD_MAKE_BALANCE_NEGATIVE')), of({ movement: movement(), receivable }));
    create();
    click('.mv-cancel');
    setValue(root, '.reason-input', 'Registrado por error');
    click('.reason-confirm');
    expect(text(fixture)).toContain('ya hay cobros posteriores');
    click('.reason-confirm');
    expect(api.cancelMovement.calls.argsFor(1)[3]).toBe(api.cancelMovement.calls.argsFor(0)[3]);
  });

  it('ignores a second click while the cancellation is in flight', () => {
    api.cancelMovement.and.returnValue(new Subject());
    create();
    click('.mv-cancel');
    setValue(root, '.reason-input', 'Registrado por error');
    click('.reason-confirm');
    click('.reason-confirm');
    expect(api.cancelMovement).toHaveBeenCalledTimes(1);
    expect((root.querySelector('.reason-confirm') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('cancels the receivable with reason and shows an annulled state', () => {
    api.cancelReceivable.and.returnValue(of({ receivable: { ...receivable, state: 'CANCELLED', cancelReason: 'Duplicada' }, replayed: false }));
    create();
    click('#rd-cancel');
    setValue(root, '.reason-input', 'Cuenta duplicada');
    click('.reason-confirm');
    expect(api.cancelReceivable).toHaveBeenCalledOnceWith(1, 5, jasmine.any(String), 'Cuenta duplicada');
    expect(text(fixture)).toContain('Anulada');
    expect(root.querySelector('#rd-collect')).toBeNull();
  });

  it('opens the replacement form for an active movement', () => {
    create();
    click('.mv-replace');
    expect(text(fixture)).toContain('Reemplazar movimiento');
    expect(text(fixture)).toContain('Motivo del reemplazo');
  });

  it('tabs expose roles and switch to terms', () => {
    create();
    expect(root.querySelector('[role="tablist"]')).toBeTruthy();
    expect(root.querySelector('#rd-tab-movements')!.getAttribute('aria-selected')).toBe('true');
    click('#rd-tab-terms');
    expect(root.querySelector('ef-receivable-terms')).toBeTruthy();
    expect(api.listTerms).toHaveBeenCalled();
  });
});
