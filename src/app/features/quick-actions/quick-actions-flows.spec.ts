import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AnalyticsStore } from '../../core/analytics/analytics.store';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { DebtsApiService } from '../../core/debts/debts-api.service';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { ReceivablesApiService } from '../../core/receivables/receivables-api.service';
import { AccountStore } from '../../core/state/account.store';
import { DebtResponseDto, MovementResult } from '../../shared/models';
import { canRegisterDebtPayment } from '../debts/debt-payment-form.logic';
import { ADMIN_PARTICIPANT, MEMBER_PARTICIPANT, fund, fundsProviders, movement as fundMovement } from '../funds/funds.fixtures';
import { movement as recMovement, previewResult, receivable, setValue } from '../receivables/receivables.fixtures';
import { QaCollectionComponent } from './qa-collection.component';
import { QaDebtPaymentComponent } from './qa-debt-payment.component';
import { QaFundMovementComponent } from './qa-fund-movement.component';

const q = (fixture: ComponentFixture<unknown>, selector: string) => (fixture.nativeElement as HTMLElement).querySelector(selector) as HTMLElement | null;
const text = (fixture: ComponentFixture<unknown>) => ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

function accountProviders(options: { archived?: boolean } = {}) {
  const account = { id: 1, name: 'Casa', description: null, status: options.archived ? 'ARCHIVED' : 'ACTIVE', currentUserRole: 'ACCOUNT_ADMIN', createdAt: '', updatedAt: '' };

  return [
    { provide: AccountStore, useValue: { selectedAccountId: signal(1), selectedAccount: signal(account), selectedAccountArchived: signal(!!options.archived) } },
    { provide: AuthStore, useValue: { user: signal({ participantId: 7 }) } },
    { provide: LiquidityStore, useValue: { isMethodForeign: () => false, loadMethodAccess: () => undefined } },
    {
      provide: AccountsApiService,
      useValue: { listMembers: () => of([{ participantId: 7, email: 'owner@example.com', displayName: 'Owner', role: 'ACCOUNT_ADMIN', status: 'ACTIVE', joinedAt: '' }]) }
    },
    {
      provide: CatalogsApiService,
      useValue: {
        listCategories: () => of({ content: [{ id: 3, accountId: 1, name: 'Mercado', description: null, type: 'EXPENSE', status: 'ACTIVE', createdAt: '', updatedAt: '' }], page: 0, size: 100, totalElements: 1, totalPages: 1 }),
        listPaymentMethods: () => of({ content: [{ id: 3, accountId: 1, name: 'Efectivo', description: null, type: 'CASH', status: 'ACTIVE', createdAt: '', updatedAt: '' }], page: 0, size: 100, totalElements: 1, totalPages: 1 })
      }
    }
  ];
}

