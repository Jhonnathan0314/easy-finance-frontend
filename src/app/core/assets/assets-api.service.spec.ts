import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiClient } from '../http/api-client';
import { AssetsApiService } from './assets-api.service';

describe('AssetsApiService (EF-12)', () => {
  let service: AssetsApiService;
  let http: HttpTestingController;
  const base = 'http://localhost:8080/api/v1/accounts/4/assets';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [AssetsApiService, ApiClient, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AssetsApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists with filters, reads the detail, creates with idempotencyKey and patches with the version', () => {
    service.list(4, { kind: 'VEHICLE', state: 'ACTIVE', scope: 'FAMILY' }).subscribe();
    http.expectOne(`${base}?kind=VEHICLE&state=ACTIVE&scope=FAMILY`).flush([]);
    service.get(4, 9).subscribe();
    http.expectOne(`${base}/9`).flush({});
    service.create(4, { name: 'Carro', kind: 'VEHICLE', scope: 'FAMILY', idempotencyKey: 'key-12345678' }).subscribe();
    const create = http.expectOne(base);
    expect(create.request.method).toBe('POST');
    expect(create.request.body.idempotencyKey).toBe('key-12345678');
    create.flush({});
    service.update(4, 9, { name: 'Nuevo', version: 3 }).subscribe();
    const patch = http.expectOne(`${base}/9`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ name: 'Nuevo', version: 3 });
    patch.flush({});
    service.changeState(4, 9, 'archive', 3).subscribe();
    const archive = http.expectOne(`${base}/9/archive`);
    expect(archive.request.body).toEqual({ version: 3 });
    archive.flush({});
  });

  it('valuations: create, cancel with reason and replace with key and reason', () => {
    service.listValuations(4, 9).subscribe();
    http.expectOne(`${base}/9/valuations`).flush([]);
    service.createValuation(4, 9, { valuationDate: '2026-06-01', amount: 5, method: 'APPRAISAL', idempotencyKey: 'val-12345678' }).subscribe();
    expect(http.expectOne(`${base}/9/valuations`).request.body.idempotencyKey).toBe('val-12345678');
    service.cancelValuation(4, 9, 7, 'error de captura').subscribe();
    const cancel = http.expectOne(`${base}/9/valuations/7/cancel`);
    expect(cancel.request.body).toEqual({ reason: 'error de captura' });
    service.replaceValuation(4, 9, 7, { valuationDate: '2026-06-01', amount: 6, method: 'APPRAISAL', reason: 'corrección', idempotencyKey: 'rep-12345678' }).subscribe();
    const replace = http.expectOne(`${base}/9/valuations/7/replace`);
    expect(replace.request.body.reason).toBe('corrección');
    expect(replace.request.body.idempotencyKey).toBe('rep-12345678');
  });

  it('ownership and debt links use their own routes', () => {
    service.listOwnership(4, 9).subscribe();
    http.expectOne(`${base}/9/ownership`).flush([]);
    service.adjustOwnership(4, 9, { effectiveFrom: '2026-01-01', percent: 50, idempotencyKey: 'own-12345678' }).subscribe();
    expect(http.expectOne(`${base}/9/ownership`).request.method).toBe('POST');
    service.cancelOwnership(4, 9, 3, 'motivo largo').subscribe();
    http.expectOne(`${base}/9/ownership/3/cancel`);
    service.replaceOwnership(4, 9, 3, { effectiveFrom: '2026-01-01', percent: 40, reason: 'motivo largo', idempotencyKey: 'own-22345678' }).subscribe();
    http.expectOne(`${base}/9/ownership/3/replace`);
    service.listDebtLinks(4, 9).subscribe();
    http.expectOne(`${base}/9/debt-links`).flush([]);
    service.linkDebt(4, 9, { debtId: 5, idempotencyKey: 'lnk-12345678' }).subscribe();
    expect(http.expectOne(`${base}/9/debt-links`).request.body).toEqual({ debtId: 5, idempotencyKey: 'lnk-12345678' });
    service.cancelDebtLink(4, 9, 2, 'motivo largo').subscribe();
    http.expectOne(`${base}/9/debt-links/2/cancel`);
  });

  it('capitalizations and read-only candidates', () => {
    service.capitalize(4, 9, { treatment: 'IMPROVEMENT', expenseId: 40, amount: 8, idempotencyKey: 'cap-12345678' }).subscribe();
    expect(http.expectOne(`${base}/9/capitalizations`).request.body.treatment).toBe('IMPROVEMENT');
    service.cancelCapitalization(4, 9, 11, 'motivo largo').subscribe();
    http.expectOne(`${base}/9/capitalizations/11/cancel`);
    service.replaceCapitalization(4, 9, 11, { treatment: 'MAINTENANCE', expenseId: 40, amount: 8, reason: 'motivo largo', idempotencyKey: 'cap-22345678' }).subscribe();
    http.expectOne(`${base}/9/capitalizations/11/replace`);
    service.capitalizationCandidates(4, { from: '2026-01-01', to: '2026-12-01', minAmount: 100, page: 1 }).subscribe();
    const candidates = http.expectOne(`${base}/capitalization-candidates?from=2026-01-01&to=2026-12-01&minAmount=100&page=1`);
    expect(candidates.request.method).toBe('GET');
  });

  it('disposals carry the incomes and the key; cancel posts the reason', () => {
    service.dispose(4, 9, { disposalDate: '2026-11-01', disposedPercent: 20, incomes: [{ incomeId: 61, amount: 90 }], idempotencyKey: 'dis-12345678' }).subscribe();
    const req = http.expectOne(`${base}/9/disposals`);
    expect(req.request.body.incomes).toEqual([{ incomeId: 61, amount: 90 }]);
    expect(req.request.body.idempotencyKey).toBe('dis-12345678');
    service.cancelDisposal(4, 9, 21, 'motivo largo').subscribe();
    expect(http.expectOne(`${base}/9/disposals/21/cancel`).request.body).toEqual({ reason: 'motivo largo' });
    service.listDisposals(4, 9).subscribe();
    http.expectOne(`${base}/9/disposals`);
  });
});
