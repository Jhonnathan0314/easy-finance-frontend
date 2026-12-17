import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ExportsApiService, BACKUP_FALLBACK_FILENAME, FINANCIAL_REPORT_FALLBACK_FILENAME } from './exports-api.service';

const API = 'http://localhost:8080/api/v1';

describe('ExportsApiService', () => {
  let service: ExportsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ExportsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('pide el informe sin parámetros para todo el histórico y toma el nombre del Content-Disposition', () => {
    let name = '';
    service.financialReport(2).subscribe((file) => (name = file.filename));
    const request = http.expectOne(`${API}/accounts/2/exports/financial-report`);
    expect(request.request.params.keys()).toEqual([]);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['x']), { headers: { 'Content-Disposition': 'attachment; filename="informe-casa.xlsx"' } });
    expect(name).toBe('informe-casa.xlsx');
  });

  it('envía from/to y usa el nombre por defecto si falta la cabecera', () => {
    let name = '';
    service.financialReport(2, '2026-01-01', '2026-06-30').subscribe((file) => (name = file.filename));
    const request = http.expectOne((req) => req.url === `${API}/accounts/2/exports/financial-report`);
    expect(request.request.params.get('from')).toBe('2026-01-01');
    expect(request.request.params.get('to')).toBe('2026-06-30');
    request.flush(new Blob(['x']));
    expect(name).toBe(FINANCIAL_REPORT_FALLBACK_FILENAME);
  });

  it('consulta el estado del respaldo y descarga el zip', () => {
    service.backupStatus().subscribe((status) => expect(status.authorized).toBeTrue());
    http.expectOne(`${API}/system/backup/status`).flush({ enabled: true, authorized: true, reason: null });

    let name = '';
    service.backupDownload().subscribe((file) => (name = file.filename));
    const request = http.expectOne(`${API}/system/backup/download`);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['z']));
    expect(name).toBe(BACKUP_FALLBACK_FILENAME);
  });
});
