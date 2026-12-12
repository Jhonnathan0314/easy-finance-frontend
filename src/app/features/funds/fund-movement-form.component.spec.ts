import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { FundView } from '../../core/funds/funds.models';
import { FundMovementFormComponent } from './fund-movement-form.component';
import { coverage, fund, fundsProviders, httpError, movement } from './funds.fixtures';

describe('FundMovementFormComponent (EF-10)', () => {
  let fixture: ComponentFixture<FundMovementFormComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const optionTexts = (id: string) => Array.from((q(id) as HTMLSelectElement).options).map((o) => o.textContent?.trim() ?? '');

  function setup(f: FundView = fund(), options: Parameters<typeof fundsProviders>[0] & { replacing?: ReturnType<typeof movement>; type?: 'WITHDRAWAL' | 'UTILIZATION' } = {}) {
    const ctx = fundsProviders(options);
    ctx.api.registerMovement.and.returnValue(of({ movement: movement(), fund: f, replayed: false }));
    ctx.api.replaceMovement.and.returnValue(of({ movement: movement({ id: 11 }), fund: f, replayed: false }));
    TestBed.configureTestingModule({ imports: [FundMovementFormComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(FundMovementFormComponent);
    fixture.componentRef.setInput('fund', f);
    if (options.replacing) {
      fixture.componentRef.setInput('replacing', options.replacing);
    }
    if (options.type) {
      fixture.componentRef.setInput('presetType', options.type);
    }
    fixture.detectChanges();
    return ctx;
  }

  function fill(amount = 100_000, date = '2026-12-10'): void {
    fixture.componentInstance.form.patchValue({ amount, date });
    fixture.detectChanges();
  }

  it('registers a VIRTUAL contribution with a generated key (8-100) and the virtual-reserve notice', () => {
    const { api } = setup();
    expect(q('virtual-note')?.textContent).toContain('no es una transferencia');
    fill();
    fixture.componentInstance.submit();
    const [, fundId, request] = api.registerMovement.calls.mostRecent().args;
    expect(fundId).toBe(1);
    expect(request).toEqual(jasmine.objectContaining({ movementType: 'CONTRIBUTION', amount: 100_000, movementDate: '2026-12-10', fundingMode: 'VIRTUAL', transferId: null, expenseId: null }));
    expect(request.idempotencyKey.length).toBeGreaterThanOrEqual(8);
  });

  it('rejects a future date, an invalid amount and does not call the API', () => {
    const { api } = setup();
    fill(100, '2999-01-01');
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error()).toContain('no puede ser futura');
    fill(0.001, '2026-12-10');
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error()).toContain('2 decimales');
    expect(api.registerMovement).not.toHaveBeenCalled();
  });

  it('TRANSFERRED uses eligible-transfers, shows amount/referenced/remaining and requires one', () => {
    const { api } = setup(fund({ heldFinancialAccountId: 11, held: { financialAccountId: 11, name: 'Bancolombia' } }));
    fixture.componentInstance.form.patchValue({ mode: 'TRANSFERRED' });
    fixture.detectChanges();
    expect(api.eligibleTransfers).toHaveBeenCalledWith(1, 1, null);
    const options = optionTexts('movement-transfer').filter((t) => t.startsWith('#'));
    expect(options.length).toBe(1);
    expect(options[0]).toMatch(/#21.*importe .*500\.000.*referenciado .*200\.000.*restante .*300\.000/);
    fill();
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error()).toContain('Elige la transferencia');
    expect(api.registerMovement).not.toHaveBeenCalled();
    fixture.componentInstance.form.patchValue({ transfer: '21' });
    fixture.detectChanges();
    expect(q('transfer-remaining')?.textContent).toMatch(/restante.*300\.000/);
    fixture.componentInstance.submit();
    expect(api.registerMovement.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ fundingMode: 'TRANSFERRED', transferId: 21 }));
  });

  it('a TRANSFERRED contribution cannot exceed the remaining of the transfer (form message, no request)', () => {
    const { api } = setup(fund({ heldFinancialAccountId: 11 }));
    fixture.componentInstance.form.patchValue({ mode: 'TRANSFERRED', transfer: '21' });
    fill(300_001);
    expect(q('over-remaining')?.textContent).toContain('300.000');
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error()).toContain('supera lo que queda');
    expect(api.registerMovement).not.toHaveBeenCalled();
    fill(300_000);
    expect(q('over-remaining')).toBeNull();
    fixture.componentInstance.submit();
    expect(api.registerMovement).toHaveBeenCalled();
  });

  it('replacing a TRANSFERRED contribution asks eligible-transfers with replacingMovementId', () => {
    const old = movement({ id: 10, fundingMode: 'TRANSFERRED', transferId: 21, amount: 200_000 });
    const { api } = setup(fund({ heldFinancialAccountId: 11 }), { replacing: old });
    expect(api.eligibleTransfers).toHaveBeenCalledWith(1, 1, 10);
  });

  it('explains an empty eligible list (held account without transfers with remaining)', () => {
    const ctx = fundsProviders();
    ctx.api.eligibleTransfers.and.returnValue(of({ fundId: 1, heldFinancialAccountId: 11, transfers: [] }));
    TestBed.configureTestingModule({ imports: [FundMovementFormComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(FundMovementFormComponent);
    fixture.componentRef.setInput('fund', fund({ heldFinancialAccountId: 11 }));
    fixture.detectChanges();
    fixture.componentInstance.form.patchValue({ mode: 'TRANSFERRED' });
    fixture.detectChanges();
    expect(q('no-transfers')?.textContent).toContain('importe restante');
  });

  it('a fund without held account does not allow transferred contributions', () => {
    setup();
    expect(fixture.componentInstance['noTransfersText']()).toContain('no tiene cuenta financiera retenida');
    expect((q('mode-transferred') as HTMLInputElement).disabled).toBeTrue();
    expect(q('no-held-note')).not.toBeNull();
  });

  it('UTILIZATION links an expense and shows what is still pending to cover (fund-coverage)', () => {
    const { api } = setup(fund(), { type: 'UTILIZATION' });
    expect(api.expenseCoverage).not.toHaveBeenCalled();
    fixture.componentInstance.form.patchValue({ expense: '5' });
    fixture.detectChanges();
    expect(api.expenseCoverage).toHaveBeenCalledWith(1, 5);
    expect(q('expense-coverage')?.textContent).toMatch(/Pendiente por cubrir:.*250\.000.*400\.000/);
    fill(300_000);
    expect(q('over-coverage')).not.toBeNull();
    fixture.componentInstance.submit();
    expect(api.registerMovement.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ movementType: 'UTILIZATION', expenseId: 5, fundingMode: 'VIRTUAL' }));
  });

  it('does not reveal funds of others: hidden coverage is only an amount', () => {
    const ctx = setup(fund(), { type: 'UTILIZATION' });
    ctx.api.expenseCoverage.and.returnValue(of(coverage({ hiddenCovered: 100_000, funds: [] })));
    fixture.componentInstance.form.patchValue({ expense: '5' });
    fixture.detectChanges();
    expect(q('expense-coverage')?.textContent).toContain('fondos que no puedes ver');
  });

  it('shows the negative balance in plain language and keeps the key for a retry', () => {
    const { api } = setup(fund(), { type: 'WITHDRAWAL' });
    fill(900_000);
    const key = fixture.componentInstance.idempotencyKey;
    api.registerMovement.and.returnValue(
      throwError(() => httpError(422, 'FUND_BALANCE_INSUFFICIENT', [{ field: 'firstNegativeDate', message: '2026-12-05' }, { field: 'resultingBalance', message: '-600000.00' }, { field: 'finalBalance', message: '-600000.00' }]))
    );
    fixture.componentInstance.submit();
    fixture.detectChanges();
    const text = q('movement-error')!.textContent!;
    expect(text).toContain('2026-12-05');
    expect(text).toMatch(/600\.000/);
    expect(text).toContain('negativo');
    expect(fixture.componentInstance.idempotencyKey).toBe(key);
  });

  it('replace requires a reason, calls replace with the old id and shows the negative-balance error', () => {
    const old = movement({ id: 10, amount: 300_000 });
    const { api } = setup(fund(), { replacing: old });
    expect(q('replace-note')?.textContent).toContain('#10');
    fill(250_000);
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error()).toContain('motivo del reemplazo');
    fixture.componentInstance.form.patchValue({ reason: 'Corrección del importe' });
    api.replaceMovement.and.returnValue(throwError(() => httpError(422, 'FUND_BALANCE_INSUFFICIENT', [{ field: 'firstNegativeDate', message: '2026-12-08' }])));
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error()).toContain('2026-12-08');
    api.replaceMovement.and.returnValue(of({ movement: movement({ id: 11 }), fund: fund(), replayed: false }));
    fixture.componentInstance.submit();
    expect(api.replaceMovement.calls.mostRecent().args.slice(1, 3)).toEqual([1, 10]);
    expect(api.replaceMovement.calls.mostRecent().args[3].reason).toBe('Corrección del importe');
  });

  it('MEMBER in a FAMILY fund can only contribute, as themselves', () => {
    const { api } = setup(fund({ scope: 'FAMILY' }), { role: 'ACCOUNT_MEMBER' });
    expect(optionTexts('movement-type')).toEqual(['Aporte']);
    expect(q('movement-participant')).toBeNull();
    fill();
    fixture.componentInstance.submit();
    expect(api.registerMovement.calls.mostRecent().args[2].participantId).toBe(9);
  });

  it('MEMBER with a foreign held account cannot submit and sees why', () => {
    const { api } = setup(fund({ scope: 'FAMILY', heldFinancialAccountId: 11, held: { financialAccountId: 11, ownerParticipantId: 7 } }), { role: 'ACCOUNT_MEMBER' });
    expect(q('held-foreign-note')).not.toBeNull();
    expect((q('movement-save') as HTMLButtonElement).disabled).toBeTrue();
    fill();
    fixture.componentInstance.submit();
    expect(api.registerMovement).not.toHaveBeenCalled();
  });

  it('maps a 403 FUND_FINANCIAL_ACCOUNT_NOT_ALLOWED from the backend', () => {
    const { api } = setup();
    api.registerMovement.and.returnValue(throwError(() => httpError(403, 'FUND_FINANCIAL_ACCOUNT_NOT_ALLOWED')));
    fill();
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error()).toContain('no es tuya');
  });
});
