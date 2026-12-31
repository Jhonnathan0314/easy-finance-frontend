import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AutomationApiService } from './automation-api.service';

describe('AutomationApiService', () => {
  let service: AutomationApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AutomationApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('gets the pending movements of the account', () => {
    service.getPending(5).subscribe((view) => expect(view.pendingCount).toBe(0));

    const request = httpTesting.expectOne((req) => req.method === 'GET' && req.url.endsWith('/accounts/5/automation/pending'));
    request.flush({ status: 'ACTIVE', writeAuthorized: true, halted: false, pendingCount: 0, items: [] });
  });

  it('resolves a pending movement with the given body', () => {
    const body = { action: 'REGISTER' as const, description: 'Cafe', category: 'Comida', remember: true };
    service.resolve(5, 'm 1', body).subscribe((result) => expect(result.outcome).toBe('REGISTERED'));

    const request = httpTesting.expectOne((req) => req.method === 'POST' && req.url.endsWith('/accounts/5/automation/pending/m%201/resolve'));
    expect(request.request.body).toEqual(body);
    request.flush({ outcome: 'REGISTERED', reason: null });
  });
});