describe('Acciones rápidas · Pago de deuda', () => {
  const debt = (partial: Partial<DebtResponseDto> = {}): DebtResponseDto => ({
    id: 1, accountId: 1, participantId: 7, originExpenseId: null, sourceType: 'MANUAL', name: 'Laptop', description: null, totalAmount: 1200000, totalCurrency: 'COP',
    scheduledTotalAmount: 1440000, remainingAmount: 800000, remainingCurrency: 'COP', installmentCount: 12, installmentAmount: 100000, installmentCurrency: 'COP',
    startDate: '2026-05-12', endDate: null, state: 'ACTIVE', notes: null, createdAt: '', updatedAt: '', ...partial
  });
  let api: jasmine.SpyObj<DebtsApiService>;
  let fixture: ComponentFixture<QaDebtPaymentComponent>;

  function setup(debts: DebtResponseDto[], options: { archived?: boolean } = {}) {
    localStorage.clear();
    api = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', ['listDebts', 'registerPayment', 'listPayments', 'checkPossibleDuplicatePayment']);
    api.listDebts.and.returnValue(of({ content: debts, page: 0, size: 100, totalElements: debts.length, totalPages: 1 }));
    api.listPayments.and.returnValue(of({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
    api.checkPossibleDuplicatePayment.and.returnValue(of({ possibleMatches: [] }) as never);
    api.registerPayment.and.callFake((_a, _d, request) =>
      of({ payment: { id: 2 }, debt: debt({ remainingAmount: 800000 - request.capitalAmount }), createdExpenseId: request.createExpense ? 21 : null }) as never
    );
    TestBed.configureTestingModule({
      imports: [QaDebtPaymentComponent],
      providers: [...accountProviders(options), { provide: DebtsApiService, useValue: api }, { provide: AnalyticsStore, useValue: { clear: () => undefined } }]
    });
    fixture = TestBed.createComponent(QaDebtPaymentComponent);
    fixture.detectChanges();
  }

  function choose(id: string): void {
    const select = q(fixture, '[data-testid="qa-debt-select"]') as HTMLSelectElement;
    select.value = id;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  const paymentForm = () => (fixture.debugElement.query((d) => d.name === 'ef-debt-payment-form').componentInstance as { paymentForm: { patchValue(v: object): void }; save(): void });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('solo ofrece deudas ACTIVE con saldo pendiente y muestra el saldo', () => {
    setup([debt(), debt({ id: 2, name: 'Pagada', state: 'PAID', remainingAmount: 0 }), debt({ id: 3, name: 'Sin saldo', remainingAmount: 0 })]);

    expect(api.listDebts).toHaveBeenCalledWith(1, jasmine.objectContaining({ state: 'ACTIVE' }));
    const options = Array.from((q(fixture, '[data-testid="qa-debt-select"]') as HTMLSelectElement).options).map((o) => o.textContent?.trim());
    expect(options.length).toBe(2);
    expect(options[1]).toMatch(/Laptop · pendiente .*800\.000/);
    expect(q(fixture, 'ef-debt-payment-form')).toBeNull();
    choose('1');
    expect(q(fixture, '[data-testid="qa-debt-summary"]')?.textContent).toMatch(/800\.000/);
    expect(q(fixture, 'ef-debt-payment-form')).not.toBeNull();
  });

  it('muestra un mensaje claro cuando no hay deudas elegibles', () => {
    setup([debt({ state: 'PAID', remainingAmount: 0 })]);

    expect(q(fixture, '[data-testid="qa-debt-empty"]')?.textContent).toContain('No hay deudas activas');
    expect(q(fixture, '[data-testid="qa-debt-select"]')).toBeNull();
  });

  it('con la cuenta archivada ninguna deuda admite pagos (misma regla que Deudas)', () => {
    setup([debt()], { archived: true });
    expect(q(fixture, '[data-testid="qa-debt-empty"]')).not.toBeNull();
    expect(canRegisterDebtPayment('ARCHIVED', debt())).toBeFalse();
    expect(canRegisterDebtPayment('ACTIVE', debt({ state: 'PAID' }))).toBeFalse();
    expect(canRegisterDebtPayment('ACTIVE', debt())).toBeTrue();
  });

  it('muestra el error de carga con reintento', () => {
    setup([]);
    api.listDebts.and.returnValue(throwError(() => ({ status: 500, error: { code: 'INTERNAL_ERROR', message: 'x' } })));
    fixture.componentInstance.load();
    fixture.detectChanges();

    expect(q(fixture, '[data-testid="qa-debt-error"]')).not.toBeNull();
  });

  it('envía la misma petición que Deudas (pago de cuota con interés) y refresca la lista al guardar', () => {
    setup([debt()]);
    const done = jasmine.createSpy('done');
    fixture.componentInstance.done.subscribe(done);
    choose('1');
    paymentForm().paymentForm.patchValue({ capitalAmount: 80000, interestAmount: 20000, paymentDate: '2026-12-10' });
    paymentForm().save();

    expect(api.registerPayment).toHaveBeenCalledOnceWith(1, 1, {
      paymentType: 'INSTALLMENT',
      capitalAmount: 80000,
      interestAmount: 20000,
      paymentDate: '2026-12-10',
      notes: null,
      createExpense: false,
      cashflowTreatment: 'CASH_OUTFLOW'
    });
    expect(done).toHaveBeenCalledWith('Pago registrado.');
    expect(api.listDebts).toHaveBeenCalledTimes(2);
  });

  it('abono a capital fuerza interés 0, medio de pago y ya descontado respetan las reglas del módulo', () => {
    setup([debt()]);
    choose('1');
    paymentForm().paymentForm.patchValue({ paymentType: 'CAPITAL_PAYMENT', capitalAmount: 50000, interestAmount: 5000, paymentDate: '2026-12-10', cashPaymentMethodId: 3 });
    paymentForm().save();
    expect(api.registerPayment.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ paymentType: 'CAPITAL_PAYMENT', interestAmount: 0, paymentMethodId: 3, cashflowTreatment: 'CASH_OUTFLOW' }));

    choose('1');
    paymentForm().paymentForm.patchValue({ capitalAmount: 10000, paymentDate: '2026-12-10', cashPaymentMethodId: 3 });
    paymentForm().paymentForm.patchValue({ alreadyWithheld: true });
    paymentForm().save();
    const request = api.registerPayment.calls.mostRecent().args[2];
    expect(request.cashflowTreatment).toBe('ALREADY_WITHHELD');
    expect(request.createExpense).toBeFalse();
    expect(request.paymentMethodId).toBeUndefined();
  });

  it('crea el gasto asociado solo cuando se elige ese modo y exige categoría, medio y descripción', () => {
    setup([debt()]);
    choose('1');
    paymentForm().paymentForm.patchValue({ capitalAmount: 100000, paymentDate: '2026-12-10', createExpense: true });
    paymentForm().save();
    expect(api.registerPayment).not.toHaveBeenCalled();

    paymentForm().paymentForm.patchValue({ categoryId: 3, paymentMethodId: 3, expenseDescription: ' Cuota laptop ' });
    paymentForm().save();
    expect(api.registerPayment.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ createExpense: true, categoryId: 3, paymentMethodId: 3, expenseDescription: 'Cuota laptop' }));
  });

  it('rechaza un capital mayor al saldo pendiente sin llamar a la API y muestra el mensaje', () => {
    setup([debt()]);
    choose('1');
    paymentForm().paymentForm.patchValue({ capitalAmount: 800001, paymentDate: '2026-12-10' });
    paymentForm().save();
    fixture.detectChanges();

    expect(api.registerPayment).not.toHaveBeenCalled();
    expect(q(fixture, '[data-testid="debt-payment-error"]')?.textContent).toContain('saldo pendiente');
  });

  it('un error del servidor se muestra junto al formulario y no cierra ni emite done', () => {
    setup([debt()]);
    const done = jasmine.createSpy('done');
    fixture.componentInstance.done.subscribe(done);
    api.registerPayment.and.returnValue(throwError(() => ({ status: 422, error: { code: 'DEBT_PAYMENT_EXCEEDS_REMAINING', message: 'x' } })));
    choose('1');
    paymentForm().paymentForm.patchValue({ capitalAmount: 1000, paymentDate: '2026-12-10' });
    paymentForm().save();
    fixture.detectChanges();

    expect(done).not.toHaveBeenCalled();
    expect(q(fixture, '[data-testid="debt-payment-store-error"]')).not.toBeNull();
    expect(q(fixture, 'ef-debt-payment-form')).not.toBeNull();
  });

  it('Cancelar cierra sin guardar', () => {
    setup([debt()]);
    const closed = jasmine.createSpy('closed');
    fixture.componentInstance.closed.subscribe(closed);
    choose('1');
    (q(fixture, '[data-testid="debt-payment-cancel"]') as HTMLButtonElement).click();

    expect(closed).toHaveBeenCalled();
    expect(api.registerPayment).not.toHaveBeenCalled();
  });
});

