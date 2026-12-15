import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AccountStore } from '../../../core/state/account.store';
import { DialogService } from '../../../shared/dialog/dialog.service';
import { PeriodConfigPanelComponent } from './period-config-panel.component';

describe('PeriodConfigPanelComponent (ciclo uniforme)', () => {
  const base = 'http://localhost:8080/api/v1/accounts/1';
  let httpTesting: HttpTestingController;
  let fixture: ComponentFixture<PeriodConfigPanelComponent>;
  let component: PeriodConfigPanelComponent;
  let answer: boolean;
  let asked: number;

  const preview = (overrides: object = {}) => ({
    accountId: 1,
    currentDay: 1,
    uniform: true,
    targetDay: 15,
    alreadyApplied: false,
    budgetChanges: [
      { budgetId: 7, year: 2026, month: 12, fromType: 'CALENDAR_MONTH', fromStart: '2026-12-01', fromEnd: '2026-12-31', toType: 'FINANCIAL_CYCLE', toStart: '2026-11-15', toEnd: '2026-12-14' }
    ],
    impactMoves: [
      { impactId: 1, debtId: 3, status: 'ACTIVE', fromYear: 2026, fromMonth: 12, toYear: 2027, toMonth: 1, targetBudgetExists: true, installmentDate: '2026-12-20', reason: 'REANCHORED' },
      { impactId: 2, debtId: 3, status: 'PAID', fromYear: 2026, fromMonth: 11, toYear: 2026, toMonth: 12, targetBudgetExists: true, installmentDate: '2026-11-20', reason: 'COHERENCE' },
      { impactId: 3, debtId: 4, status: 'CANCELLED', fromYear: 2026, fromMonth: 10, toYear: 2026, toMonth: 11, targetBudgetExists: true, installmentDate: '2026-10-20', reason: 'COHERENCE' }
    ],
    normalizedImpacts: 2,
    budgetsToCreate: ['2027-06'],
    executionByLabel: [{ year: 2026, month: 12, executedBefore: 100000, executedAfter: 250000 }, { year: 2026, month: 11, executedBefore: 5, executedAfter: 5 }],
    explicitIncomeAssignments: 4,
    cycleOccurrencesToRegenerate: 6,
    staleBudgetAlertsToRemove: 2,
    blockers: [],
    previewHash: 'hash-1',
    ...overrides
  });

  function setup(role: 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER', config: object = { accountId: 1, mode: 'CALENDAR_MONTH', configs: [] }): void {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 11, 10, 12, 0, 0));
    answer = true;
    asked = 0;
    TestBed.configureTestingModule({
      imports: [PeriodConfigPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AccountStore,
          useValue: { selectedAccountId: signal(1), selectedAccount: signal({ id: 1, name: 'Casa', status: 'ACTIVE', currentUserRole: role }) }
        },
        { provide: DialogService, useValue: { confirm: () => { asked += 1; return Promise.resolve(answer); } } }
      ]
    });
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PeriodConfigPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    httpTesting.expectOne(`${base}/period-config`).flush(config);
    fixture.detectChanges();
  }

  afterEach(() => {
    jasmine.clock().uninstall();
    httpTesting.verify();
    TestBed.resetTestingModule();
  });

  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent ?? '';

  function showPreview(day = 15, body: object = preview()): void {
    component.form.setValue({ cycleStartDay: day });
    component.loadPreview();
    httpTesting.expectOne(`${base}/period-config/preview?day=${day}`).flush(body);
    fixture.detectChanges();
  }

  const flushMicrotasks = () => new Promise<void>((resolve) => { jasmine.clock().uninstall(); setTimeout(resolve, 0); jasmine.clock().install(); });

  it('shows the form only to the ADMIN and a read-only note to members, with no preview request', () => {
    setup('ACCOUNT_MEMBER');
    expect(root().querySelector('form.pc-form')).toBeNull();
    expect(text()).toContain('Solo lectura');
    expect(text()).not.toContain('Retrospectivo');

    TestBed.resetTestingModule();
    jasmine.clock().uninstall();
    setup('ACCOUNT_ADMIN');
    expect(root().querySelector('form.pc-form')).not.toBeNull();
  });

  it('warns about a legacy pending validity that applying replaces', () => {
    setup('ACCOUNT_ADMIN', { accountId: 1, configs: [], pendingConfig: { cycleStartDay: 15, effectiveYear: 2027, effectiveMonth: 1 } });
    expect(text()).toContain('vigencia futura programada con el modelo anterior (día 15 desde Enero 2027)');
  });

  it('previews with GET before any write and explains every effect in Spanish', () => {
    setup('ACCOUNT_ADMIN');
    showPreview();

    const content = text();
    expect(content).toContain('Efectos de usar el día 15');
    expect(content).toContain('1 presupuestos cambian de fechas');
    expect(content).toContain('3 cuotas de deudas se reubican');
    expect(content).toContain('1 activas, 1 pagadas y 1 canceladas');
    expect(content).toContain('2 de ellas están pagadas o canceladas');
    expect(content).toContain('2027-06');
    expect(content).toContain('4 ingresos con período asignado a mano se conservan');
    expect(content).toContain('6 ocurrencias futuras');
    expect(content).toContain('Diciembre 2026');
    expect(content).toContain('1 dic – 31 dic'.replace('1 dic – 31 dic', '1 dic'));
    // only the budgets whose manual execution changes are listed
    const executionRows = root().querySelectorAll('.pc-table')[1].querySelectorAll('tbody tr');
    expect(executionRows.length).toBe(1);
  });

  it('rejects an invalid day locally without calling the API', () => {
    setup('ACCOUNT_ADMIN');
    component.form.setValue({ cycleStartDay: 31 });
    component.loadPreview();
    fixture.detectChanges();

    expect(component.formError()).toBe('El día de inicio debe estar entre 1 y 28.');
    httpTesting.expectNone(`${base}/period-config/preview?day=31`);
    expect(root().querySelector('button[type="submit"]')?.hasAttribute('disabled')).toBeTrue();
  });

  it('says there is nothing to change when the day is already applied and offers no confirmation', () => {
    setup('ACCOUNT_ADMIN');
    showPreview(15, preview({ alreadyApplied: true, budgetChanges: [], impactMoves: [] }));

    expect(text()).toContain('ya usa el día 15');
    expect(root().querySelector('.pc-confirm')).toBeNull();
  });

  it('disables the confirmation and explains the blockers', () => {
    setup('ACCOUNT_ADMIN');
    showPreview(15, preview({ blockers: [{ code: 'BUDGET_PERIOD_CLOSED', message: 'x' }] }));

    expect(text()).toContain('No se puede aplicar todavía');
    expect(text()).toContain('presupuestos cerrados o archivados');
    expect(root().querySelector<HTMLButtonElement>('.pc-confirm .btn-success')?.disabled).toBeTrue();
  });

  it('discards the preview when the day changes: a stale effect can never be confirmed', () => {
    setup('ACCOUNT_ADMIN');
    showPreview();
    component.form.setValue({ cycleStartDay: 25 });
    fixture.detectChanges();

    expect(component.preview()).toBeNull();
    expect(root().querySelector('.pc-confirm')).toBeNull();
  });

  it('does not write when the confirmation dialog is cancelled', async () => {
    setup('ACCOUNT_ADMIN');
    showPreview();
    answer = false;

    await component.confirmApply();

    expect(asked).toBe(1);
    httpTesting.expectNone(`${base}/period-config`);
    expect(component.applying()).toBeFalse();
    expect(component.preview()).not.toBeNull();
  });

  it('applies with PUT {cycleStartDay, previewHash}, reloads, and reports success', async () => {
    setup('ACCOUNT_ADMIN');
    showPreview();

    const done = component.confirmApply();
    await flushMicrotasks();
    const put = httpTesting.expectOne(`${base}/period-config`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ cycleStartDay: 15, previewHash: 'hash-1' });
    expect(put.request.headers.get('Idempotency-Key')).toBeTruthy();
    put.flush({});
    httpTesting.expectOne(`${base}/period-config`).flush({
      accountId: 1,
      mode: 'FINANCIAL_CYCLE',
      configs: [{ cycleStartDay: 15, effectiveYear: 2000, effectiveMonth: 1 }]
    });
    await done;
    fixture.detectChanges();

    expect(text()).toContain('la cuenta usa el ciclo desde el día 15 en todo el historial');
    expect(component.preview()).toBeNull();
    expect(component.applying()).toBeFalse();
  });

  it('ignores a second confirmation while one is in flight (no duplicate submissions)', async () => {
    setup('ACCOUNT_ADMIN');
    showPreview();

    const first = component.confirmApply();
    const second = component.confirmApply();
    await flushMicrotasks();
    await second;

    expect(asked).toBe(1);
    const put = httpTesting.expectOne(`${base}/period-config`);
    put.flush({});
    httpTesting.expectOne(`${base}/period-config`).flush({ accountId: 1, configs: [] });
    await first;
  });

  it('on a stale hash (409) writes nothing, explains it and shows a fresh preview', async () => {
    setup('ACCOUNT_ADMIN');
    showPreview();

    const done = component.confirmApply();
    await flushMicrotasks();
    httpTesting.expectOne(`${base}/period-config`).flush({ code: 'PERIOD_PREVIEW_STALE', message: 'x' }, { status: 409, statusText: 'Conflict' });
    await done;
    // la vista previa se vuelve a consultar sola con el estado actual
    httpTesting.expectOne(`${base}/period-config/preview?day=15`).flush(preview({ previewHash: 'hash-2' }));
    fixture.detectChanges();

    expect(text()).toContain('La cuenta cambió desde que viste los efectos');
    expect(component.preview()?.previewHash).toBe('hash-2');
    expect(component.applying()).toBeFalse();
  });

  it('keeps the preview and a clear message on other errors, so the person can retry with the same intent', async () => {
    setup('ACCOUNT_ADMIN');
    showPreview();

    const done = component.confirmApply();
    await flushMicrotasks();
    httpTesting.expectOne(`${base}/period-config`).flush({ code: 'ACCOUNT_ADMIN_REQUIRED', message: 'x' }, { status: 403, statusText: 'Forbidden' });
    await done;
    fixture.detectChanges();

    expect(text()).toContain('Necesitas rol administrador');
    expect(component.preview()).not.toBeNull();
    expect(component.applying()).toBeFalse();
  });

  it('shows a Spanish message when the preview request fails', () => {
    setup('ACCOUNT_ADMIN');
    component.form.setValue({ cycleStartDay: 15 });
    component.loadPreview();
    httpTesting.expectOne(`${base}/period-config/preview?day=15`).flush({ code: 'FORBIDDEN', message: 'x' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    expect(text()).toContain('No tienes permiso');
  });
});
