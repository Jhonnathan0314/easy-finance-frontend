import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiClient } from '../http/api-client';
import { NetWorthApiService } from './net-worth-api.service';

describe('NetWorthApiService (EF-12)', () => {
  let http: HttpTestingController;
  let service: NetWorthApiService;
  const base = 'http://localhost:8080/api/v1/accounts/4/analytics/net-worth';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [NetWorthApiService, ApiClient, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(NetWorthApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('reads the composition with or without asOf and the changes with from/to', () => {
    service.get(4).subscribe();
    http.expectOne(base).flush({});
    service.get(4, '2026-12-01').subscribe();
    http.expectOne(`${base}?asOf=2026-12-01`).flush({});
    service.changes(4, '2026-12-01', '2026-12-12').subscribe();
    const req = http.expectOne(`${base}/changes?from=2026-12-01&to=2026-12-12`);
    expect(req.request.method).toBe('GET');
    req.flush({});
  });
});
