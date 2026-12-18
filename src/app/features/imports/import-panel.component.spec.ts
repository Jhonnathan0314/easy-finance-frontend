import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { importTypeConfig } from '../../core/imports/import-types';
import { batch, row, xlsx } from '../../core/imports/imports-test-fixtures';
import { ImportsStore } from '../../core/imports/imports.store';
import { AccountStore } from '../../core/state/account.store';
import { AccountResponseDto, ImportTypeKey } from '../../shared/models';
import { ImportPanelComponent } from './import-panel.component';

const BASE = 'http://localhost:8080/api/v1/accounts/1/imports';

export function account(overrides: Partial<AccountResponseDto> = {}): AccountResponseDto {
  return { id: 1, name: 'Casa', description: null, status: 'ACTIVE', currentUserRole: 'ACCOUNT_ADMIN', createdAt: '', updatedAt: '', ...overrides };
}

describe('ImportPanelComponent', () => {
  let fixture: ComponentFixture<ImportPanelComponent>;
  let http: HttpTestingController;
  let current: ReturnType<typeof signal<AccountResponseDto>>;
  let saved: string[];

  function setup(type: ImportTypeKey = 'expenses', acc: AccountResponseDto = account()): void {
    current = signal(acc);
    TestBed.configureTestingModule({
      imports: [ImportPanelComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AccountStore, useValue: { selectedAccount: current, selectedAccountId: signal(1) } }]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ImportPanelComponent);
    fixture.componentRef.setInput('config', importTypeConfig(type));
    fixture.componentRef.setInput('accountId', 1);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const byId = <T extends HTMLElement>(id: string) => el().querySelector(`[data-testid="${id}"]`) as T | null;

  function pick(file: File): void {
    const input = byId<HTMLInputElement>('file-input') as HTMLInputElement;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function previewWith(response = batch(), type = 'expenses'): void {
    pick(xlsx());
    byId('preview')!.click();
    http.expectOne(`${BASE}/${type}/preview`).flush(response);
    fixture.detectChanges();
  }

  const check = (id: string) => {
    const box = byId<HTMLInputElement>(id) as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    saved = [];
    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
  });

  afterEach(() => http.verify());

  it('muestra los siete pasos, columnas obligatorias/opcionales y sin términos técnicos', () => {
    setup();
    const text = el().textContent ?? '';
    expect(el().querySelectorAll('.steps li').length).toBe(7);
    expect(text).toContain('Columnas obligatorias');
    expect(text).toContain('Columnas opcionales');
    expect(text).not.toMatch(/batch|preview|MedioPago/i);
    expect(el().querySelector('ef-help-button')).not.toBeNull();
  });

  it('descarga la plantilla del tipo con su nombre y deshabilita solo mientras descarga', () => {
    setup('incomes');
    byId('download-template')!.click();
    fixture.detectChanges();
    expect(byId<HTMLButtonElement>('download-template')!.disabled).toBeTrue();
    http.expectOne(`${BASE}/incomes/template`).flush(new Blob(['x']));
    fixture.detectChanges();
    expect(saved).toEqual(['plantilla-importacion-ingresos.xlsx']);
    expect(byId<HTMLButtonElement>('download-template')!.disabled).toBeFalse();
  });

  it('rechaza extensión no .xlsx y archivos grandes sin llamar al servidor', () => {
    setup();
    pick(xlsx('datos.csv'));
    expect(byId('file-error')!.textContent).toContain('.xlsx');
    expect(byId<HTMLButtonElement>('preview')!.disabled).toBeTrue();
    pick(xlsx('grande.xlsx', 7 * 1024 * 1024));
    expect(byId('file-error')!.textContent).toContain('7,0 MB');
  });

  it('flujo completo: previsualiza, confirma y muestra importadas/omitidas/rechazadas', () => {
    setup();
    previewWith(batch({ totalRows: 2, validRows: 2, rows: [row(2), row(3)] }));
    expect(el().textContent).toContain('Resumen de la previsualización');
    expect(el().textContent).toContain('Pendiente');
    expect(el().textContent).not.toContain('PENDING');
    expect(byId<HTMLButtonElement>('confirm')!.disabled).toBeFalse();

    byId('confirm')!.click();
    const request = http.expectOne(`${BASE}/expenses/batches/9/confirm`);
    expect(request.request.body).toEqual({ acceptPossibleDuplicates: false, omitInvalidRows: false });
    expect(request.request.headers.get('Idempotency-Key')).toBeTruthy();
    request.flush(batch({ status: 'CONFIRMED', result: { imported: 2, omitted: 0, rejected: 0 } }));
    fixture.detectChanges();

    expect(byId('result-imported')!.textContent).toBe('2');
    expect(byId('result-omitted')!.textContent).toBe('0');
    expect(byId('result-rejected')!.textContent).toBe('0');
    expect(el().querySelector('[aria-live="polite"]')).not.toBeNull();
  });

  it('con filas inválidas bloquea confirmar hasta marcar «Omitir las filas con errores» y lo refleja en el resumen', () => {
    setup();
    const bad = row(3, { valid: false, errors: [{ column: 'Monto', code: 'X', message: 'Monto inválido' }] });
    previewWith(batch({ totalRows: 2, validRows: 1, invalidRows: 1, rows: [row(2), bad] }));

    expect(byId<HTMLButtonElement>('confirm')!.disabled).toBeTrue();
    const issues = el().querySelector('.issues.error')!.textContent!;
    expect(issues).toContain('3');
    expect(issues).toContain('Monto');
    expect(issues).toContain('Monto inválido');

    check('omit-invalid');
    expect(byId<HTMLButtonElement>('confirm')!.disabled).toBeFalse();
    expect(byId('confirm-summary')!.textContent).toContain('Se omitirán 1 filas con errores');

    byId('confirm')!.click();
    const request = http.expectOne(`${BASE}/expenses/batches/9/confirm`);
    expect(request.request.body.omitInvalidRows).toBeTrue();
    request.flush(batch({ status: 'CONFIRMED', result: { imported: 1, omitted: 1, rejected: 0 } }));
    fixture.detectChanges();
    expect(byId('result-omitted')!.textContent).toBe('1');
  });

  it('con posibles duplicados distingue advertencias de errores y exige aceptarlos', () => {
    setup();
    const dup = row(3, { warnings: [{ code: 'POSSIBLE_DUPLICATE', message: 'Se parece a un registro existente' }] });
    previewWith(batch({ totalRows: 2, validRows: 2, possibleDuplicateRows: 1, rows: [row(2), dup] }));

    expect(el().querySelector('.issues.error')).toBeNull();
    expect(el().querySelector('.issues.warning')!.textContent).toContain('Fila 3');
    expect(byId<HTMLButtonElement>('confirm')!.disabled).toBeTrue();
    check('accept-duplicates');
    expect(byId<HTMLButtonElement>('confirm')!.disabled).toBeFalse();
    byId('confirm')!.click();
    const request = http.expectOne(`${BASE}/expenses/batches/9/confirm`);
    expect(request.request.body.acceptPossibleDuplicates).toBeTrue();
    request.flush(batch({ status: 'CONFIRMED', result: { imported: 2, omitted: 0, rejected: 0 } }));
  });

  it('bloquea la confirmación si el archivo ya fue importado y muestra la fecha', () => {
    setup();
    previewWith(batch({ alreadyImported: { batchId: 4, confirmedAt: '2026-12-01T15:00:00Z' } }));
    expect(byId('already-imported')!.textContent).toContain('ya se importó');
    expect(byId<HTMLButtonElement>('confirm')!.disabled).toBeTrue();
  });

  it('muestra el error del confirm traducido y permite reintentar', () => {
    setup();
    previewWith();
    byId('confirm')!.click();
    http.expectOne(`${BASE}/expenses/batches/9/confirm`).flush({ code: 'IMPORT_HAS_INVALID_ROWS', message: 'invalid rows' }, { status: 422, statusText: 'x' });
    fixture.detectChanges();
    expect(byId('import-error')!.textContent).toContain('filas con errores');
    expect(byId<HTMLButtonElement>('confirm')!.disabled).toBeFalse();
  });

  const bad3 = () => row(3, { valid: false, errors: [{ column: 'Monto', code: 'X', message: 'Monto inválido' }] });
  const withInvalid = () => batch({ totalRows: 3, validRows: 2, invalidRows: 1, rows: [row(2), bad3(), row(4)] });

  it('explica la importación atómica y deja la casilla desmarcada con etiquetas claras', () => {
    setup();
    previewWith(withInvalid());
    expect(byId('atomic-note')!.textContent).toContain('Por defecto la importación es atómica: se importa todo o nada');
    const box = byId<HTMLInputElement>('omit-invalid')!;
    expect(box.checked).toBeFalse();
    expect(box.parentElement!.textContent).toContain('1 filas con errores se omitirán y NO se importarán');
    expect(byId('confirm')!.textContent!.trim()).toBe('Importar 2 filas');
    check('omit-invalid');
    expect(byId('confirm')!.textContent!.trim()).toBe('Importar 2 filas y omitir 1 con errores');
  });

  it('sin la casilla nunca se envía omitInvalidRows=true y se reinicia al cargar otro archivo', () => {
    setup();
    previewWith(withInvalid());
    check('omit-invalid');
    byId('reset')!.click();
    fixture.detectChanges();
    previewWith(withInvalid());
    expect(byId<HTMLInputElement>('omit-invalid')!.checked).toBeFalse();
    expect(byId<HTMLButtonElement>('confirm')!.disabled).toBeTrue();
    expect(TestBed.inject(ImportsStore).stateOf('expenses').omitInvalidRows).toBeFalse();
  });

  it('resultado con omitidas: avisa que NO se importaron y cómo corregirlas', () => {
    setup();
    previewWith(withInvalid());
    check('omit-invalid');
    byId('confirm')!.click();
    http.expectOne(`${BASE}/expenses/batches/9/confirm`).flush(batch({ status: 'CONFIRMED', result: { imported: 1, omitted: 1, rejected: 1 } }));
    fixture.detectChanges();
    expect(byId('result-omitted-notice')!.textContent).toContain('NO se importaron');
    expect(byId('result-omitted-notice')!.textContent).toContain('vuelve a cargarlo');
    expect(byId('result-rejected-notice')!.textContent).toContain('revalidarlas');
    expect(el().textContent).toContain('Omitidas por error');
  });

  it('error atómico del confirm: no es éxito parcial y conserva la previsualización', () => {
    setup();
    previewWith();
    byId('confirm')!.click();
    http.expectOne(`${BASE}/expenses/batches/9/confirm`).flush({ code: 'IMPORT_CONFIRMATION_FAILED', message: 'x', details: { row: 7 } }, { status: 422, statusText: 'x' });
    fixture.detectChanges();
    expect(byId('import-error')!.textContent).toContain('no se importó ninguna fila');
    expect(byId('import-error-row')!.textContent).toContain('7');
    expect(byId('result')).toBeNull();
    expect(el().querySelector('ef-import-preview')).not.toBeNull();
  });

  it('«Cargar otro archivo» limpia el estado del tipo', () => {
    setup();
    previewWith();
    byId('reset')!.click();
    fixture.detectChanges();
    expect(el().querySelector('ef-import-preview')).toBeNull();
    expect(byId('reset')).toBeNull();
    expect(TestBed.inject(ImportsStore).stateOf('expenses').file).toBeNull();
  });

  it('exige ADMIN para categorías, medios de pago y presupuesto, y explica por qué', () => {
    for (const type of ['categories', 'payment-methods', 'budgets'] as ImportTypeKey[]) {
      TestBed.resetTestingModule();
      setup(type, account({ currentUserRole: 'ACCOUNT_MEMBER' }));
      expect(byId('blocked-reason')!.textContent).toContain('administrador');
      expect(byId<HTMLButtonElement>('download-template')!.disabled).toBeTrue();
      expect(byId<HTMLInputElement>('file-input')!.disabled).toBeTrue();
    }
  });

  it('un miembro puede importar gastos, ingresos y deudas', () => {
    for (const type of ['expenses', 'incomes', 'debts'] as ImportTypeKey[]) {
      TestBed.resetTestingModule();
      setup(type, account({ currentUserRole: 'ACCOUNT_MEMBER' }));
      expect(byId('blocked-reason')).toBeNull();
      expect(byId<HTMLInputElement>('file-input')!.disabled).toBeFalse();
    }
  });

  it('cuenta archivada: texto preciso y todo deshabilitado', () => {
    setup('expenses', account({ status: 'ARCHIVED' }));
    expect(byId('blocked-reason')!.textContent).toContain('ninguna pestaña');
    expect(byId<HTMLInputElement>('file-input')!.disabled).toBeTrue();
  });
});
