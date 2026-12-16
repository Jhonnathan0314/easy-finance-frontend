import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { SimpleCardsApiService } from './simple-cards-api.service';

describe('SimpleCardsApiService', () => {
  let service: SimpleCardsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [SimpleCardsApiService, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(SimpleCardsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads all active credit-card payment methods from the simplified endpoint', () => {
    service.overview(7).subscribe();
    expect(http.expectOne('http://localhost:8080/api/v1/accounts/7/cards/simple').request.method).toBe('GET');
  });

  it('configures only cupo and the two calendar days', () => {
    service.configure(7, 4, { creditLimit: 20_000_000, cutDay: 15, paymentDay: 2 }).subscribe();
    const request = http.expectOne('http://localhost:8080/api/v1/accounts/7/cards/4/configuration').request;
    expect(request.method).toBe('PUT');
    expect(request.body).toEqual({ creditLimit: 20_000_000, cutDay: 15, paymentDay: 2 });
  });
});
