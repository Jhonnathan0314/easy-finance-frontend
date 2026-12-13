import { TestBed } from '@angular/core/testing';
import { AuditApiService } from './audit-api.service';
import { ApiClient } from '../http/api-client';

describe('AuditApiService', () => {
  it('requests the paginated administrative audit endpoint with filters', () => {
    const api = { get: jasmine.createSpy('get').and.returnValue({ subscribe: () => undefined }) };
    TestBed.configureTestingModule({ providers: [AuditApiService, { provide: ApiClient, useValue: api }] });
    TestBed.inject(AuditApiService).list(1, { eventType: 'DEBT_PAYMENT_REGISTERED', page: 2, size: 20 });
    expect(api.get).toHaveBeenCalledWith('/accounts/1/audit-events', jasmine.objectContaining({ eventType: 'DEBT_PAYMENT_REGISTERED', page: 2, size: 20 }));
  });
});