describe('Acciones rápidas · Movimiento de fondo', () => {
  let fixture: ComponentFixture<QaFundMovementComponent>;

  function setup(funds = [fund()], options: Parameters<typeof fundsProviders>[0] = {}) {
    const ctx = fundsProviders(options);
    ctx.api.list.and.returnValue(of(funds));
    ctx.api.registerMovement.and.returnValue(of({ movement: fundMovement(), fund: funds[0] ?? fund(), replayed: false }));
    TestBed.configureTestingModule({ imports: [QaFundMovementComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(QaFundMovementComponent);
    fixture.detectChanges();
    return ctx;
  }

  function choose(id: string): void {
    const select = q(fixture, '[data-testid="qa-fund-select"]') as HTMLSelectElement;
    select.value = id;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  it('ADMIN: ofrece solo fondos ACTIVE (carga con filtro ACTIVE) y muestra saldo, estado y tipos permitidos', () => {
    const { api } = setup([fund(), fund({ id: 2, name: 'Cerrado', state: 'CLOSED' })]);

    expect(api.list).toHaveBeenCalledWith(1, jasmine.objectContaining({ state: 'ACTIVE' }));
    const options = Array.from((q(fixture, '[data-testid="qa-fund-select"]') as HTMLSelectElement).options).map((o) => o.textContent?.trim());
    expect(options.length).toBe(2);
    expect(options[1]).toContain('SOAT 2027');
    choose('1');
    const summary = q(fixture, '[data-testid="qa-fund-summary"]')?.textContent ?? '';
    expect(summary).toMatch(/300\.000/);
    expect(summary).toContain('Activo');
    expect(summary).toMatch(/Aporte|Aportar/i);
    expect(Array.from((q(fixture, '[data-testid="movement-type"]') as HTMLSelectElement).options).length).toBe(4);
  });

  it('MEMBER: en un fondo familiar solo puede aportar; fondos individuales ajenos no se ofrecen', () => {
    setup([fund({ id: 1 }), fund({ id: 2, name: 'Ajeno', scope: 'INDIVIDUAL', ownerParticipantId: ADMIN_PARTICIPANT }), fund({ id: 3, name: 'Mío', scope: 'INDIVIDUAL', ownerParticipantId: MEMBER_PARTICIPANT })], { role: 'ACCOUNT_MEMBER' });

    const options = Array.from((q(fixture, '[data-testid="qa-fund-select"]') as HTMLSelectElement).options).map((o) => o.textContent?.trim());
    expect(options.some((o) => o?.includes('Ajeno'))).toBeFalse();
    expect(options.some((o) => o?.includes('Mío'))).toBeTrue();
    choose('1');
    expect(Array.from((q(fixture, '[data-testid="movement-type"]') as HTMLSelectElement).options).length).toBe(1);
    choose('3');
    expect(Array.from((q(fixture, '[data-testid="movement-type"]') as HTMLSelectElement).options).length).toBe(4);
  });

  it('MEMBER no ve un fondo cuya cuenta retenida es ajena', () => {
    setup([fund({ id: 4, name: 'Retenido', scope: 'INDIVIDUAL', ownerParticipantId: MEMBER_PARTICIPANT, heldFinancialAccountId: 11, held: { financialAccountId: 11, name: 'Banco', ownerParticipantId: ADMIN_PARTICIPANT } as never })], { role: 'ACCOUNT_MEMBER' });

    expect(q(fixture, '[data-testid="qa-fund-empty"]')).not.toBeNull();
  });

  it('cuenta archivada o sin fondos elegibles: mensaje claro y sin selector', () => {
    setup([fund()], { archived: true });
    expect(q(fixture, '[data-testid="qa-fund-empty"]')?.textContent).toContain('No hay fondos activos');
    expect(q(fixture, '[data-testid="qa-fund-select"]')).toBeNull();
  });

  it('envía la misma petición que Fondos (aporte virtual con clave de idempotencia) y refresca la lista y el resumen', () => {
    const { api } = setup();
    const done = jasmine.createSpy('done');
    fixture.componentInstance.done.subscribe(done);
    choose('1');
    const form = fixture.debugElement.query((d) => d.name === 'ef-fund-movement-form').componentInstance as { form: { patchValue(v: object): void }; submit(): void };
    form.form.patchValue({ amount: 100_000, date: '2026-12-10' });
    form.submit();

    const [accountId, fundId, request] = api.registerMovement.calls.mostRecent().args;
    expect([accountId, fundId]).toEqual([1, 1]);
    expect(request).toEqual(jasmine.objectContaining({ movementType: 'CONTRIBUTION', amount: 100_000, movementDate: '2026-12-10', fundingMode: 'VIRTUAL', transferId: null, expenseId: null }));
    expect(request.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect(done).toHaveBeenCalledWith('Movimiento registrado.');
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(api.summary).toHaveBeenCalled();
  });

  it('un error del servidor se muestra en el formulario y no emite done', () => {
    const { api } = setup();
    const done = jasmine.createSpy('done');
    fixture.componentInstance.done.subscribe(done);
    api.registerMovement.and.returnValue(throwError(() => ({ status: 422, error: { code: 'FUND_INSUFFICIENT_BALANCE', message: 'x', details: [] } })));
    choose('1');
    const form = fixture.debugElement.query((d) => d.name === 'ef-fund-movement-form').componentInstance as { form: { patchValue(v: object): void }; submit(): void };
    form.form.patchValue({ type: 'WITHDRAWAL', amount: 5, date: '2026-12-10' });
    form.submit();
    fixture.detectChanges();

    expect(done).not.toHaveBeenCalled();
    expect(q(fixture, '[data-testid="movement-error"]')).not.toBeNull();
  });

  it('muestra el error de carga con reintento', () => {
    const { api } = setup();
    api.list.and.returnValue(throwError(() => ({ status: 500, error: { code: 'INTERNAL_ERROR', message: 'x' } })));
    fixture.componentInstance.load();
    fixture.detectChanges();

    expect(q(fixture, '[data-testid="qa-fund-error"]')).not.toBeNull();
  });
});

describe('Acciones rápidas · Registrar cobro', () => {
  let api: jasmine.SpyObj<ReceivablesApiService>;
  let fixture: ComponentFixture<QaCollectionComponent>;
  const result: MovementResult = { movement: recMovement(), replaced: null, receivable, warnings: [], replayed: false };

  function setup(items = [receivable], options: { archived?: boolean } = {}) {
    api = jasmine.createSpyObj<ReceivablesApiService>('ReceivablesApiService', ['listReceivables', 'previewMovement', 'registerMovement']);
    api.listReceivables.and.returnValue(of({ items, page: 0, size: 100, totalElements: items.length, totalPages: 1 }));
    api.previewMovement.and.returnValue(of(previewResult));
    api.registerMovement.and.returnValue(of(result));
    TestBed.configureTestingModule({ imports: [QaCollectionComponent], providers: [...accountProviders(options), { provide: ReceivablesApiService, useValue: api }] });
    fixture = TestBed.createComponent(QaCollectionComponent);
    fixture.detectChanges();
  }

  function choose(id: string): void {
    const select = q(fixture, '[data-testid="qa-collection-select"]') as HTMLSelectElement;
    select.value = id;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  const set = (control: string, value: string) => {
    setValue(fixture.nativeElement, `[formcontrolname="${control}"]`, value);
    fixture.detectChanges();
  };

  afterEach(() => TestBed.resetTestingModule());

  it('solo ofrece cuentas por cobrar ACTIVE con saldo pendiente y lo muestra', () => {
    setup([receivable, { ...receivable, id: 8, name: 'Saldada', state: 'PAID', amounts: { ...receivable.amounts, outstandingPrincipal: 0 } }]);

    expect(api.listReceivables).toHaveBeenCalledWith(1, jasmine.objectContaining({ state: 'ACTIVE' }));
    const options = Array.from((q(fixture, '[data-testid="qa-collection-select"]') as HTMLSelectElement).options).map((o) => o.textContent?.trim());
    expect(options.length).toBe(2);
    expect(options[1]).toMatch(/^Préstamo sintético · pendiente .*3\.749\.999,50$/);
    choose('5');
    expect(q(fixture, '[data-testid="qa-collection-summary"]')?.textContent).toMatch(/3\.749\.999,50/);
    expect(q(fixture, '[data-testid="qa-collection-summary"]')?.textContent).toContain('Deudor: Tercero Uno');
    expect(q(fixture, 'ef-movement-form')).not.toBeNull();
  });

  it('cuenta archivada o sin cuentas elegibles: mensaje claro', () => {
    setup([receivable], { archived: true });
    expect(q(fixture, '[data-testid="qa-collection-empty"]')?.textContent).toContain('No hay cuentas por cobrar activas');
  });

  it('registra el cobro con vista previa, previewHash e idempotencia igual que el detalle y emite done', () => {
    setup();
    const done = jasmine.createSpy('done');
    fixture.componentInstance.done.subscribe(done);
    choose('5');
    set('capitalAmount', '250000.50');
    set('interestAmount', '20000');
    set('date', '2026-02-10');
    set('paymentMethodId', '3');
    set('participantId', '7');
    (q(fixture, '.mf-preview') as HTMLElement).click();
    fixture.detectChanges();
    expect(api.previewMovement).toHaveBeenCalledOnceWith(1, 5, jasmine.objectContaining({ type: 'COLLECTION', capitalAmount: 250000.5, interestAmount: 20000, cashEffect: 'CASH_INFLOW', paymentMethodId: 3, participantId: 7, date: '2026-02-10', datePrecision: 'EXACT' }));
    (q(fixture, '.mf-confirm') as HTMLElement).click();
    fixture.detectChanges();

    expect(api.registerMovement).toHaveBeenCalledTimes(1);
    const [accountId, receivableId, body] = api.registerMovement.calls.mostRecent().args;
    expect([accountId, receivableId]).toEqual([1, 5]);
    expect(body.previewHash).toBe('hash-abc-123');
    expect(body.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect(body.movement).toEqual(jasmine.objectContaining({ type: 'COLLECTION', capitalAmount: 250000.5 }));
    // El cobro no crea ingresos por su cuenta: no hay ninguna llamada a ingresos (solo la API de cuentas por cobrar).
    expect(api.registerMovement).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith('Movimiento registrado.');
  });

  it('un error de la vista previa se muestra en el formulario', () => {
    setup();
    api.previewMovement.and.returnValue(throwError(() => ({ status: 422, error: { code: 'VALIDATION_ERROR', message: 'x', details: [] } })));
    choose('5');
    set('capitalAmount', '1000');
    set('date', '2026-02-10');
    set('paymentMethodId', '3');
    set('participantId', '7');
    (q(fixture, '.mf-preview') as HTMLElement).click();
    fixture.detectChanges();

    expect(q(fixture, '.ef-form-error')).not.toBeNull();
    expect(q(fixture, '.mf-confirm') && (q(fixture, '.mf-confirm') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('muestra el error de carga con reintento', () => {
    setup();
    api.listReceivables.and.returnValue(throwError(() => ({ status: 500, error: { code: 'INTERNAL_ERROR', message: 'x' } })));
    fixture.componentInstance.load();
    fixture.detectChanges();

    expect(q(fixture, '[data-testid="qa-collection-error"]')).not.toBeNull();
  });
});

describe('Acciones rápidas · selectores con muchos registros y tecla Esc', () => {
  const debtOf = (id: number, name = `Deuda ${id}`): DebtResponseDto => ({
    id, accountId: 1, participantId: 7, originExpenseId: null, sourceType: 'MANUAL', name, description: null, totalAmount: 1200000, totalCurrency: 'COP',
    scheduledTotalAmount: 1440000, remainingAmount: 800000, remainingCurrency: 'COP', installmentCount: 12, installmentAmount: 100000, installmentCurrency: 'COP',
    startDate: '2026-05-12', endDate: null, state: 'ACTIVE', notes: null, createdAt: '', updatedAt: ''
  });
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

  function setupDebts(totalPages: number, perPage = 100) {
    localStorage.clear();
    const api = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', ['listDebts', 'listPayments', 'checkPossibleDuplicatePayment']);
    api.listDebts.and.callFake((_a, filters) => {
      const page = filters?.page ?? 0;
      const start = page * perPage + 1;
      const last = page === totalPages - 1 && totalPages < 60 ? start + Math.max(perPage / 2, 1) - 1 : start + perPage - 1;

      return of({ content: range(start, last).map((id) => debtOf(id, id === 150 ? 'Hipoteca Ñandú' : `Deuda ${id}`)), page, size: 100, totalElements: totalPages < 60 ? (totalPages - 1) * perPage + Math.max(perPage / 2, 1) : totalPages * perPage, totalPages }) as never;
    });
    api.listPayments.and.returnValue(of({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
    api.checkPossibleDuplicatePayment.and.returnValue(of({ possibleMatches: [] }) as never);
    TestBed.configureTestingModule({ imports: [QaDebtPaymentComponent], providers: [...accountProviders(), { provide: DebtsApiService, useValue: api }, { provide: AnalyticsStore, useValue: { clear: () => undefined } }] });
    const fixture = TestBed.createComponent(QaDebtPaymentComponent);
    fixture.detectChanges();

    return { api, fixture };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('deudas: carga todas las páginas (más de 100) sin duplicados ni omisiones', () => {
    const { api, fixture } = setupDebts(3);

    expect(api.listDebts.calls.allArgs().map(([, filters]) => [filters?.page, filters?.size, filters?.sort])).toEqual([[0, 100, 'id,asc'], [1, 100, 'id,asc'], [2, 100, 'id,asc']]);
    const values = Array.from((q(fixture, '[data-testid="qa-debt-select"]') as HTMLSelectElement).options).map((o) => o.value).filter(Boolean);
    expect(values.length).toBe(250);
    expect(new Set(values).size).toBe(250);
    expect(values[0]).toBe('1');
    expect(values[249]).toBe('250');
    expect(q(fixture, '[data-testid="qa-debt-truncated"]')).toBeNull();
  });

  it('deudas: el buscador filtra sin tildes, conserva la seleccionada y avisa si nada coincide', () => {
    const { fixture } = setupDebts(2);
    const search = () => q(fixture, '[data-testid="qa-debt-search"]') as HTMLInputElement;
    const options = () => Array.from((q(fixture, '[data-testid="qa-debt-select"]') as HTMLSelectElement).options).map((o) => o.textContent?.trim()).filter((t) => t && !t.startsWith('Selecciona'));

    expect(search()).not.toBeNull();
    search().value = 'hipoteca nandu';
    search().dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(options().length).toBe(1);
    expect(options()[0]).toContain('Hipoteca Ñandú');

    search().value = 'zzz';
    search().dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(options().length).toBe(0);
    expect(q(fixture, '[data-testid="qa-debt-no-match"]')).not.toBeNull();
  });

  it('deudas: con pocos registros no se muestra el buscador', () => {
    const { fixture } = setupDebts(1, 4);

    expect(q(fixture, '[data-testid="qa-debt-search"]')).toBeNull();
  });

  it('deudas: el tope de seguridad limita las páginas y lo avisa', () => {
    const { api, fixture } = setupDebts(60);

    expect(api.listDebts.calls.count()).toBe(50);
    expect(q(fixture, '[data-testid="qa-debt-truncated"]')).not.toBeNull();
  });

  it('deudas: Esc cierra el panel del selector; con texto en la búsqueda primero la limpia', () => {
    const { fixture } = setupDebts(2);
    const closed = jasmine.createSpy('closed');
    fixture.componentInstance.closed.subscribe(closed);
    const search = q(fixture, '[data-testid="qa-debt-search"]') as HTMLInputElement;

    search.value = 'Deuda 1';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(closed).not.toHaveBeenCalled();
    expect(search.value).toBe('');

    (q(fixture, '[data-testid="qa-debt-select"]') as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('deudas: Esc dentro del formulario oficial no lo duplica desde el panel', () => {
    const { fixture } = setupDebts(1, 4);
    const closed = jasmine.createSpy('closed');
    fixture.componentInstance.closed.subscribe(closed);
    const select = q(fixture, '[data-testid="qa-debt-select"]') as HTMLSelectElement;
    select.value = '1';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    (q(fixture, 'ef-debt-payment-form form') as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(closed.calls.count()).toBeLessThanOrEqual(1);
  });

  it('cobros: carga todas las páginas y busca por nombre o deudor', () => {
    const makeReceivable = (id: number) => ({ ...receivable, id, name: `Préstamo ${id}`, counterpartyName: id === 130 ? 'Zulma Pérez' : 'Cliente' });
    const api = jasmine.createSpyObj<ReceivablesApiService>('ReceivablesApiService', ['listReceivables', 'previewMovement', 'registerMovement']);
    api.listReceivables.and.callFake(((_a: number, filters: { page?: number }) => {
      const page = filters?.page ?? 0;
      const items = (page === 0 ? range(1, 100) : range(101, 140)).map(makeReceivable);

      return of({ items, page, size: 100, totalElements: 140, totalPages: 2 });
    }) as never);
    TestBed.configureTestingModule({ imports: [QaCollectionComponent], providers: [...accountProviders(), { provide: ReceivablesApiService, useValue: api }] });
    const fixture = TestBed.createComponent(QaCollectionComponent);
    fixture.detectChanges();

    expect(api.listReceivables).toHaveBeenCalledTimes(2);
    const select = q(fixture, '[data-testid="qa-collection-select"]') as HTMLSelectElement;
    expect(Array.from(select.options).filter((o) => o.value).length).toBe(140);
    const search = q(fixture, '[data-testid="qa-collection-search"]') as HTMLInputElement;
    search.value = 'zulma';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(Array.from(select.options).filter((o) => o.value).map((o) => o.value)).toEqual(['130']);
  });

  it('cobros: si el orden del servidor solapa páginas, repite con otro orden y une sin duplicados ni omisiones', () => {
    const makeReceivable = (id: number) => ({ ...receivable, id, name: `Préstamo ${id}`, counterpartyName: 'Cliente' });
    const api = jasmine.createSpyObj<ReceivablesApiService>('ReceivablesApiService', ['listReceivables', 'previewMovement', 'registerMovement']);
    api.listReceivables.and.callFake(((_a: number, filters: { page?: number; sort?: string }) => {
      const page = filters?.page ?? 0;
      // Orden por saldo inestable: la página 1 repite ids de la 0 y omite 91-100; por nombre es consistente.
      const ids = filters?.sort === 'name' ? (page === 0 ? range(1, 100) : range(101, 110)) : page === 0 ? range(1, 100) : range(91, 100).concat(range(101, 105));

      return of({ items: ids.slice(0, page === 0 ? 100 : 15).map(makeReceivable), page, size: 100, totalElements: 110, totalPages: 2 });
    }) as never);
    TestBed.configureTestingModule({ imports: [QaCollectionComponent], providers: [...accountProviders(), { provide: ReceivablesApiService, useValue: api }] });
    const fixture = TestBed.createComponent(QaCollectionComponent);
    fixture.detectChanges();

    const values = Array.from((q(fixture, '[data-testid="qa-collection-select"]') as HTMLSelectElement).options).map((o) => o.value).filter(Boolean);
    expect(values.length).toBe(110);
    expect(new Set(values).size).toBe(110);
    expect(q(fixture, '[data-testid="qa-collection-truncated"]')).toBeNull();
  });

  it('deudas: si aun así hay páginas solapadas deduplica y avisa de la lista incompleta', () => {
    localStorage.clear();
    const api = jasmine.createSpyObj<DebtsApiService>('DebtsApiService', ['listDebts', 'listPayments', 'checkPossibleDuplicatePayment']);
    api.listDebts.and.callFake((_a, filters) => {
      const page = filters?.page ?? 0;
      const ids = page === 0 ? range(1, 100) : range(95, 120);

      return of({ content: ids.map((id) => debtOf(id)), page, size: 100, totalElements: 130, totalPages: 2 }) as never;
    });
    api.listPayments.and.returnValue(of({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
    TestBed.configureTestingModule({ imports: [QaDebtPaymentComponent], providers: [...accountProviders(), { provide: DebtsApiService, useValue: api }, { provide: AnalyticsStore, useValue: { clear: () => undefined } }] });
    const fixture = TestBed.createComponent(QaDebtPaymentComponent);
    fixture.detectChanges();

    const values = Array.from((q(fixture, '[data-testid="qa-debt-select"]') as HTMLSelectElement).options).map((o) => o.value).filter(Boolean);
    expect(values.length).toBe(120);
    expect(new Set(values).size).toBe(120);
    expect(q(fixture, '[data-testid="qa-debt-truncated"]')).not.toBeNull();
  });

  it('fondos: Esc cierra el panel del selector', () => {
    const ctx = fundsProviders({});
    ctx.api.list.and.returnValue(of([fund()]));
    TestBed.configureTestingModule({ imports: [QaFundMovementComponent], providers: ctx.providers });
    const fixture = TestBed.createComponent(QaFundMovementComponent);
    fixture.detectChanges();
    const closed = jasmine.createSpy('closed');
    fixture.componentInstance.closed.subscribe(closed);

    (q(fixture, '[data-testid="qa-fund-select"]') as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(closed).toHaveBeenCalledTimes(1);
  });
});
