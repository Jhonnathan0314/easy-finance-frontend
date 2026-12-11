import { TestBed } from '@angular/core/testing';

import { FeatureFilterStorageService } from './feature-filter-storage.service';

describe('FeatureFilterStorageService', () => {
  let service: FeatureFilterStorageService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [FeatureFilterStorageService] });
    service = TestBed.inject(FeatureFilterStorageService);
    localStorage.clear();
  });

  afterEach(() => localStorage.clear());

  it('stores and loads filters per account and feature', () => {
    service.setFilters('expenses', 1, { status: 'ACTIVE' });
    service.setFilters('expenses', 2, { status: 'CANCELLED' });
    service.setFilters('analytics', 1, { groupBy: 'MONTH' });

    expect(service.getFilters<{ status: string }>('expenses', 1)).toEqual({ status: 'ACTIVE' });
    expect(service.getFilters<{ status: string }>('expenses', 2)).toEqual({ status: 'CANCELLED' });
    expect(service.getFilters<{ groupBy: string }>('analytics', 1)).toEqual({ groupBy: 'MONTH' });
  });

  it('clears filters for a single feature and account', () => {
    service.setFilters('expenses', 1, { status: 'ACTIVE' });
    service.setFilters('expenses', 2, { status: 'CANCELLED' });

    service.clearFilters('expenses', 1);

    expect(service.getFilters('expenses', 1)).toBeNull();
    expect(service.getFilters<{ status: string }>('expenses', 2)).toEqual({ status: 'CANCELLED' });
  });

  it('ignores invalid JSON without throwing', () => {
    localStorage.setItem('easyFinance.filters.expenses.1', '{broken');

    expect(service.getFilters('expenses', 1)).toBeNull();
    expect(localStorage.getItem('easyFinance.filters.expenses.1')).toBeNull();
  });
});

describe('FeatureFilterStorageService period versioning (EF-07)', () => {
  let service: FeatureFilterStorageService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [FeatureFilterStorageService] });
    service = TestBed.inject(FeatureFilterStorageService);
    localStorage.clear();
  });

  afterEach(() => localStorage.clear());

  it('keeps the legacy key in calendar mode so saved filters are not lost', () => {
    localStorage.setItem('easyFinance.filters.budgets.1', JSON.stringify({ selectedYear: 2026, selectedMonth: 5 }));
    service.setPeriodSignature(1, 'calendar');

    expect(service.getFilters<{ selectedMonth: number }>('budgets', 1)).toEqual({ selectedYear: 2026, selectedMonth: 5 } as never);
    service.setFilters('budgets', 1, { selectedYear: 2026, selectedMonth: 6 });
    expect(localStorage.getItem('easyFinance.filters.budgets.1')).toContain('6');
  });

  it('uses versioned keys for period-dependent features when the account uses cycles', () => {
    localStorage.setItem('easyFinance.filters.analytics.1', JSON.stringify({ from: '2026-12-01', to: '2026-12-31' }));
    service.setPeriodSignature(1, '15-202701');

    expect(service.getFilters('analytics', 1)).toBeNull();
    service.setFilters('analytics', 1, { from: '2026-12-15', to: '2027-01-14' });
    expect(localStorage.getItem('easyFinance.filters.v2.15-202701.analytics.1')).toContain('2026-12-15');
    expect(localStorage.getItem('easyFinance.filters.analytics.1')).toContain('2026-12-01');
  });

  it('does not share filters between two different configurations', () => {
    service.setPeriodSignature(1, '15-202701');
    service.setFilters('income', 1, { year: 2027 });
    service.setPeriodSignature(1, '20-202703');

    expect(service.getFilters('income', 1)).toBeNull();
    service.setPeriodSignature(1, '15-202701');
    expect(service.getFilters('income', 1)).toEqual({ year: 2027 });
  });

  it('leaves non period features untouched and scopes the signature per account', () => {
    service.setPeriodSignature(1, '15-202701');
    service.setFilters('debts', 1, { state: 'ACTIVE' });
    service.setFilters('analytics', 2, { groupBy: 'MONTH' });

    expect(localStorage.getItem('easyFinance.filters.debts.1')).not.toBeNull();
    expect(localStorage.getItem('easyFinance.filters.analytics.2')).not.toBeNull();
  });

  it('returns to the legacy keys when the signature is cleared', () => {
    service.setPeriodSignature(1, '15-202701');
    service.setPeriodSignature(1, null);
    service.setFilters('analytics', 1, { a: 1 });

    expect(localStorage.getItem('easyFinance.filters.analytics.1')).not.toBeNull();
  });
});
