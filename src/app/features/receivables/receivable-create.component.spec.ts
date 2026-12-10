import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { ReceivablesApiService } from '../../core/receivables/receivables-api.service';
import { ReceivablesStore } from '../../core/receivables/receivables.store';
import { AccountStore } from '../../core/state/account.store';
import { ReceivableCreateComponent } from './receivable-create.component';
import { accountStoreStub, counterparty, httpError, receivable, setValue, text } from './receivables.fixtures';

describe('ReceivableCreateComponent (EF-06)', () => {
  let api: jasmine.SpyObj<ReceivablesApiService>;
  let fixture: ComponentFixture<ReceivableCreateComponent>;
  let root: HTMLElement;

  function create(status: 'ACTIVE' | 'ARCHIVED' = 'ACTIVE'): void {
    (TestBed.inject(AccountStore) as unknown as { selectedAccount: { set(v: unknown): void } }).selectedAccount.set({ id: 1, name: 'C', status });
    fixture = TestBed.createComponent(ReceivableCreateComponent);
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  }

  const set = (selector: string, value: string) => {
    setValue(root, selector, value);
    fixture.detectChanges();
  };
  const submit = () => {
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  function fillBasics(): void {
    set('#rc-counterparty', '7');
    set('#rc-owner', '2');
    set('#rc-name', 'Préstamo sintético');
    set('[formcontrolname="capitalAmount"]', '4000000');
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<ReceivablesApiService>('ReceivablesApiService', ['listCounterparties', 'createReceivable']);
    api.listCounterparties.and.returnValue(of([counterparty, { ...counterparty, id: 9, name: 'Inactivo', status: 'INACTIVE' }]));
    api.createReceivable.and.returnValue(of({ receivable, replayed: false }));
    TestBed.configureTestingModule({
      providers: [
        ReceivablesStore,
        provideRouter([]),
        { provide: ReceivablesApiService, useValue: api },
        { provide: AccountStore, useValue: accountStoreStub() },
        { provide: AccountsApiService, useValue: { listMembers: () => of([{ participantId: 2, displayName: 'Ana', email: 'a@x.co', status: 'ACTIVE' }]) } },
        { provide: CatalogsApiService, useValue: { listPaymentMethods: () => of({ content: [{ id: 3, name: 'Efectivo' }] }) } }
      ]
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('offers only active counterparties and participants', () => {
    create();
    const options = Array.from(root.querySelectorAll('#rc-counterparty option')).map((o) => o.textContent!.trim());
    expect(options).toContain('Tercero Uno');
    expect(options).not.toContain('Inactivo');
    expect(root.querySelectorAll('#rc-owner option').length).toBe(2);
  });

  it('blocks submission with validation errors and does not call the API', () => {
    create();
    submit();
    expect(api.createReceivable).not.toHaveBeenCalled();
    expect(root.querySelector('ul[role="alert"]')!.textContent).toContain('Elige el tercero');
  });

  it('creates from an opening balance with unknown date and NONE cash effect, without terms', () => {
    create();
    fillBasics();
    submit();
    const request = api.createReceivable.calls.mostRecent().args[1];
    expect(request).toEqual(
      jasmine.objectContaining({
        counterpartyId: 7,
        ownerParticipantId: 2,
        name: 'Préstamo sintético',
        originatedPrecision: 'UNKNOWN',
        originatedDate: null,
        reportedOriginalPrincipal: null,
        priorRecoveryEvidence: null,
        initialTerms: null
      })
    );
    expect(request.origin).toEqual({ type: 'OPENING_BALANCE', capitalAmount: 4000000, date: null, datePrecision: 'UNKNOWN', cashEffect: 'NONE', notes: null });
    expect(request.idempotencyKey.length).toBeGreaterThanOrEqual(8);
  });

  it('sends reported original principal, evidence, partial origin date and original terms', () => {
    create();
    fillBasics();
    set('#rc-reported', '6000000');
    set('[formcontrolname="priorRecoveryEvidence"]', 'DOCUMENTED');
    set('[formcontrolname="originatedPrecision"]', 'YEAR');
    set('[formcontrolname="originatedDate"]', '2023');
    set('[formcontrolname="withTerms"]', 'on');
    (root.querySelector('[formcontrolname="withTerms"]') as HTMLInputElement).click();
    fixture.detectChanges();
    set('[formcontrolname="reason"]', 'Pacto verbal');
    submit();
    const request = api.createReceivable.calls.mostRecent().args[1];
    expect(request.reportedOriginalPrincipal).toBe(6000000);
    expect(request.priorRecoveryEvidence).toBe('DOCUMENTED');
    expect(request.originatedDate).toBe('2023-01-01');
    expect(request.originatedPrecision).toBe('YEAR');
    expect(request.initialTerms).toEqual(jasmine.objectContaining({ scope: 'ORIGINAL', reason: 'Pacto verbal' }));
  });

  it('a new loan requires cash data and sends DISBURSEMENT with cash outflow', () => {
    create();
    fillBasics();
    set('#rc-origin', 'DISBURSEMENT');
    set('[formcontrolname="capitalAmount"]', '500000');
    set('[formcontrolname="date"]', '2026-02-01');
    submit();
    expect(api.createReceivable).not.toHaveBeenCalled();
    set('[formcontrolname="paymentMethodId"]', '3');
    set('[formcontrolname="participantId"]', '2');
    submit();
    expect(api.createReceivable.calls.mostRecent().args[1].origin).toEqual(
      jasmine.objectContaining({ type: 'DISBURSEMENT', capitalAmount: 500000, cashEffect: 'CASH_OUTFLOW', paymentMethodId: 3, participantId: 2, date: '2026-02-01', datePrecision: 'EXACT' })
    );
  });

  it('rejects a reported principal with more than two decimals instead of rounding', () => {
    create();
    fillBasics();
    set('#rc-reported', '100.999');
    submit();
    expect(api.createReceivable).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('2 decimales');
  });

  it('navigates to the detail after creating; prevents double submit and keeps the key on retry', () => {
    const pending = new Subject<never>();
    api.createReceivable.and.returnValues(pending, of({ receivable, replayed: false }));
    create();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fillBasics();
    submit();
    submit();
    expect(api.createReceivable).toHaveBeenCalledTimes(1);
    expect((root.querySelector('.rc-save') as HTMLButtonElement).disabled).toBeTrue();
    pending.error(httpError(422, 'COUNTERPARTY_INACTIVE'));
    fixture.detectChanges();
    expect(text(fixture)).toContain('El tercero está inactivo');
    submit();
    expect(api.createReceivable.calls.argsFor(1)[1].idempotencyKey).toBe(api.createReceivable.calls.argsFor(0)[1].idempotencyKey);
    expect(navigate).toHaveBeenCalledWith(['/app/accounts', 1, 'receivables', 5]);
  });

  it('renews the key when the user edits the form', () => {
    create();
    const first = fixture.componentInstance.currentIdempotencyKey;
    set('#rc-name', 'Otro');
    expect(fixture.componentInstance.currentIdempotencyKey).not.toBe(first);
  });

  it('blocks creation on non-writable accounts', () => {
    create('ARCHIVED');
    expect(root.querySelector('form')).toBeNull();
    expect(text(fixture)).toContain('no está activa');
  });
});
