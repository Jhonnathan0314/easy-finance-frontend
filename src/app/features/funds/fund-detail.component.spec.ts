import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { FundView } from '../../core/funds/funds.models';
import { FundDetailComponent } from './fund-detail.component';
import { ADMIN_PARTICIPANT, MEMBER_PARTICIPANT, fund, fundsProviders, httpError, movement } from './funds.fixtures';

describe('FundDetailComponent (EF-10)', () => {
  let fixture: ComponentFixture<FundDetailComponent>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const click = (id: string) => {
    (q(id) as HTMLButtonElement).click();
    fixture.detectChanges();
  };

  function setup(f: FundView = fund(), options: Parameters<typeof fundsProviders>[0] = {}) {
    const ctx = fundsProviders(options);
    ctx.api.get.and.returnValue(of(f));
    TestBed.configureTestingModule({
      imports: [FundDetailComponent],
      providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } } } }, ...ctx.providers]
    });
    fixture = TestBed.createComponent(FundDetailComponent);
    fixture.detectChanges();
    return ctx;
  }

  it('shows balance, target, shortfall, coverage and the suggested contribution', () => {
    setup();
    expect(q('fund-balance')?.textContent).toMatch(/300\.000/);
    expect(q('fund-target')?.textContent).toMatch(/1\.200\.000/);
    expect(q('fund-shortfall')?.textContent).toMatch(/900\.000/);
    expect(q('fund-coverage')?.textContent).toContain('25 %');
    expect(q('suggestion-OK')?.textContent).toMatch(/225\.000.*4 ciclos/);
    expect(q('fund-virtual')).not.toBeNull();
  });

  it('renders each suggestion status, with a range for a monthly date', () => {
    setup(fund({ suggestedContribution: { status: 'NO_TARGET_DATE', approximate: false } }));
    expect(q('suggestion-NO_TARGET_DATE')?.textContent).toContain('no tiene fecha');
    TestBed.resetTestingModule();
    setup(fund({ suggestedContribution: { status: 'OK', approximate: true, rangeMin: 200_000, rangeMax: 300_000, perCycle: 300_000, remainingCycles: 3, remainingCyclesMax: 4 }, target: { amount: 1_000_000, date: '2027-03-01', datePrecision: 'MONTH' } }));
    expect(q('suggestion-OK')?.textContent).toMatch(/entre .*200\.000.* y .*300\.000/);
    expect(q('fund-target-date')?.textContent).toContain('mes aproximado');
    TestBed.resetTestingModule();
    setup(fund({ suggestedContribution: { status: 'OVERDUE', shortfall: 400_000, approximate: false } }));
    expect(q('suggestion-OVERDUE')?.textContent).toContain('venció');
    TestBed.resetTestingModule();
    setup(fund({ suggestedContribution: { status: 'FUNDED', approximate: false }, overFunded: true, coverage: 1.2 }));
    expect(q('suggestion-FUNDED')).not.toBeNull();
    expect(q('fund-overfunded')).not.toBeNull();
  });

  it('shows the held account with its informative reconciliation, and the data warnings', () => {
    setup(
      fund({
        heldFinancialAccountId: 11,
        held: { financialAccountId: 11, name: 'Bancolombia', ownerParticipantId: 7, reconciliation: { accountBalance: 1_000_000, expectedAccountShare: 1_200_000, difference: 200_000, status: 'FUND_EXCEEDS_ACCOUNT', note: 'Informativo' } },
        dataWarnings: [{ code: 'FUND_REFERENCE_RECORD_UNAVAILABLE' }]
      })
    );
    expect(q('fund-held')?.textContent).toContain('Bancolombia');
    expect(q('fund-reconciliation')?.textContent).toContain('no se ajusta nada');
    expect(q('fund-reconciliation')?.textContent).toMatch(/200\.000/);
    expect(q('fund-warning-FUND_REFERENCE_RECORD_UNAVAILABLE')).not.toBeNull();
  });

  it('lists movements (including cancelled ones) and the target history with renewals', () => {
    const ctx = fundsProviders();
    ctx.api.listMovements.and.returnValue(of({ content: [movement(), movement({ id: 11, status: 'CANCELLED', cancelReason: 'Error', movementType: 'WITHDRAWAL', amount: 50_000 })], page: 0, size: 50, totalElements: 2, totalPages: 1 }));
    TestBed.configureTestingModule({ imports: [FundDetailComponent], providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } } } }, ...ctx.providers] });
    fixture = TestBed.createComponent(FundDetailComponent);
    fixture.detectChanges();
    expect(q('movement-row-10')?.textContent).toContain('Aporte');
    expect(q('movement-row-11')?.textContent).toContain('Anulado');
    expect(q('movement-row-11')?.textContent).toContain('Motivo: Error');
    expect(q('fund-history')).withContext('el historial no es permanente: solo en su opción').toBeNull();
    click('tab-history');
    expect(q('fund-movements')).toBeNull();
    expect(q('history-row-1')?.textContent).toContain('Renovación');
    expect(q('history-row-1')?.textContent).toMatch(/250\.000/);
  });

  it('ADMIN sees every operation; closing calls the API and updates the state', () => {
    const { api } = setup();
    for (const id of ['action-edit', 'action-renew', 'action-close', 'action-archive', 'tab-register']) {
      expect(q(id)).withContext(id).not.toBeNull();
    }
    api.changeState.and.returnValue(of(fund({ state: 'CLOSED' })));
    click('action-close');
    const reason = q('state-reason') as HTMLInputElement;
    reason.value = 'Meta cumplida';
    reason.dispatchEvent(new Event('input'));
    click('state-confirm');
    expect(api.changeState).toHaveBeenCalledWith(1, 1, 'close', 'Meta cumplida', true);
    expect(q('fund-state')?.textContent).toContain('Cerrado');
    expect(q('action-reopen')).not.toBeNull();
    expect(q('tab-register')).toBeNull();
    expect(q('inactive-note')?.textContent).toContain('reábrelo');
  });

  it('archive is disabled with an explanation while the balance is not zero, and works at zero', () => {
    const { api } = setup();
    expect((q('action-archive') as HTMLButtonElement).disabled).toBeTrue();
    expect(q('archive-disabled-note')?.textContent).toContain('saldo cero');
    TestBed.resetTestingModule();
    const ctx = setup(fund({ balance: 0 }));
    expect((q('action-archive') as HTMLButtonElement).disabled).toBeFalse();
    expect(q('archive-disabled-note')).toBeNull();
    ctx.api.changeState.and.returnValue(of(fund({ balance: 0, state: 'ARCHIVED' })));
    click('action-archive');
    click('state-confirm');
    expect(ctx.api.changeState).toHaveBeenCalledWith(1, 1, 'archive', null, false);
    expect(api.changeState).not.toHaveBeenCalled();
  });

  it('maps FUND_BALANCE_NOT_ZERO if the server still rejects an archive', () => {
    const { api } = setup(fund({ balance: 0 }));
    click('action-archive');
    api.changeState.and.returnValue(throwError(() => httpError(422, 'FUND_BALANCE_NOT_ZERO')));
    click('state-confirm');
    expect(q('action-error')?.textContent).toContain('saldo cero');
  });

  it('closing with balance > 0 needs a reason and confirmation, and sends {reason, confirmReleaseBalance:true}', () => {
    const { api } = setup();
    click('action-close');
    expect(q('close-balance-warning')?.textContent).toMatch(/300\.000.*dejará de estar reservado.*reabres/);
    click('state-confirm');
    expect(api.changeState).not.toHaveBeenCalled();
    expect(q('action-error')?.textContent).toContain('motivo del cierre');
    const input = q('state-reason') as HTMLInputElement;
    input.value = 'Compra cancelada';
    input.dispatchEvent(new Event('input'));
    api.changeState.and.returnValue(of(fund({ state: 'CLOSED' })));
    click('state-confirm');
    expect(api.changeState).toHaveBeenCalledWith(1, 1, 'close', 'Compra cancelada', true);
    expect(q('fund-state')?.textContent).toContain('Cerrado');
    expect(q('reserve-released-note')?.textContent).toMatch(/dejó de estar reservado.*300\.000/);
  });

  it('closing with zero balance needs no confirmation', () => {
    const { api } = setup(fund({ balance: 0 }));
    click('action-close');
    expect(q('close-balance-warning')).toBeNull();
    api.changeState.and.returnValue(of(fund({ balance: 0, state: 'CLOSED' })));
    click('state-confirm');
    expect(api.changeState).toHaveBeenCalledWith(1, 1, 'close', null, false);
    expect(q('reserve-released-note')).toBeNull();
  });

  it('maps 422 FUND_CLOSE_REQUIRES_CONFIRMATION (balance changed) and then asks for confirmation', () => {
    const { api } = setup(fund({ balance: 0 }));
    click('action-close');
    api.changeState.and.returnValue(throwError(() => httpError(422, 'FUND_CLOSE_REQUIRES_CONFIRMATION', [{ field: 'balance', message: '120000.00' }])));
    click('state-confirm');
    expect(q('action-error')?.textContent).toContain('confirma');
    expect(q('close-balance-warning')?.textContent).toMatch(/120\.000/);
  });

  it('MEMBER in a FAMILY fund sees Cancel/Replace only on its OWN contributions', () => {
    const ctx = fundsProviders({ role: 'ACCOUNT_MEMBER' });
    ctx.api.listMovements.and.returnValue(
      of({
        content: [
          movement({ id: 10, participantId: MEMBER_PARTICIPANT }),
          movement({ id: 11, participantId: ADMIN_PARTICIPANT }),
          movement({ id: 12, participantId: MEMBER_PARTICIPANT, movementType: 'WITHDRAWAL' }),
          movement({ id: 13, participantId: MEMBER_PARTICIPANT, status: 'CANCELLED' })
        ],
        page: 0, size: 50, totalElements: 4, totalPages: 1
      })
    );
    TestBed.configureTestingModule({ imports: [FundDetailComponent], providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } } } }, ...ctx.providers] });
    fixture = TestBed.createComponent(FundDetailComponent);
    fixture.detectChanges();
    expect(q('movement-cancel-10')).not.toBeNull();
    expect(q('movement-replace-10')).not.toBeNull();
    for (const id of ['movement-cancel-11', 'movement-replace-11', 'movement-cancel-12', 'movement-replace-12', 'movement-cancel-13']) {
      expect(q(id)).withContext(id).toBeNull();
    }
    expect(q('action-close')).toBeNull();
  });

  it('ADMIN sees Cancel/Replace on every active movement of a FAMILY fund', () => {
    const ctx = fundsProviders();
    ctx.api.listMovements.and.returnValue(of({ content: [movement({ id: 10, participantId: MEMBER_PARTICIPANT }), movement({ id: 12, movementType: 'WITHDRAWAL' })], page: 0, size: 50, totalElements: 2, totalPages: 1 }));
    TestBed.configureTestingModule({ imports: [FundDetailComponent], providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } } } }, ...ctx.providers] });
    fixture = TestBed.createComponent(FundDetailComponent);
    fixture.detectChanges();
    for (const id of ['movement-cancel-10', 'movement-replace-10', 'movement-cancel-12', 'movement-replace-12']) {
      expect(q(id)).withContext(id).not.toBeNull();
    }
  });

  it('maps 403 FUND_OPERATION_NOT_ALLOWED and 422 FUND_BALANCE_INSUFFICIENT when a member cancels', () => {
    const { api } = setup();
    api.cancelMovement.and.returnValue(throwError(() => httpError(403, 'FUND_OPERATION_NOT_ALLOWED')));
    fixture.componentInstance.confirmCancel(movement(), 'Aporte duplicado');
    expect(fixture.componentInstance.cancelError()).toContain('propios aportes');
    api.cancelMovement.and.returnValue(throwError(() => httpError(422, 'FUND_BALANCE_INSUFFICIENT')));
    fixture.componentInstance.confirmCancel(movement(), 'Aporte duplicado');
    expect(fixture.componentInstance.cancelError()).toContain('ya se utilizó');
  });

  it('shows the operative cycle (source) and the short transition note; no periodType is requested', () => {
    const { api } = setup(fund({ suggestedContribution: { status: 'OK', perCycle: 100_000, remainingCycles: 3, approximate: false, periodType: 'FINANCIAL_CYCLE', currentCycleLabel: '2026-12', currentCycleStart: '2026-12-01', currentCycleEnd: '2026-12-14', cycleSource: 'ACCOUNT_CONFIG', cycleTransition: true } }));
    expect(q('fund-cycle')?.textContent).toMatch(/2026-12.*2026-12-01 a 2026-12-14.*configurado en la cuenta/);
    expect(q('cycle-transition')?.textContent).toContain('Ciclo corto de transición');
    expect(api.get).toHaveBeenCalledWith(1, 1);
  });

  it('does not show a transition note for a normal cycle', () => {
    setup();
    expect(q('cycle-transition')).toBeNull();
  });

  it('MEMBER in a FAMILY fund can only contribute: no edit, renew, close, withdraw, utilize or opening', () => {
    setup(fund({ scope: 'FAMILY' }), { role: 'ACCOUNT_MEMBER' });
    expect(q('tab-register')).not.toBeNull();
    for (const id of ['action-edit', 'action-renew', 'action-close', 'action-archive', 'movement-cancel-10', 'movement-replace-10']) {
      expect(q(id)).withContext(id).toBeNull();
    }
    expect(q('member-note')).not.toBeNull();
  });

  it('MEMBER operates its own INDIVIDUAL fund completely', () => {
    setup(fund({ scope: 'INDIVIDUAL', ownerParticipantId: 9 }), { role: 'ACCOUNT_MEMBER' });
    for (const id of ['action-edit', 'action-renew', 'action-close', 'tab-register', 'movement-cancel-10']) {
      expect(q(id)).withContext(id).not.toBeNull();
    }
  });

  it('MEMBER with a held account of someone else cannot register movements', () => {
    setup(fund({ scope: 'FAMILY', heldFinancialAccountId: 11, held: { financialAccountId: 11, ownerParticipantId: 7 } }), { role: 'ACCOUNT_MEMBER' });
    expect(q('held-blocked')).not.toBeNull();
    expect(q('tab-register')).toBeNull();
  });

  it('archived account is read-only', () => {
    setup(fund(), { archived: true });
    expect(q('archived-note')).not.toBeNull();
    for (const id of ['action-edit', 'action-renew', 'action-close', 'tab-register', 'movement-cancel-10']) {
      expect(q(id)).withContext(id).toBeNull();
    }
  });

  it('renewing keeps the balance, tells so, and shows the new target and history', () => {
    const { api } = setup(fund({ state: 'CLOSED' }));
    click('action-renew');
    expect(q('renew-note')?.textContent).toContain('Conserva todos los movimientos y el saldo remanente');
    expect(q('renew-note')?.textContent).toContain('se reabre');
    const renewed = fund({ state: 'ACTIVE', renewalCount: 1, target: { amount: 2_000_000, date: '2027-12-01', datePrecision: 'EXACT' } });
    api.renew.and.returnValue(of({ fund: renewed, renewal: { id: 2, changeType: 'RENEWAL', sequenceNumber: 2 }, replayed: false }));
    (q('renew-form')!.querySelector('[data-testid="target-amount"]') as HTMLInputElement).value = '2000000';
    q('renew-form')!.querySelector('[data-testid="target-amount"]')!.dispatchEvent(new Event('input'));
    const precision = q('target-precision') as HTMLSelectElement;
    precision.value = 'EXACT';
    precision.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const date = q('target-date') as HTMLInputElement;
    date.value = '2027-12-01';
    date.dispatchEvent(new Event('input'));
    (q('renew-reason') as HTMLInputElement).value = 'Nuevo año';
    q('renew-reason')!.dispatchEvent(new Event('input'));
    (q('renew-form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    const request = api.renew.calls.mostRecent().args[2];
    expect(request).toEqual(jasmine.objectContaining({ targetAmount: 2_000_000, targetDate: '2027-12-01', targetDatePrecision: 'EXACT', reason: 'Nuevo año' }));
    expect(request.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect(q('fund-message')?.textContent).toContain('conserva sus movimientos');
    expect(q('fund-renewals')?.textContent).toContain('Renovado 1 vez');
    expect(api.targetHistory).toHaveBeenCalledTimes(2);
  });

  it('on 409 FUND_VERSION_CONFLICT while editing, reloads the fund and reopens the form with the new version', async () => {
    const { api } = setup();
    click('action-edit');
    api.update.and.returnValue(throwError(() => httpError(409, 'FUND_VERSION_CONFLICT')));
    api.get.calls.reset();
    api.get.and.returnValue(of(fund({ version: 7, name: 'Nombre del otro usuario' })));
    (q('fund-form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r));
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalled();
    expect(fixture.componentInstance.fund()?.version).toBe(7);
    expect((q('fund-name') as HTMLInputElement).value).toBe('Nombre del otro usuario');
  });

  it('cancelling a movement asks for a reason and shows the negative balance error clearly', () => {
    const { api } = setup();
    click('movement-cancel-10');
    expect(q('movement-cancel-box')).not.toBeNull();
    api.cancelMovement.and.returnValue(throwError(() => httpError(422, 'FUND_BALANCE_INSUFFICIENT', [{ field: 'firstNegativeDate', message: '2026-12-09' }, { field: 'resultingBalance', message: '-20000.00' }, { field: 'finalBalance', message: '80000.00' }])));
    fixture.componentInstance.confirmCancel(movement(), 'Aporte duplicado');
    fixture.detectChanges();
    expect(api.cancelMovement).toHaveBeenCalledWith(1, 1, 10, 'Aporte duplicado');
    expect(fixture.componentInstance.cancelError()).toContain('09/12/2026');
    expect(fixture.componentInstance.cancelError()).toContain('anular un aporte');
    api.cancelMovement.and.returnValue(of({ movement: movement({ status: 'CANCELLED' }), fund: fund({ balance: 0 }), replayed: false }));
    fixture.componentInstance.confirmCancel(movement(), 'Aporte duplicado');
    expect(fixture.componentInstance.fund()?.balance).toBe(0);
    expect(fixture.componentInstance.cancelling()).toBeNull();
  });

  it('shows a Spanish error with retry when the fund does not exist (404 privacy)', () => {
    const ctx = fundsProviders({ role: 'ACCOUNT_MEMBER' });
    ctx.api.get.and.returnValue(throwError(() => httpError(404, 'FUND_NOT_FOUND')));
    TestBed.configureTestingModule({ imports: [FundDetailComponent], providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } } } }, ...ctx.providers] });
    fixture = TestBed.createComponent(FundDetailComponent);
    fixture.detectChanges();
    expect(q('fund-error')?.textContent).toContain('no existe o no tienes acceso');
    expect(q('fund-balance')).toBeNull();
  });
  describe('selector de opciones (simplificación visual)', () => {
    const tabLabels = () => Array.from(fixture.nativeElement.querySelectorAll('[role="tab"]')).map((t) => (t as HTMLElement).textContent!.trim());
    const selected = () => Array.from(fixture.nativeElement.querySelectorAll('[role="tab"][aria-selected="true"]')).map((t) => (t as HTMLElement).textContent!.trim());

    it('muestra las opciones en el orden pedido y selecciona Movimientos por defecto', () => {
      setup();
      expect(tabLabels()).toEqual(['Movimientos', 'Registrar movimiento', 'Historial de objetivos', 'Editar', 'Archivar', 'Cerrar', 'Renovar']);
      expect(selected()).toEqual(['Movimientos']);
      expect(q('fund-movements')).not.toBeNull();
      expect(q('movement-form')).toBeNull();
      expect(q('fund-history')).toBeNull();
    });

    it('Reabrir ocupa la posición de Cerrar', () => {
      setup(fund({ state: 'CLOSED' }));
      expect(tabLabels()).toEqual(['Movimientos', 'Historial de objetivos', 'Editar', 'Archivar', 'Reabrir', 'Renovar']);
    });

    it('muestra solo el contenido de la opción activa y no ejecuta nada al seleccionarla', () => {
      const ctx = setup();
      click('tab-register');
      expect(selected()).toEqual(['Registrar movimiento']);
      expect(q('movement-form')).not.toBeNull();
      expect(q('fund-movements')).toBeNull();
      click('action-edit');
      expect(selected()).toEqual(['Editar']);
      expect(q('movement-form')).toBeNull();
      expect(q('fund-movements')).toBeNull();
      click('action-close');
      expect(q('state-box')).not.toBeNull();
      expect(ctx.api.changeState).not.toHaveBeenCalled();
      click('action-renew');
      expect(q('state-box')).toBeNull();
      expect(q('renew-form')).not.toBeNull();
      expect(document.querySelectorAll('[data-testid="movement-form"], [data-testid="renew-form"]').length).toBe(1);
    });

    it('cancelar un formulario o volver de una confirmación regresa a Movimientos', () => {
      setup();
      click('tab-register');
      (q('movement-form')!.querySelector('button[type="button"]') as HTMLButtonElement | null)?.click();
      fixture.componentInstance.closeMovement();
      fixture.detectChanges();
      expect(selected()).toEqual(['Movimientos']);
      click('action-close');
      (fixture.nativeElement.querySelector('[data-testid="state-box"] button.secondary') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(selected()).toEqual(['Movimientos']);
      expect(q('state-box')).toBeNull();
    });

    it('tras registrar un movimiento regresa a Movimientos con el saldo actualizado', () => {
      setup();
      click('tab-register');
      fixture.componentInstance.onMovement(fund({ balance: 999_000 }));
      fixture.detectChanges();
      expect(selected()).toEqual(['Movimientos']);
      expect(q('movement-form')).toBeNull();
      expect(q('fund-balance')?.textContent).toMatch(/999\.000/);
      expect(q('fund-message')?.textContent).toContain('Movimiento registrado');
    });

    it('las tarjetas de aporte sugerido y cuenta donde se guarda viven en la fila superior de cifras', () => {
      setup(fund({ heldFinancialAccountId: 11, held: { financialAccountId: 11, name: 'Ahorros', ownerParticipantId: 7 } as never }));
      const figures = q('fund-figures')!;
      expect(figures.contains(q('fund-suggestion'))).toBeTrue();
      expect(figures.contains(q('fund-held'))).toBeTrue();
    });

    it('Registrar movimiento ofrece en su selector solo los tipos permitidos y se oculta si no hay ninguno', () => {
      setup();
      click('tab-register');
      const options = () => Array.from(q('movement-type')!.querySelectorAll('option')).map((o) => (o as HTMLOptionElement).value);
      expect(options()).toEqual(['CONTRIBUTION', 'WITHDRAWAL', 'UTILIZATION', 'OPENING_BALANCE']);
      TestBed.resetTestingModule();
      setup(fund({ scope: 'FAMILY' }), { role: 'ACCOUNT_MEMBER' });
      click('tab-register');
      expect(options()).toEqual(['CONTRIBUTION']);
      TestBed.resetTestingModule();
      setup(fund({ state: 'ARCHIVED' }));
      expect(q('tab-register')).toBeNull();
    });

    it('Reemplazar abre Registrar movimiento con el tipo del movimiento original', () => {
      setup();
      click('movement-replace-10');
      expect(selected()).toEqual(['Registrar movimiento']);
      expect((q('movement-type') as HTMLSelectElement).value).toBe('CONTRIBUTION');
      expect(q('fund-movements')).toBeNull();
    });

    it('con flechas y Fin se recorren las opciones', () => {
      setup();
      const list = fixture.nativeElement.querySelector('[role="tablist"]') as HTMLElement;
      const first = list.querySelector('[role="tab"]') as HTMLButtonElement;
      first.focus();
      list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      expect((document.activeElement as HTMLElement).textContent!.trim()).toBe('Registrar movimiento');
      list.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      expect((document.activeElement as HTMLElement).textContent!.trim()).toBe('Renovar');
    });
  });
});
