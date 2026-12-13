import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CardMovementsComponent } from './card-movements.component';
import { cardsProviders, httpError, movement } from './cards.fixtures';

describe('CardMovementsComponent (EF-11 movimientos de tarjeta)', () => {
  let fixture: ComponentFixture<CardMovementsComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const click = (id: string) => {
    (q(id) as HTMLButtonElement).click();
    fixture.detectChanges();
  };

  function setup(canWrite = true, rows = [movement()]) {
    const ctx = cardsProviders();
    ctx.api.listMovements.and.returnValue(of({ content: rows, page: 0, size: 100, totalElements: rows.length, totalPages: 1 }));
    TestBed.configureTestingModule({ imports: [CardMovementsComponent], providers: ctx.providers });
    fixture = TestBed.createComponent(CardMovementsComponent);
    fixture.componentRef.setInput('accountId', 1);
    fixture.componentRef.setInput('financialAccountId', 13);
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.detectChanges();
    return ctx;
  }

  const set = (value: Record<string, unknown>) => {
    fixture.componentInstance.form.patchValue(value);
    fixture.detectChanges();
  };

  it('lists movements with kind, direction, mode and classification', () => {
    setup(true, [movement(), movement({ id: 31, kind: 'REFUND', direction: 'CREDIT', amount: 5_000, expenseId: 5, economicClass: 'NEGATIVE_CONSUMPTION' }), movement({ id: 32, kind: 'OTHER_CREDIT', direction: 'CREDIT', economicClass: 'LIABILITY_ONLY', warnings: [{ code: 'UNCLASSIFIED_CARD_CREDIT' }] })]);
    expect(q('movement-30')?.textContent).toContain('Intereses');
    expect(q('movement-30')?.textContent).toContain('Cargo nuevo');
    expect(q('movement-30')?.textContent).toContain('Costo financiero');
    expect(q('movement-31')?.textContent).toContain('Devolución');
    expect(q('movement-31')?.textContent).toContain('gasto #5');
    expect(q('movement-warning-UNCLASSIFIED_CARD_CREDIT')?.textContent).toContain('sin clasificar');
  });

  it('shows the empty state', () => {
    setup(true, []);
    expect(q('movements-empty')).not.toBeNull();
  });

  it('registers a NEW_CHARGE with the derived direction, mode and a generated key', () => {
    const { api } = setup();
    set({ kind: 'INTEREST', amount: 20_000, movementDate: '2026-12-01' });
    expect(q('movement-direction')?.textContent).toContain('Cargo');
    fixture.componentInstance.submit();
    const [, , request] = api.createMovement.calls.mostRecent().args;
    expect(request).toEqual(jasmine.objectContaining({ kind: 'INTEREST', recordingMode: 'NEW_CHARGE', amount: 20_000, movementDate: '2026-12-01', expenseId: null, reversedKind: null }));
    expect(request.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect(request.idempotencyKey.length).toBeLessThanOrEqual(100);
  });

  it('a refund requires the expense of origin and shows the remaining cap', () => {
    const { api } = setup(true, [movement({ id: 40, kind: 'REFUND', direction: 'CREDIT', amount: 100_000, expenseId: 5 })]);
    set({ kind: 'REFUND', amount: 10_000, movementDate: '2026-12-02' });
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(api.createMovement).not.toHaveBeenCalled();
    expect(q('movement-error')?.textContent).toContain('gasto de origen');
    set({ expense: '5' });
    expect(q('movement-remaining')?.textContent).toContain('300.000');
    expect(q('movement-remaining')?.textContent).toContain('Tope restante para devolver');
    fixture.componentInstance.submit();
    const [, , request] = api.createMovement.calls.mostRecent().args;
    expect(request).toEqual(jasmine.objectContaining({ kind: 'REFUND', expenseId: 5, movementDate: '2026-12-02' }));
  });

  it('a reversal requires the reversed kind', () => {
    const { api } = setup();
    set({ kind: 'CHARGE_REVERSAL', amount: 10_000, movementDate: '2026-12-02' });
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(api.createMovement).not.toHaveBeenCalled();
    expect(q('movement-error')?.textContent).toContain('tipo de cargo');
    set({ reversedKind: 'INTEREST' });
    fixture.componentInstance.submit();
    expect(api.createMovement.calls.mostRecent().args[2].reversedKind).toBe('INTEREST');
  });

  it('CLASSIFY_EXISTING_EXPENSE needs an expense, takes the expense date and does not offer a date input', () => {
    const { api } = setup();
    set({ kind: 'FEE', amount: 15_000, recordingMode: 'CLASSIFY_EXISTING_EXPENSE' });
    expect(q('movement-date')).toBeNull();
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(api.createMovement).not.toHaveBeenCalled();
    set({ expense: '5' });
    expect(q('movement-remaining')?.textContent).toContain('Tope restante para clasificar');
    fixture.componentInstance.submit();
    const request = api.createMovement.calls.mostRecent().args[2];
    expect(request.recordingMode).toBe('CLASSIFY_EXISTING_EXPENSE');
    expect(request.expenseId).toBe(5);
    expect(request.movementDate).toBe('2026-12-02');
  });

  it('credits never send CLASSIFY mode', () => {
    const { api } = setup();
    set({ kind: 'OTHER_CREDIT', amount: 1_000, movementDate: '2026-12-01', recordingMode: 'CLASSIFY_EXISTING_EXPENSE' });
    expect(q('movement-mode')).toBeNull();
    fixture.componentInstance.submit();
    expect(api.createMovement.calls.mostRecent().args[2].recordingMode).toBe('NEW_CHARGE');
  });

  it('maps the 409/422 errors to Spanish and keeps the key for retry', () => {
    const { api } = setup();
    set({ kind: 'INTEREST', amount: 20_000, movementDate: '2026-12-01' });
    const key = fixture.componentInstance.idempotencyKey;
    for (const [status, code, text] of [
      [409, 'CARD_REFUND_EXCEEDS_EXPENSE', 'supera lo que queda del gasto'],
      [409, 'CARD_CLASSIFICATION_EXCEEDS_EXPENSE', 'reclasificación supera'],
      [422, 'CARD_MOVEMENT_BEFORE_OPENING', 'posterior a la apertura'],
      [403, 'CARD_ACCOUNT_NOT_ALLOWED', 'titular de la tarjeta']
    ] as const) {
      api.createMovement.and.returnValue(throwError(() => httpError(status, code)));
      fixture.componentInstance.submit();
      fixture.detectChanges();
      expect(q('movement-error')?.textContent).withContext(code).toContain(text);
    }
    expect(fixture.componentInstance.idempotencyKey).toBe(key);
  });

  it('shows replay safely', () => {
    const { api } = setup();
    api.createMovement.and.returnValue(of(movement({ replayed: true })));
    set({ kind: 'INTEREST', amount: 20_000, movementDate: '2026-12-01' });
    fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(q('movement-success')?.textContent).toContain('reintento seguro');
  });

  it('cancels a movement with a reason', () => {
    const { api } = setup();
    click('movement-cancel-30');
    fixture.componentInstance.reason.set('abc');
    click('movement-cancel-confirm');
    expect(api.cancelMovement).not.toHaveBeenCalled();
    fixture.componentInstance.reason.set('Registrado dos veces');
    click('movement-cancel-confirm');
    expect(api.cancelMovement).toHaveBeenCalledWith(1, 13, 30, 'Registrado dos veces');
  });

  it('is read only without permission', () => {
    setup(false);
    expect(q('movement-form')).toBeNull();
    expect(q('movement-cancel-30')).toBeNull();
    expect(q('movements-readonly')).not.toBeNull();
  });
});
