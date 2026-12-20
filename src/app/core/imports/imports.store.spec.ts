import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AnalyticsStore } from '../analytics/analytics.store';
import { IMPORT_ERROR_TEXT, rowIssueText, toImportError } from './import-errors';
import { ImportsStore } from './imports.store';
import { batch, xlsx } from './imports-test-fixtures';

const BASE = 'http://localhost:8080/api/v1/accounts/1/imports';

describe('ImportsStore', () => {
  let store: ImportsStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(ImportsStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('valida extensión y tamaño en el cliente con el tamaño real', () => {
    store.selectFile(1, 'expenses', xlsx('datos.csv'));
    expect(store.stateOf('expenses').file).toBeNull();
    expect(store.stateOf('expenses').fileError).toContain('.xlsx');

    store.selectFile(1, 'expenses', xlsx('datos.xlsx', 6 * 1024 * 1024));
    expect(store.stateOf('expenses').fileError).toContain('6,0 MB');
    expect(store.stateOf('expenses').fileError).toContain('5,0 MB');

    store.selectFile(1, 'expenses', xlsx());
    expect(store.stateOf('expenses').file).not.toBeNull();
    expect(store.stateOf('expenses').fileError).toBeNull();
  });

  it('mantiene el flag de plantilla por tipo', () => {
    store.downloadTemplate(1, 'incomes').subscribe();
    expect(store.stateOf('incomes').downloadingTemplate).toBeTrue();
    expect(store.stateOf('expenses').downloadingTemplate).toBeFalse();
    http.expectOne(`${BASE}/incomes/template`).flush(new Blob(['x']));
    expect(store.stateOf('incomes').downloadingTemplate).toBeFalse();
  });

  it('reporta error de plantilla solo en su tipo', () => {
    store.downloadTemplate(1, 'debts').subscribe({ error: () => undefined });
    http.expectOne(`${BASE}/debts/template`).error(new ProgressEvent('error'), { status: 500 });
    expect(store.stateOf('debts').templateError).toContain('plantilla');
    expect(store.stateOf('expenses').templateError).toBeNull();
  });

  it('previsualiza y luego confirma con las opciones marcadas', () => {
    store.selectFile(1, 'categories', xlsx('cat.xlsx'));
    store.preview(1, 'categories').subscribe();
    http.expectOne(`${BASE}/categories/preview`).flush(batch({ importType: 'CATEGORIES', invalidRows: 1, possibleDuplicateRows: 1 }));
    expect(store.stateOf('categories').batch?.batchId).toBe(9);

    store.setOmitInvalidRows('categories', true);
    store.setAcceptPossibleDuplicates('categories', true);
    store.confirm(1, 'categories').subscribe();
    const request = http.expectOne(`${BASE}/categories/batches/9/confirm`);
    expect(request.request.body).toEqual({ acceptPossibleDuplicates: true, omitInvalidRows: true });
    request.flush(batch({ status: 'CONFIRMED', result: { imported: 1, omitted: 1, rejected: 0 } }));
    expect(store.stateOf('categories').batch?.result?.imported).toBe(1);
    expect(store.stateOf('categories').confirming).toBeFalse();
  });

  it('invalida los datos dependientes al confirmar una importación de ingresos (y no otras)', () => {
    const clear = spyOn(TestBed.inject(AnalyticsStore), 'clear');
    store.selectFile(1, 'incomes', xlsx('ing.xlsx'));
    store.preview(1, 'incomes').subscribe();
    http.expectOne(`${BASE}/incomes/preview`).flush(batch({ importType: 'INCOMES' }));
    store.confirm(1, 'incomes').subscribe();
    http.expectOne(`${BASE}/incomes/batches/9/confirm`).flush(batch({ status: 'CONFIRMED', result: { imported: 1, omitted: 0, rejected: 0 } }));
    expect(clear).toHaveBeenCalledTimes(1);

    store.selectFile(1, 'categories', xlsx('cat.xlsx'));
    store.preview(1, 'categories').subscribe();
    http.expectOne(`${BASE}/categories/preview`).flush(batch({ importType: 'CATEGORIES' }));
    store.confirm(1, 'categories').subscribe();
    http.expectOne(`${BASE}/categories/batches/9/confirm`).flush(batch({ status: 'CONFIRMED' }));
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it('reintenta la confirmación con la misma Idempotency-Key tras un error de red', () => {
    store.selectFile(1, 'expenses', xlsx());
    store.preview(1, 'expenses').subscribe();
    http.expectOne(`${BASE}/expenses/preview`).flush(batch());
    const keys: (string | null)[] = [];

    store.confirm(1, 'expenses').subscribe({ error: () => undefined });
    let request = http.expectOne(`${BASE}/expenses/batches/9/confirm`);
    keys.push(request.request.headers.get('Idempotency-Key'));
    request.error(new ProgressEvent('error'), { status: 0 });
    expect(store.stateOf('expenses').error?.message).toContain('conexión');

    store.confirm(1, 'expenses').subscribe();
    request = http.expectOne(`${BASE}/expenses/batches/9/confirm`);
    keys.push(request.request.headers.get('Idempotency-Key'));
    request.flush(batch({ status: 'CONFIRMED', result: { imported: 1, omitted: 0, rejected: 0 } }));

    expect(keys[0]).toBeTruthy();
    expect(keys[0]).toBe(keys[1]);
  });

  it('mapea los códigos del confirm a mensajes en español', () => {
    store.selectFile(1, 'expenses', xlsx());
    store.preview(1, 'expenses').subscribe();
    http.expectOne(`${BASE}/expenses/preview`).flush(batch());
    store.confirm(1, 'expenses').subscribe({ error: () => undefined });
    http.expectOne(`${BASE}/expenses/batches/9/confirm`).flush({ code: 'IMPORT_FILE_ALREADY_IMPORTED', message: 'File already imported' }, { status: 409, statusText: 'Conflict' });
    expect(store.stateOf('expenses').error).toEqual({ code: 'IMPORT_FILE_ALREADY_IMPORTED', message: IMPORT_ERROR_TEXT['IMPORT_FILE_ALREADY_IMPORTED'] });
  });

  it('no envía omitInvalidRows=true sin casilla marcada ni sin filas inválidas', () => {
    const file = xlsx();
    store.selectFile(1, 'expenses', file);
    store.preview(1, 'expenses').subscribe();
    http.expectOne(`${BASE}/expenses/preview`).flush(batch({ invalidRows: 1, validRows: 1, totalRows: 2 }));
    store.confirm(1, 'expenses').subscribe({ error: () => undefined });
    expect(http.expectOne(`${BASE}/expenses/batches/9/confirm`).request.body.omitInvalidRows).toBeFalse();
  });

  it('la casilla se ignora si el lote no tiene filas inválidas', () => {
    store.selectFile(1, 'expenses', xlsx());
    store.preview(1, 'expenses').subscribe();
    http.expectOne(`${BASE}/expenses/preview`).flush(batch());
    store.setOmitInvalidRows('expenses', true);
    expect(store.stateOf('expenses').omitInvalidRows).toBeFalse();
  });

  it('IMPORT_CONFIRMATION_FAILED conserva el lote y expone la fila', () => {
    store.selectFile(1, 'expenses', xlsx());
    store.preview(1, 'expenses').subscribe();
    http.expectOne(`${BASE}/expenses/preview`).flush(batch());
    store.confirm(1, 'expenses').subscribe({ error: () => undefined });
    http.expectOne(`${BASE}/expenses/batches/9/confirm`).flush({ code: 'IMPORT_CONFIRMATION_FAILED', details: { row: 5 } }, { status: 422, statusText: 'x' });
    expect(store.stateOf('expenses').batch?.status).toBe('PREVIEW');
    expect(store.stateOf('expenses').error?.row).toBe(5);
  });

  it('rechaza confirmar sin lote vigente', (done) => {
    store.confirm(1, 'debts').subscribe({
      error: (error) => {
        expect(error.code).toBe('IMPORT_NOT_CONFIRMABLE');
        done();
      }
    });
  });

  it('reset limpia solo el tipo indicado y cambiar de cuenta limpia todo', () => {
    store.selectFile(1, 'expenses', xlsx());
    store.selectFile(1, 'incomes', xlsx());
    store.reset('expenses');
    expect(store.stateOf('expenses').file).toBeNull();
    expect(store.stateOf('incomes').file).not.toBeNull();
    store.selectFile(2, 'debts', xlsx());
    expect(store.stateOf('incomes').file).toBeNull();
  });
});

describe('import-errors', () => {
  const codes = [
    'IMPORT_HAS_INVALID_ROWS',
    'IMPORT_POSSIBLE_DUPLICATES_NOT_ACCEPTED',
    'IMPORT_FILE_ALREADY_IMPORTED',
    'IMPORT_FILE_INVALID_TYPE',
    'IMPORT_FILE_TOO_LARGE',
    'IMPORT_FILE_TEMPLATE_INVALID',
    'IMPORT_TEMPLATE_INVALID'
  ];

  for (const code of codes) {
    it(`traduce ${code}`, () => {
      const info = toImportError({ status: 422, error: { code, message: 'english message the' } });
      expect(info.message).toBe(IMPORT_ERROR_TEXT[code]);
      expect(info.message).not.toMatch(/english/);
    });
  }

  it('usa mensajes por estado HTTP y genérico para códigos desconocidos', () => {
    expect(toImportError({ status: 403, error: {} }).message).toContain('administrador');
    expect(toImportError({ status: 413, error: null }).message).toContain('5 MB');
    expect(toImportError({ status: 500, error: { code: 'OTHER', message: 'Boom was the' } }).message).toBe(IMPORT_ERROR_TEXT['UNKNOWN_ERROR']);
    expect(toImportError({ status: 500, error: { code: 'OTHER', message: 'Algo salió mal' } }).message).toBe('Algo salió mal');
  });

  it('traduce motivos de fila con la misma tabla', () => {
    expect(rowIssueText('IMPORT_FILE_EMPTY', 'x')).toContain('no tiene filas');
    expect(rowIssueText('RARO', 'The value is invalid')).toBe('Valor no válido.');
  });
});
