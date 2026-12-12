import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { FundView } from '../../core/funds/funds.models';
import { FundFormComponent } from './fund-form.component';
import { fund, fundsProviders, httpError } from './funds.fixtures';

describe('FundFormComponent (EF-10)', () => {
  let fixture: ComponentFixture<FundFormComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

  function setup(existing: FundView | null = null, options: Parameters<typeof fundsProviders>[0] = {}) {
    const ctx = fundsProviders(options);
    ctx.api.create.and.returnValue(of(fund({ id: 2, name: 'Nuevo' })));
    ctx.api.update.and.returnValue(of(fund({ version: 4 })));
    TestBed.configureTestingModule({ imports: [FundFormComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(FundFormComponent);
    if (existing) {
      fixture.componentRef.setInput('fund', existing);
    }
    fixture.detectChanges();
    return ctx;
  }

  it('creates a FAMILY fund with an optional monthly target and a fresh idempotencyKey', () => {
    const { api } = setup();
    const c = fixture.componentInstance;
    c.form.patchValue({ name: ' Impuestos ', kind: 'FUTURE_EXPENSE', scope: 'FAMILY' });
    c.form.controls.target.patchValue({ targetAmount: 900_000, precision: 'MONTH' });
    c.form.controls.target.controls.date.setValue('2027-06');
    c.submit();
    const request = api.create.calls.mostRecent().args[1];
    expect(request).toEqual(jasmine.objectContaining({ name: 'Impuestos', scope: 'FAMILY', ownerParticipantId: null, heldFinancialAccountId: null, targetAmount: 900_000, targetDate: '2027-06-01', targetDatePrecision: 'MONTH' }));
    expect(request.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect(request.idempotencyKey.length).toBeLessThanOrEqual(100);
  });

  it('keeps the key on retry after an error and renews it when the form changes', () => {
    const { api } = setup();
    const c = fixture.componentInstance;
    c.form.patchValue({ name: 'A', scope: 'FAMILY' });
    const key = c.idempotencyKey;
    api.create.and.returnValue(throwError(() => ({ status: 0 })));
    c.submit();
    expect(c.idempotencyKey).toBe(key);
    expect(c.error()).toContain('conectar');
    c.form.patchValue({ name: 'B' });
    expect(c.idempotencyKey).not.toBe(key);
  });

  it('RECURRING sends expectedAmount and months, never targetAmount', () => {
    const { api } = setup();
    const c = fixture.componentInstance;
    c.form.patchValue({ name: 'Prima', kind: 'RECURRING', scope: 'FAMILY' });
    fixture.detectChanges();
    c.form.controls.target.patchValue({ expectedAmount: 3_000_000, recurrenceMonths: 6, precision: 'EXACT' });
    c.form.controls.target.controls.date.setValue('2027-05-01');
    c.submit();
    expect(api.create.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ targetAmount: null, expectedAmount: 3_000_000, recurrenceMonths: 6, targetDate: '2027-05-01' }));
  });

  it('rejects an invalid target without calling the API', () => {
    const { api } = setup();
    const c = fixture.componentInstance;
    c.form.patchValue({ name: 'Prima', kind: 'RECURRING', scope: 'FAMILY' });
    c.submit();
    expect(api.create).not.toHaveBeenCalled();
    expect(c.error()).toContain('monto esperado');
  });

  it('MEMBER creates an individual fund for themselves and cannot create FAMILY', () => {
    const { api } = setup(null, { role: 'ACCOUNT_MEMBER' });
    const c = fixture.componentInstance;
    c.form.patchValue({ name: 'Viaje', scope: 'INDIVIDUAL' });
    c.submit();
    expect(api.create.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ scope: 'INDIVIDUAL', ownerParticipantId: 9 }));
    api.create.calls.reset();
    c.form.patchValue({ scope: 'FAMILY' });
    c.submit();
    expect(api.create).not.toHaveBeenCalled();
    expect(c.error()).toContain('administrador');
  });

  it('PATCH sends version and only the changed fields; maps 409 FUND_VERSION_CONFLICT and asks to reload', () => {
    const { api } = setup(fund({ version: 3 }));
    const c = fixture.componentInstance;
    let conflicts = 0;
    c.conflict.subscribe(() => conflicts++);
    c.form.patchValue({ name: 'SOAT 2027 moto' });
    c.submit();
    expect(api.update.calls.mostRecent().args[2]).toEqual({ version: 3, name: 'SOAT 2027 moto', notes: null, targetAmount: null, targetDate: null, targetDatePrecision: null, expectedAmount: null, recurrenceMonths: null });
    api.update.and.returnValue(throwError(() => httpError(409, 'FUND_VERSION_CONFLICT')));
    c.submit();
    expect(c.error()).toContain('Otra persona modificó');
    expect(conflicts).toBe(1);
  });

  it('PATCH can change the target amount and clear the target', () => {
    const { api } = setup(fund({ version: 5 }));
    const c = fixture.componentInstance;
    c.form.controls.target.patchValue({ targetAmount: 1_500_000 });
    c.submit();
    expect(api.update.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ version: 5, targetAmount: 1_500_000, targetDate: null }));
    c.form.patchValue({ clearTarget: true });
    c.submit();
    expect(api.update.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ version: 5, clearTarget: true }));
  });

  it('shows the virtual-reserve notice when no held account is chosen', () => {
    setup();
    expect(q('virtual-note')?.textContent).toContain('no es una transferencia');
  });
});
