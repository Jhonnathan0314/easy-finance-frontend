import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiClient } from '../http/api-client';
import { SavingsGoalsApiService } from './savings-goals-api.service';

describe('SavingsGoalsApiService (EF-14)', () => {
  let service: SavingsGoalsApiService; let http: HttpTestingController;
  beforeEach(() => { TestBed.configureTestingModule({ providers: [SavingsGoalsApiService, ApiClient, provideHttpClient(), provideHttpClientTesting()] }); service = TestBed.inject(SavingsGoalsApiService); http = TestBed.inject(HttpTestingController); });
  afterEach(() => http.verify());
  it('lists without optional filters and omits them', () => { service.list(4).subscribe(); const req = http.expectOne('http://localhost:8080/api/v1/accounts/4/savings-goals'); expect(req.request.method).toBe('GET'); expect(req.request.params.keys()).toEqual([]); req.flush([]); });
  it('maps history, update, attach and lifecycle endpoints', () => { service.history(4, 9).subscribe(); expect(http.expectOne('http://localhost:8080/api/v1/accounts/4/savings-goals/9/history').request.method).toBe('GET'); service.attach(4, 3, { purpose: 'Viaje', idempotencyKey: 'k-12345678' }).subscribe(); expect(http.expectOne('http://localhost:8080/api/v1/accounts/4/savings-goals/from-fund/3').request.method).toBe('POST'); service.update(4, 9, { version: 1, fundVersion: 2, idempotencyKey: 'k-12345679' }).subscribe(); expect(http.expectOne('http://localhost:8080/api/v1/accounts/4/savings-goals/9').request.method).toBe('PATCH'); service.transition(4, 9, 'close', 'cerrar', true).subscribe(); const close = http.expectOne((r) => r.url === 'http://localhost:8080/api/v1/accounts/4/savings-goals/9/close'); expect(close.request.method).toBe('POST'); expect(close.request.body.releaseFundBalance).toBeTrue(); });
});
