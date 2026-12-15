import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PeriodsApiService } from './periods-api.service';

describe('PeriodsApiService', () => {
  const base = 'http://localhost:8080/api/v1/accounts/1';
  let service: PeriodsApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PeriodsApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('gets the period configuration', () => {
    service.getPeriodConfig(1).subscribe();

    const request = httpTesting.expectOne(`${base}/period-config`);
    expect(request.request.method).toBe('GET');
    request.flush({ accountId: 1, configs: [] });
  });

  it('reads the uniform preview with GET and the day as query parameter', () => {
    service.previewUniformCycle(1, 15).subscribe();

    const request = httpTesting.expectOne(`${base}/period-config/preview?day=15`);
    expect(request.request.method).toBe('GET');
    request.flush({});
  });

  it('applies with PUT, the exact body and a mandatory Idempotency-Key that survives a retry of the same intent', () => {
    const body = { cycleStartDay: 15, previewHash: 'h1' };
    service.applyUniformCycle(1, body).subscribe({ error: () => undefined });
    const first = httpTesting.expectOne(`${base}/period-config`);
    expect(first.request.method).toBe('PUT');
    expect(first.request.body).toEqual(body);
    const key = first.request.headers.get('Idempotency-Key');
    expect(key).toBeTruthy();
    first.error(new ProgressEvent('network'));

    service.applyUniformCycle(1, body).subscribe();
    const retry = httpTesting.expectOne(`${base}/period-config`);
    expect(retry.request.headers.get('Idempotency-Key')).toBe(key);
    retry.flush({});

    // completed: the next intent (even with the same body) gets a new key; another preview hash is another intent too
    service.applyUniformCycle(1, body).subscribe();
    const next = httpTesting.expectOne(`${base}/period-config`);
    expect(next.request.headers.get('Idempotency-Key')).not.toBe(key);
    next.flush({});
    service.applyUniformCycle(1, { cycleStartDay: 15, previewHash: 'h2' }).subscribe();
    httpTesting.expectOne(`${base}/period-config`).flush({});
  });

  it('keeps the key on uncertain outcomes (no response, 5xx, 408, idempotency in progress) and releases it on a definitive rejection', () => {
    const body = { cycleStartDay: 15, previewHash: 'h1' };
    const keyOf = () => {
      service.applyUniformCycle(1, body).subscribe({ error: () => undefined });
      const req = httpTesting.expectOne(`${base}/period-config`);
      return { req, key: req.request.headers.get('Idempotency-Key') };
    };
    const uncertain: Array<[object, { status: number; statusText: string }]> = [
      [{ code: 'X' }, { status: 503, statusText: 'Unavailable' }],
      [{ code: 'X' }, { status: 408, statusText: 'Timeout' }],
      [{ code: 'IDEMPOTENCY_CONFLICT' }, { status: 409, statusText: 'Conflict' }]
    ];
    let { req, key } = keyOf();
    req.error(new ProgressEvent('network'));
    for (const [payload, opts] of uncertain) {
      const next = keyOf();
      expect(next.key).toBe(key);
      next.req.flush(payload, opts);
    }

    const definitive = keyOf();
    expect(definitive.key).toBe(key);
    definitive.req.flush({ code: 'PERIOD_PREVIEW_STALE' }, { status: 409, statusText: 'Conflict' });
    const afterRejection = keyOf();
    expect(afterRejection.key).not.toBe(key);
    afterRejection.req.flush({});
  });

  it('resolves by label and by date, sending cycleStartDay only for retrospective', () => {
    service.resolvePeriod(1, { year: 2027, month: 1, periodType: 'FINANCIAL_CYCLE', cycleStartDay: 15 }).subscribe();
    httpTesting.expectOne(`${base}/periods/resolve?year=2027&month=1&periodType=FINANCIAL_CYCLE`).flush({});

    service.resolvePeriod(1, { year: 2027, month: 1, periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 15 }).subscribe();
    httpTesting
      .expectOne(`${base}/periods/resolve?year=2027&month=1&periodType=RETROSPECTIVE_CYCLE&cycleStartDay=15`)
      .flush({});

    service.resolvePeriod(1, { date: '2026-12-14' }).subscribe();
    const byDate = httpTesting.expectOne(`${base}/periods/resolve?date=2026-12-14`);
    expect(byDate.request.method).toBe('GET');
    byDate.flush({});
  });

  it('lists periods accepting an array or an object envelope', () => {
    const results: unknown[] = [];
    service.listPeriods(1, { count: 3, periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 15 }).subscribe((r) => results.push(r));
    httpTesting
      .expectOne(`${base}/periods?count=3&periodType=RETROSPECTIVE_CYCLE&cycleStartDay=15`)
      .flush([{ year: 2026, month: 11, start: '2026-10-15', end: '2026-11-14' }]);

    service.listPeriods(1).subscribe((r) => results.push(r));
    httpTesting.expectOne(`${base}/periods`).flush({ items: [] });

    expect(results).toEqual([[{ year: 2026, month: 11, start: '2026-10-15', end: '2026-11-14' }], []]);
  });

});
