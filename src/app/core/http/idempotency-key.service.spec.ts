import { TestBed } from '@angular/core/testing';
import { IdempotencyKeyService } from './idempotency-key.service';

describe('IdempotencyKeyService', () => {
  it('reuses a pending key for retries and renews it after success', () => {
    TestBed.configureTestingModule({ providers: [IdempotencyKeyService] });
    const service = TestBed.inject(IdempotencyKeyService);
    const payload = { amount: 100, date: '2026-12-13' };
    const first = service.key('expense:create:1', payload);
    expect(service.key('expense:create:1', payload)).toBe(first);
    service.complete('expense:create:1', payload);
    expect(service.key('expense:create:1', payload)).not.toBe(first);
  });
});
