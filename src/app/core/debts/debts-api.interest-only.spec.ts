import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { DebtResponseDto } from '../../shared/models';
import { ApiClient } from '../http/api-client';
import { DebtsApiService } from './debts-api.service';

describe('DebtsApiService EF-05', () => {
  let service: DebtsApiService;
  let httpTesting: HttpTestingController;
  const base = 'http://localhost:8080/api/v1/accounts/4/debts';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [DebtsApiService, ApiClient, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DebtsApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('creates an interest-only debt without installment fields', () => {
    service
      .createManualDebt(4, {
        name: 'Prestamo',
        totalAmount: 30000000,
        startDate: '2026-02-28',
        repaymentMode: 'INTEREST_ONLY',
        periodicInterestRate: 0.01,
        interestPeriod: 'MONTHLY',
        initialPrincipalDatePrecision: 'UNKNOWN'
      })
      .subscribe();

    const request = httpTesting.expectOne(base);
    expect(request.request.method).toBe('POST');
    expect(request.request.body.repaymentMode).toBe('INTEREST_ONLY');
    expect(request.request.body.periodicInterestRate).toBe(0.01);
    expect('installmentCount' in request.request.body).toBeFalse();
    expect('installmentAmount' in request.request.body).toBeFalse();
    request.flush({});
  });

  it('builds capital movement endpoints', () => {
    service.listCapitalMovements(4, 9).subscribe();
    const list = httpTesting.expectOne(`${base}/9/capital-movements`);
    expect(list.request.method).toBe('GET');
    list.flush([]);

    service.createCapitalMovement(4, 9, { movementType: 'ADDITIONAL_DISBURSEMENT', amount: 20000000, cashEffect: 'NONE', idempotencyKey: 'key-0001-synthetic' }).subscribe();
    const create = httpTesting.expectOne(`${base}/9/capital-movements`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body.cashEffect).toBe('NONE');
    create.flush({});

    service.cancelCapitalMovement(4, 9, 33).subscribe();
    const cancel = httpTesting.expectOne(`${base}/9/capital-movements/33/cancel`);
    expect(cancel.request.method).toBe('POST');
    cancel.flush(null);
  });

  it('requests the interest projection with and without extra capital', () => {
    service.getInterestProjection(4, 9, 10000000).subscribe();
    const withExtra = httpTesting.expectOne(`${base}/9/interest-projection?extraCapital=10000000`);
    expect(withExtra.request.method).toBe('GET');
    withExtra.flush({});

    service.getInterestProjection(4, 9).subscribe();
    httpTesting.expectOne(`${base}/9/interest-projection`).flush({});
  });

  it('accepts a legacy debt payload without EF-05 fields', () => {
    let received: DebtResponseDto | undefined;
    service.getDebt(4, 1).subscribe((debt) => (received = debt));
    httpTesting.expectOne(`${base}/1`).flush({ id: 1, name: 'Laptop', state: 'ACTIVE' });

    expect(received?.repaymentMode).toBeUndefined();
    expect(received?.interest).toBeUndefined();
    expect(received?.capital).toBeUndefined();
  });
});
