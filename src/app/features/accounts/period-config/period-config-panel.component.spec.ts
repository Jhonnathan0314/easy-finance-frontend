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
  let onAsk: (() => void) | null;
  let selectedAccountId: ReturnType<typeof signal<number>>;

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
    onAsk = null;
    selectedAccountId = signal(1);
    TestBed.configureTestingModule({
      imports: [PeriodConfigPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AccountStore,
          useValue: { selectedAccountId, selectedAccount: signal({ id: 1, name: 'Casa', status: 'ACTIVE', currentUserRole: role }) }
        },
        { provide: DialogService, useValue: { confirm: () => { asked += 1; onAsk?.(); return Promise.resolve(answer); } } }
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
    expect(content).toContain('1 presupuestos conservan su etiqueta y su plan, y su ventana de fechas se reinterpreta con el día nuevo');
    expect(content).not.toContain('conservan su mes y sus montos');
    expect(content).not.toContain('no cambia ningún importe, gasto ni ingreso');
    expect(content).toContain('3 cuotas de deudas se reubican');
    expect(content).toContain('1 activas, 1 pagadas y 1 canceladas');
    expect(content).toContain('2 de ellas (0 activas, 1 pagadas y 1 canceladas)');
    expect(content).toContain('fecha de vencimiento');
    expect(content).not.toContain('fecha de pago');
    expect(content).toContain('2027-06');
    expect(content).toContain('4 ingresos con período asignado a mano se conservan');
    expect(content).toContain('6 ocurrencias futuras');
    // el detalle completo está en secciones expandibles, cerradas por defecto y sin tablas pintadas
    expect(content).toContain('Ver los 1 presupuestos que cambian de fechas');
    expect(content).toContain('Ver el gasto manual de 2 presupuestos');
    expect(content).toContain('Ver las 3 cuotas que se reubican');
    expect(root().querySelectorAll('.pc-table').length).toBe(0);
  });

  function open(index: number): void {
    const detail = root().querySelectorAll('details.pc-detail')[index] as HTMLDetailsElement;
    detail.open = true;
    detail.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
  }

  it('shows the complete detail from the existing response when a section is expanded (no new requests)', () => {
    setup('ACCOUNT_ADMIN');
    showPreview();

    open(0);
    open(1);
    open(2);

    const tables = root().querySelectorAll('.pc-table');
    expect(tables.length).toBe(3);
    expect(tables[0].querySelectorAll('tbody tr').length).toBe(1);
    expect(tables[1].querySelectorAll('tbody tr').length).toBe(2); // todas las filas, también las que no cambian
    expect(tables[2].querySelectorAll('tbody tr').length).toBe(3);
    expect(tables[2].textContent).toContain('Vence');
    expect(tables[2].textContent).toContain('2026-12-20');
    expect(tables[2].textContent).toContain('Pagada');
    expect(tables[2].textContent).toContain('Cancelada');
    httpTesting.verify(); // sin peticiones nuevas
  });

  it('does not assume that normalized installments are paid or cancelled: counts them by their real status', () => {
    setup('ACCOUNT_ADMIN');
    const body = preview();
    body.impactMoves = [
      { ...body.impactMoves[0], impactId: 11, status: 'ACTIVE', reason: 'COHERENCE' },
      { ...body.impactMoves[1], impactId: 12, status: 'PAID', reason: 'COHERENCE' },
      { ...body.impactMoves[2], impactId: 13, status: 'ACTIVE', reason: 'REANCHORED' }
    ];
    showPreview(15, body);

    expect(text()).toContain('2 de ellas (1 activas, 1 pagadas y 0 canceladas)');
    expect(text()).not.toContain('están pagadas o canceladas');

    body.impactMoves = body.impactMoves.map((move) => ({ ...move, reason: 'REANCHORED' }));
    showPreview(15, body);
    expect(root().querySelector('.pc-note')).toBeNull();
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

  it('R1: with the apply disabled by the backend it explains it, disables the button and never writes, even when confirmApply is called directly', async () => {
    setup('ACCOUNT_ADMIN');
    showPreview(15, preview({ applyEnabled: false }));

    expect(root().querySelector('[data-testid="apply-disabled"]')?.textContent).toContain('todavía no está habilitado');
    expect(root().querySelector<HTMLButtonElement>('.pc-confirm .btn-success')?.disabled).toBeTrue();
    expect(text()).toContain('Puedes ver sus efectos');

    await component.confirmApply();

    expect(asked).toBe(0);
    httpTesting.expectNone(`${base}/period-config`);
  });

  it('R1: when the backend does not report the flag (or reports it enabled) the confirmation works as before and shows no notice', () => {
    setup('ACCOUNT_ADMIN');
    showPreview(15, preview({ applyEnabled: true }));

    expect(root().querySelector('[data-testid="apply-disabled"]')).toBeNull();
    expect(root().querySelector<HTMLButtonElement>('.pc-confirm .btn-success')?.disabled).toBeFalse();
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

  it('cancels the request and discards the response when the day changes while the preview is loading', () => {
    setup('ACCOUNT_ADMIN');
    component.form.setValue({ cycleStartDay: 15 });
    component.loadPreview();
    const request = httpTesting.expectOne(`${base}/period-config/preview?day=15`);

    component.form.setValue({ cycleStartDay: 25 });
    fixture.detectChanges();

    expect(request.cancelled).toBeTrue();
    expect(component.previewLoading()).toBeFalse();
    expect(component.preview()).toBeNull();
  });

  it('discards a response that does not belong to the requested day or account (defensive)', () => {
    setup('ACCOUNT_ADMIN');
    component.form.setValue({ cycleStartDay: 15 });
    component.loadPreview();
    httpTesting.expectOne(`${base}/period-config/preview?day=15`).flush(preview({ targetDay: 25 }));
    expect(component.preview()).toBeNull();

    component.loadPreview();
    httpTesting.expectOne(`${base}/period-config/preview?day=15`).flush(preview({ accountId: 2 }));
    expect(component.preview()).toBeNull();
  });

  it('cancels the request and clears the screen when the account changes during the query and when a preview is shown', () => {
    setup('ACCOUNT_ADMIN');
    component.form.setValue({ cycleStartDay: 15 });
    component.loadPreview();
    const request = httpTesting.expectOne(`${base}/period-config/preview?day=15`);

    selectedAccountId.set(2);
    fixture.detectChanges();
    expect(request.cancelled).toBeTrue();
    expect(component.preview()).toBeNull();

    selectedAccountId.set(1);
    fixture.detectChanges();
    showPreview();
    expect(component.preview()).not.toBeNull();
    selectedAccountId.set(2);
    fixture.detectChanges();
    expect(component.preview()).toBeNull();
    expect(root().querySelector('.pc-confirm')).toBeNull();
  });

  it('blocks the submission if the account changes while the confirmation dialog is open', async () => {
    setup('ACCOUNT_ADMIN');
    showPreview();
    onAsk = () => selectedAccountId.set(2);

    await component.confirmApply();
    fixture.detectChanges();

    httpTesting.expectNone(`${base}/period-config`);
    httpTesting.expectNone('http://localhost:8080/api/v1/accounts/2/period-config');
    expect(component.applying()).toBeFalse();
    expect(component.preview()).toBeNull();
  });

  it('blocks the submission if the day in the field changes while the dialog is open, and says why', async () => {
    setup('ACCOUNT_ADMIN');
    showPreview();
    onAsk = () => component.form.controls.cycleStartDay.setValue(25);

    await component.confirmApply();
    fixture.detectChanges();

    httpTesting.expectNone(`${base}/period-config`);
    expect(text()).toContain('cambiaron mientras confirmabas, así que no se aplicó nada');
    expect(component.applying()).toBeFalse();
    expect(component.form.enabled).toBeTrue();
  });

  it('blocks the submission if the preview shown is replaced while the dialog is open', async () => {
    setup('ACCOUNT_ADMIN');
    showPreview();
    onAsk = () => component.preview.set({ ...preview(), previewHash: 'otra' } as never);

    await component.confirmApply();
    fixture.detectChanges();

    httpTesting.expectNone(`${base}/period-config`);
    expect(text()).toContain('cambiaron mientras confirmabas');
  });

  it('keeps the day field locked while applying and sends exactly the intent of the preview', async () => {
    setup('ACCOUNT_ADMIN');
    showPreview();
    let lockedDuringDialog = false;
    onAsk = () => (lockedDuringDialog = component.form.disabled);

    const done = component.confirmApply();
    await flushMicrotasks();
    const put = httpTesting.expectOne(`${base}/period-config`);
    expect(put.request.body).toEqual({ cycleStartDay: 15, previewHash: 'hash-1' });
    put.flush({});
    httpTesting.expectOne(`${base}/period-config`).flush({ accountId: 1, configs: [] });
    await done;

    expect(lockedDuringDialog).toBeTrue();
    expect(component.form.enabled).toBeTrue();
  });

  describe('resultado incierto del PUT (F3-R01)', () => {
    const applied = { accountId: 1, mode: 'FINANCIAL_CYCLE', configs: [{ cycleStartDay: 15, effectiveYear: 2000, effectiveMonth: 1 }] };

    async function failFirstPut(fail: (put: ReturnType<HttpTestingController['expectOne']>) => void): Promise<string | null> {
      showPreview();
      const done = component.confirmApply();
      await flushMicrotasks();
      const put = httpTesting.expectOne(`${base}/period-config`);
      const key = put.request.headers.get('Idempotency-Key');
      fail(put);
      await done;
      fixture.detectChanges();
      return key;
    }

    it('a lost response (no status) is reported as uncertain, not as a definitive failure, and keeps the preview', async () => {
      setup('ACCOUNT_ADMIN');
      await failFirstPut((put) => put.error(new ProgressEvent('error')));

      expect(text()).toContain('No pudimos confirmar si el día 15 se aplicó');
      expect(text()).not.toContain('No se modificó nada');
      expect(component.uncertain()).not.toBeNull();
      expect(component.preview()).not.toBeNull();
      expect(component.applying()).toBeFalse();
      const apply = Array.from(root().querySelectorAll('.pc-confirm button')).find((b) => b.textContent?.includes('Aplicar el día')) as HTMLButtonElement;
      expect(apply.disabled).toBeTrue();
    });

    it('a 5xx is uncertain too', async () => {
      setup('ACCOUNT_ADMIN');
      await failFirstPut((put) => put.flush({ code: 'INTERNAL_ERROR' }, { status: 503, statusText: 'Service Unavailable' }));
      expect(component.uncertain()).not.toBeNull();
    });

    it('a definitive 4xx rejection is not uncertain', async () => {
      setup('ACCOUNT_ADMIN');
      await failFirstPut((put) => put.flush({ code: 'PERIOD_UNIFORM_BLOCKED' }, { status: 422, statusText: 'Unprocessable' }));
      httpTesting.expectOne(`${base}/period-config/preview?day=15`).flush(preview({ previewHash: 'hash-2' }));
      expect(component.uncertain()).toBeNull();
    });

    it('retry after a response lost post-commit reuses the same Idempotency-Key and the same body (backend replays: no duplicate event)', async () => {
      setup('ACCOUNT_ADMIN');
      const key = await failFirstPut((put) => put.error(new ProgressEvent('error')));

      component.retryUncertain();
      const retry = httpTesting.expectOne(`${base}/period-config`);
      expect(retry.request.method).toBe('PUT');
      expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
      expect(retry.request.body).toEqual({ cycleStartDay: 15, previewHash: 'hash-1' });
      retry.flush({});
      httpTesting.expectOne(`${base}/period-config`).flush(applied);
      await flushMicrotasks();
      fixture.detectChanges();

      expect(text()).toContain('Listo: la cuenta usa el ciclo desde el día 15');
      expect(component.uncertain()).toBeNull();
      expect(component.preview()).toBeNull();
      expect(component.applying()).toBeFalse();
    });

    it('an uncertain intent cannot be discarded: it blocks any other intent until the retry resolves it, and a rejected retry requires a new query', async () => {
      setup('ACCOUNT_ADMIN');
      const key = await failFirstPut((put) => put.error(new ProgressEvent('error')));

      // no hay «Cerrar», «Ver efectos» y «Aplicar» están bloqueados y ni siquiera se pide otra vista previa
      expect(Array.from(root().querySelectorAll('button')).some((b) => b.textContent?.trim() === 'Cerrar')).toBeFalse();
      expect((root().querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBeTrue();
      component.loadPreview();
      await component.confirmApply();
      httpTesting.expectNone(`${base}/period-config`);
      httpTesting.expectNone(`${base}/period-config/preview?day=15`);

      // el reintento recibe un rechazo definitivo (hash obsoleto): la intención original queda resuelta y se pide una consulta nueva
      component.retryUncertain();
      const retry = httpTesting.expectOne(`${base}/period-config`);
      expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
      retry.flush({ code: 'PERIOD_PREVIEW_STALE' }, { status: 409, statusText: 'Conflict' });
      await flushMicrotasks();
      expect(component.uncertain()).toBeNull();
      expect(component.preview()).toBeNull();
      httpTesting.expectOne(`${base}/period-config/preview?day=15`).flush(preview({ previewHash: 'hash-9' }));
      fixture.detectChanges();

      // la intención nueva usa una clave distinta
      const done = component.confirmApply();
      await flushMicrotasks();
      const put = httpTesting.expectOne(`${base}/period-config`);
      expect(put.request.headers.get('Idempotency-Key')).not.toBe(key);
      expect(put.request.body).toEqual({ cycleStartDay: 15, previewHash: 'hash-9' });
      put.flush({});
      httpTesting.expectOne(`${base}/period-config`).flush(applied);
      await done;
    });

    it('the uncertain intent survives changing the day and changing account (A → B → A) and is retried with its original key and body', async () => {
      setup('ACCOUNT_ADMIN');
      const key = await failFirstPut((put) => put.error(new ProgressEvent('error')));

      component.form.controls.cycleStartDay.setValue(25);
      expect(component.preview()).toBeNull(); // la vista previa antigua no se reutiliza
      selectedAccountId.set(2);
      fixture.detectChanges();
      expect(component.uncertain()).toBeNull(); // la cuenta B no hereda el aviso
      selectedAccountId.set(1);
      fixture.detectChanges();

      expect(component.uncertain()?.day).toBe(15);
      expect(text()).toContain('No pudimos confirmar si el día 15 se aplicó');
      expect(component.preview()).toBeNull();

      component.retryUncertain();
      const retry = httpTesting.expectOne(`${base}/period-config`);
      expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
      expect(retry.request.body).toEqual({ cycleStartDay: 15, previewHash: 'hash-1' });
      retry.flush({});
      httpTesting.expectOne(`${base}/period-config`).flush(applied);
      await flushMicrotasks();
      fixture.detectChanges();
      expect(component.uncertain()).toBeNull();
      expect(text()).toContain('Listo: la cuenta usa el ciclo desde el día 15');
    });

    it('a failed reload after a successful PUT reports the change as applied and does not fall back to calendar mode', async () => {
      setup('ACCOUNT_ADMIN', applied);
      const before = component.currentStartDay();
      showPreview(20, preview({ targetDay: 20, previewHash: 'h20' }));

      const done = component.confirmApply();
      await flushMicrotasks();
      httpTesting.expectOne(`${base}/period-config`).flush({});
      httpTesting.expectOne(`${base}/period-config`).flush({ code: 'X' }, { status: 500, statusText: 'Server Error' });
      await done;
      fixture.detectChanges();

      expect(text()).toContain('Listo: la cuenta usa el ciclo desde el día 20');
      expect(text()).toContain('El cambio se aplicó, pero no pudimos actualizar esta pantalla');
      expect(component.uncertain()).toBeNull();
      expect(component['periodStore'].usesCycles()).toBeTrue();
      expect(component.currentStartDay()).toBe(before);

      component.refreshAfterApply();
      httpTesting.expectOne(`${base}/period-config`).flush({ ...applied, configs: [{ cycleStartDay: 20, effectiveYear: 2000, effectiveMonth: 1 }] });
      fixture.detectChanges();
      expect(component.currentStartDay()).toBe(20);
      expect(text()).not.toContain('no pudimos actualizar');
    });
  });

  describe('cambio de cuenta durante el PUT (cuenta A en vuelo, cuenta B seleccionada)', () => {
    it('the late response of account A neither shows success nor overwrites the state of account B', async () => {
      setup('ACCOUNT_ADMIN');
      showPreview();
      const done = component.confirmApply();
      await flushMicrotasks();
      const put = httpTesting.expectOne(`${base}/period-config`);

      // se pasa a la cuenta B (su estado de ciclos ya está cargado en el store)
      component['periodStore']['setState']({ accountId: 2, mode: 'CALENDAR_MONTH', businessDate: null, currentPeriod: null, configs: [], pendingConfig: null });
      selectedAccountId.set(2);
      fixture.detectChanges();
      expect(component.applying()).toBeFalse();

      put.flush({});
      httpTesting.expectOne(`${base}/period-config`).flush({ accountId: 1, mode: 'FINANCIAL_CYCLE', configs: [{ cycleStartDay: 15, effectiveYear: 2000, effectiveMonth: 1 }] });
      await done;
      fixture.detectChanges();

      expect(component['periodStore']['state']()?.accountId).toBe(2);
      expect(component['periodStore'].usesCycles()).toBeFalse();
      expect(text()).not.toContain('Listo:');
      expect(component.uncertain()).toBeNull();
      expect(component.reloadFailed()).toBeFalse();
    });

    it('a late uncertain failure of account A does not raise a warning in account B', async () => {
      setup('ACCOUNT_ADMIN');
      showPreview();
      const done = component.confirmApply();
      await flushMicrotasks();
      const put = httpTesting.expectOne(`${base}/period-config`);
      selectedAccountId.set(2);
      fixture.detectChanges();

      put.error(new ProgressEvent('error'));
      await done;

      expect(component.uncertain()).toBeNull();
      expect(component.formError()).toBeNull();
    });
  });

  describe('generación de la operación (F3-R04: A → B → A)', () => {
    const applied = { accountId: 1, mode: 'FINANCIAL_CYCLE', configs: [{ cycleStartDay: 15, effectiveYear: 2000, effectiveMonth: 1 }] };
    const roundTrip = () => {
      selectedAccountId.set(2);
      fixture.detectChanges();
      selectedAccountId.set(1);
      fixture.detectChanges();
    };

    it('a late successful PUT of the previous visit to account A updates the store but shows nothing in the new visit', async () => {
      setup('ACCOUNT_ADMIN');
      showPreview();
      const done = component.confirmApply();
      await flushMicrotasks();
      const put = httpTesting.expectOne(`${base}/period-config`);
      roundTrip();

      put.flush({});
      httpTesting.expectOne(`${base}/period-config`).flush(applied);
      await done;
      fixture.detectChanges();

      expect(text()).not.toContain('Listo:');
      expect(component.preview()).toBeNull();
      expect(component.applying()).toBeFalse();
      expect(component.form.enabled).toBeTrue();
      expect(component['periodStore'].unresolvedApplies()).toEqual({});
      expect(component.currentStartDay()).toBe(15); // el store sí quedó al día
    });

    it('a late uncertain failure of the previous visit leaves the intent tracked: the banner shows on returning to A and retry reuses the key', async () => {
      setup('ACCOUNT_ADMIN');
      showPreview();
      const done = component.confirmApply();
      await flushMicrotasks();
      const put = httpTesting.expectOne(`${base}/period-config`);
      const key = put.request.headers.get('Idempotency-Key');
      roundTrip();

      put.error(new ProgressEvent('error'));
      await done;
      fixture.detectChanges();

      expect(component.uncertain()?.day).toBe(15);
      expect(text()).toContain('No pudimos confirmar si el día 15 se aplicó');
      component.retryUncertain();
      const retry = httpTesting.expectOne(`${base}/period-config`);
      expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
      retry.flush({});
      httpTesting.expectOne(`${base}/period-config`).flush(applied);
      await flushMicrotasks();
      expect(component.uncertain()).toBeNull();
    });

    it('a late definitive rejection of the previous visit does not write an error into the new visit', async () => {
      setup('ACCOUNT_ADMIN');
      showPreview();
      const done = component.confirmApply();
      await flushMicrotasks();
      const put = httpTesting.expectOne(`${base}/period-config`);
      roundTrip();

      put.flush({ code: 'PERIOD_PREVIEW_STALE' }, { status: 409, statusText: 'Conflict' });
      await done;
      fixture.detectChanges();

      httpTesting.expectNone(`${base}/period-config/preview?day=15`);
      expect(component.formError()).toBeNull();
      expect(component.preview()).toBeNull();
    });

    it('a preview response of the previous visit is discarded even though account and day match again', () => {
      setup('ACCOUNT_ADMIN');
      component.form.setValue({ cycleStartDay: 15 });
      component.loadPreview();
      const request = httpTesting.expectOne(`${base}/period-config/preview?day=15`);
      roundTrip();
      fixture.detectChanges();

      expect(request.cancelled).toBeTrue();
      expect(component.preview()).toBeNull();
      expect(component.previewLoading()).toBeFalse();
    });

    it('the confirmation dialog of the previous visit cannot submit, even if an identical preview is shown again after A → B → A', async () => {
      setup('ACCOUNT_ADMIN');
      showPreview();
      onAsk = () => {
        roundTrip();
        component.form.setValue({ cycleStartDay: 15 });
        component.loadPreview();
        httpTesting.expectOne(`${base}/period-config/preview?day=15`).flush(preview());
      };

      await component.confirmApply();
      fixture.detectChanges();

      httpTesting.expectNone(`${base}/period-config`);
      expect(component.applying()).toBeFalse();
    });
  });

  describe('cierre de F3-R04/R05: generación tras el diálogo, refresco y operación por cuenta', () => {
    const applied = { accountId: 1, mode: 'FINANCIAL_CYCLE', configs: [{ cycleStartDay: 15, effectiveYear: 2000, effectiveMonth: 1 }] };
    const roundTrip = () => {
      selectedAccountId.set(2);
      fixture.detectChanges();
      selectedAccountId.set(1);
      fixture.detectChanges();
    };

    it('a dialog cancelled after A → B → A does not unlock the form of the new visit operation', async () => {
      setup('ACCOUNT_ADMIN');
      showPreview();
      answer = false;
      onAsk = () => {
        roundTrip();
        // la visita nueva tiene su propia operación en curso
        component.applying.set(true);
        component.form.disable({ emitEvent: false });
      };

      await component.confirmApply();

      expect(component.applying()).toBeTrue();
      expect(component.form.disabled).toBeTrue();
    });

    it('a dialog confirmed after A → B → A touches no signal, shows no error and sends nothing', async () => {
      setup('ACCOUNT_ADMIN');
      showPreview();
      onAsk = () => {
        roundTrip();
        component.applying.set(true);
        component.form.disable({ emitEvent: false });
      };

      await component.confirmApply();

      httpTesting.expectNone(`${base}/period-config`);
      expect(component.applying()).toBeTrue();
      expect(component.form.disabled).toBeTrue();
      expect(component.formError()).toBeNull();
    });

    it('a late result of refreshAfterApply from the previous visit does not change reloadFailed of the new one', () => {
      setup('ACCOUNT_ADMIN');
      component.reloadFailed.set(true);
      component.refreshAfterApply();
      const request = httpTesting.expectOne(`${base}/period-config`);
      roundTrip();
      component.reloadFailed.set(true); // aviso propio de la visita nueva

      request.flush(applied);

      expect(component.reloadFailed()).toBeTrue();
    });

    it('while a PUT of the account is in flight (even from a previous visit) no other application can be sent for it', async () => {
      setup('ACCOUNT_ADMIN');
      showPreview();
      const first = component.confirmApply();
      await flushMicrotasks();
      const put = httpTesting.expectOne(`${base}/period-config`);
      roundTrip();
      expect(component.inFlight()).toBeTrue();

      showPreview(25, preview({ targetDay: 25, previewHash: 'h25' }));
      await component.confirmApply();
      const apply = Array.from(root().querySelectorAll('.pc-confirm button')).find((b) => b.textContent?.includes('Aplicar el día')) as HTMLButtonElement;
      expect(apply.disabled).toBeTrue();
      httpTesting.expectNone(`${base}/period-config`);

      put.flush({});
      httpTesting.expectOne(`${base}/period-config`).flush(applied);
      await first;
      expect(component.inFlight()).toBeFalse();
    });
  });
});
