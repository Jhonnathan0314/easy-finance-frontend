import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ImportsApiService } from './imports-api.service';
import { IMPORT_TYPES, importTypeConfig } from './import-types';
import { batch, xlsx } from './imports-test-fixtures';

const BASE = 'http://localhost:8080/api/v1/accounts/3/imports';

describe('ImportsApiService', () => {
  let service: ImportsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ImportsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  for (const type of IMPORT_TYPES) {
    it(`descarga la plantilla y previsualiza ${type.key} en /imports/${type.path}`, () => {
      const file = xlsx();
      service.downloadTemplate(3, type).subscribe();
      const template = http.expectOne(`${BASE}/${type.path}/template`);
      expect(template.request.method).toBe('GET');
      expect(template.request.responseType).toBe('blob');
      template.flush(new Blob(['x']));

      service.preview(3, type, file).subscribe();
      const preview = http.expectOne(`${BASE}/${type.path}/preview`);
      expect(preview.request.method).toBe('POST');
      expect(preview.request.body instanceof FormData).toBeTrue();
      expect(preview.request.body.get('file')).toBe(file);
      expect(preview.request.headers.has('Content-Type')).toBeFalse();
      preview.flush(batch());
    });
  }

  it('confirma con cuerpo JSON y cabecera Idempotency-Key', () => {
    const expenses = importTypeConfig('expenses');
    service.confirm(3, expenses, 9, { acceptPossibleDuplicates: true, omitInvalidRows: false }).subscribe();
    const request = http.expectOne(`${BASE}/expenses/batches/9/confirm`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ acceptPossibleDuplicates: true, omitInvalidRows: false });
    expect(request.request.headers.get('Idempotency-Key')).toBeTruthy();
    request.flush(batch({ status: 'CONFIRMED' }));
  });

  it('reutiliza la Idempotency-Key en el reintento del mismo intento y genera otra tras un éxito', () => {
    const budgets = importTypeConfig('budgets');
    const body = { acceptPossibleDuplicates: false, omitInvalidRows: true };
    const keys: string[] = [];
    const send = () => service.confirm(3, budgets, 4, body).subscribe({ error: () => undefined });
    const next = (fail: boolean) => {
      const request = http.expectOne(`${BASE}/budgets/annual/batches/4/confirm`);
      keys.push(request.request.headers.get('Idempotency-Key') as string);
      if (fail) {
        request.flush({ code: 'X' }, { status: 503, statusText: 'Unavailable' });
      } else {
        request.flush(batch({ status: 'CONFIRMED' }));
      }
    };

    send();
    next(true);
    send();
    next(false);
    send();
    next(false);

    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('usa otra clave si cambian las opciones de confirmación (otra intención)', () => {
    const expenses = importTypeConfig('expenses');
    service.confirm(3, expenses, 9, { acceptPossibleDuplicates: false, omitInvalidRows: false }).subscribe({ error: () => undefined });
    const first = http.expectOne(`${BASE}/expenses/batches/9/confirm`);
    const firstKey = first.request.headers.get('Idempotency-Key');
    first.flush({}, { status: 500, statusText: 'x' });
    service.confirm(3, expenses, 9, { acceptPossibleDuplicates: false, omitInvalidRows: true }).subscribe({ error: () => undefined });
    const second = http.expectOne(`${BASE}/expenses/batches/9/confirm`);
    expect(second.request.headers.get('Idempotency-Key')).not.toBe(firstKey);
    second.flush({}, { status: 500, statusText: 'x' });
  });
});
