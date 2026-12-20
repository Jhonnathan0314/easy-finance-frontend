import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { IncomeResponseDto } from '../../shared/models';
import { AnalyticsStore } from '../analytics/analytics.store';
import { FinancialFlowsStore } from '../financial-flows/financial-flows.store';
import { NetWorthStore } from '../net-worth/net-worth.store';
import { GlobalErrorStore } from '../state/global-error.store';
import { IncomeApiService } from './income-api.service';
import { IncomeStore } from './income.store';

describe('IncomeStore', () => {
  const income: IncomeResponseDto = {
    id: 1,
    accountId: 10,
    categoryId: 2,
    participantId: 7,
    description: 'Salary',
    amount: 3000000,
    currency: 'COP',
    incomeDate: '2026-05-12',
    status: 'ACTIVE',
    createdAt: '',
    updatedAt: ''
  };

  let service: jasmine.SpyObj<IncomeApiService>;
  let store: IncomeStore;

  beforeEach(() => {
    localStorage.clear();
    service = jasmine.createSpyObj<IncomeApiService>('IncomeApiService', [
      'listIncomes',
      'createIncome',
      'getIncome',
      'updateIncome',
      'duplicateIncome',
      'cancelIncome',
      'updateIncomePeriod',
      'assignPeriods'
    ]);
    service.updateIncomePeriod.and.returnValue(of(income));
    service.assignPeriods.and.returnValue(of({ updated: 1, totalAmount: 3000000, byPeriod: [{ year: 2026, month: 5, count: 1, totalAmount: 3000000 }] }));
    service.listIncomes.and.returnValue(of({ content: [income], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    service.createIncome.and.returnValue(of(income));
    service.getIncome.and.returnValue(of(income));
    service.updateIncome.and.returnValue(of({ ...income, amount: 3500000 }));
    service.duplicateIncome.and.returnValue(of({ ...income, id: 2, incomeDate: '2026-06-12' }));
    service.cancelIncome.and.returnValue(of(undefined));

    TestBed.configureTestingModule({
      providers: [IncomeStore, { provide: IncomeApiService, useValue: service }]
    });

    store = TestBed.inject(IncomeStore);
  });

  afterEach(() => localStorage.clear());

  describe('invalidación de datos dependientes', () => {
    let analyticsClear: jasmine.Spy;
    let flowsClear: jasmine.Spy;
    let netWorthClear: jasmine.Spy;

    beforeEach(() => {
      analyticsClear = spyOn(TestBed.inject(AnalyticsStore), 'clear');
      flowsClear = spyOn(TestBed.inject(FinancialFlowsStore), 'clear');
      netWorthClear = spyOn(TestBed.inject(NetWorthStore), 'clear');
    });

    function expectInvalidated(): void {
      expect(analyticsClear).toHaveBeenCalled();
      expect(flowsClear).toHaveBeenCalled();
      expect(netWorthClear).toHaveBeenCalled();
    }

    it('invalida analytics, flujos y patrimonio al asignar período (MANUAL y AUTO)', (done) => {
      store.assignPeriod(10, 1, { year: 2027, month: 1 } as never).subscribe(() => {
        expectInvalidated();
        analyticsClear.calls.reset();
        store.assignPeriod(10, 1, { auto: true } as never).subscribe(() => {
          expect(analyticsClear).toHaveBeenCalledTimes(1);
          done();
        });
      });
    });

    it('invalida al asignar períodos de forma masiva', (done) => {
      store.assignPeriods(10, [1], { year: 2027, month: 1 } as never).subscribe(() => {
        expectInvalidated();
        done();
      });
    });

    it('invalida al editar, crear, duplicar y cancelar', (done) => {
      store.updateIncome(10, 1, {} as never).subscribe(() => {
        expectInvalidated();
        analyticsClear.calls.reset();
        store.createIncome(10, {} as never).subscribe(() => {
          expect(analyticsClear).toHaveBeenCalledTimes(1);
          store.duplicateIncome(10, 1, {} as never).subscribe(() => {
            expect(analyticsClear).toHaveBeenCalledTimes(2);
            store.cancelIncome(10, 1).subscribe(() => {
              expect(analyticsClear).toHaveBeenCalledTimes(3);
              done();
            });
          });
        });
      });
    });

    it('no invalida si la operación falla', (done) => {
      service.updateIncomePeriod.and.returnValue(throwError(() => ({ status: 409 })));
      store.assignPeriod(10, 1, { year: 2027, month: 1 } as never).subscribe({
        error: () => {
          expect(analyticsClear).not.toHaveBeenCalled();
          done();
        }
      });
    });
  });

  it('loads incomes and clears stale data when account changes', (done) => {
    store.getIncome(10, 1).subscribe(() => {
      expect(store.selectedIncome()).toEqual(income);
      service.listIncomes.and.returnValue(of({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));

      store.loadIncomes(11).subscribe(() => {
        expect(store.incomes()).toEqual([]);
        expect(store.selectedIncome()).toBeNull();
        done();
      });
    });
  });

  it('creates income and refreshes list', (done) => {
    store.createIncome(10, { categoryId: 2, description: 'Salary', amount: 3000000, incomeDate: '2026-05-12' }).subscribe(() => {
      expect(service.createIncome).toHaveBeenCalled();
      expect(service.listIncomes).toHaveBeenCalled();
      done();
    });
  });

  it('stores pagination metadata and preserves filters when changing page', (done) => {
    service.listIncomes.and.returnValue(of({ content: [income], page: 2, size: 20, totalElements: 45, totalPages: 3 }));

    store.loadIncomes(10, { from: '2026-05-01', search: 'salary', page: 2 }).subscribe(() => {
      expect(store.pagination()).toEqual({ page: 2, size: 20, totalElements: 45, totalPages: 3 });
      expect(service.listIncomes).toHaveBeenCalledWith(10, jasmine.objectContaining({ from: '2026-05-01', search: 'salary', page: 2 }));

      service.listIncomes.calls.reset();
      service.listIncomes.and.returnValue(of({ content: [income], page: 1, size: 20, totalElements: 45, totalPages: 3 }));

      store.loadIncomes(10, { page: 1 }).subscribe(() => {
        expect(service.listIncomes).toHaveBeenCalledWith(10, jasmine.objectContaining({ from: '2026-05-01', search: 'salary', page: 1 }));
        done();
      });
    });
  });

  it('preserves search when changing sort', (done) => {
    store.loadIncomes(10, { search: 'salary', page: 2 }).subscribe(() => {
      service.listIncomes.calls.reset();

      store.loadIncomes(10, { sort: 'incomeDate,asc', page: 0 }, { persist: true }).subscribe(() => {
        expect(service.listIncomes).toHaveBeenCalledWith(
          10,
          jasmine.objectContaining({ search: 'salary', sort: 'incomeDate,asc', page: 0 })
        );
        done();
      });
    });
  });

  it('updates income and refreshes list', (done) => {
    store.updateIncome(10, 1, { categoryId: 2, description: 'Salary', amount: 3500000, incomeDate: '2026-05-12' }).subscribe(() => {
      expect(service.updateIncome).toHaveBeenCalledWith(10, 1, {
        categoryId: 2,
        description: 'Salary',
        amount: 3500000,
        incomeDate: '2026-05-12'
      });
      expect(service.listIncomes).toHaveBeenCalled();
      done();
    });
  });

  it('duplicates income, refreshes list and selects the new income', (done) => {
    store.duplicateIncome(10, 1, { incomeDate: '2026-06-12', amount: 3200000, description: 'Salary June' }).subscribe((created) => {
      expect(service.duplicateIncome).toHaveBeenCalledWith(10, 1, {
        incomeDate: '2026-06-12',
        amount: 3200000,
        description: 'Salary June'
      });
      expect(service.listIncomes).toHaveBeenCalled();
      expect(created.id).toBe(2);
      expect(store.selectedIncome()).toEqual(created);
      done();
    });
  });

  it('cancels income and refreshes list', (done) => {
    store.cancelIncome(10, 1).subscribe(() => {
      expect(service.cancelIncome).toHaveBeenCalledWith(10, 1);
      expect(service.listIncomes).toHaveBeenCalled();
      done();
    });
  });

  it('loads persisted filters per account', () => {
    localStorage.setItem(
      'easyFinance.filters.income.10',
      JSON.stringify({ from: '2026-05-01', search: 'salary', categoryIds: [2], participantId: 7, status: 'CANCELLED', sort: 'incomeDate,asc' })
    );
    localStorage.setItem('easyFinance.filters.income.11', JSON.stringify({ from: '2026-06-01', status: 'ACTIVE' }));

    expect(store.loadPersistedFilters(10)).toEqual(jasmine.objectContaining({
      from: '2026-05-01',
      search: 'salary',
      categoryIds: [2],
      participantId: null,
      status: 'ACTIVE',
      sort: 'incomeDate,asc'
    }));
    expect(store.loadPersistedFilters(11)).toEqual(jasmine.objectContaining({ from: '2026-06-01', status: 'ACTIVE' }));
  });

  it('persists filters when requested and clears them', (done) => {
    store.loadIncomes(10, { from: '2026-05-01', search: '  salary  ', status: 'CANCELLED' }, { persist: true }).subscribe(() => {
      expect(service.listIncomes).toHaveBeenCalledWith(10, jasmine.objectContaining({ search: 'salary' }));
      expect(JSON.parse(localStorage.getItem('easyFinance.filters.income.10') ?? '{}')).toEqual(jasmine.objectContaining({
        from: '2026-05-01',
        search: 'salary'
      }));
      expect(JSON.parse(localStorage.getItem('easyFinance.filters.income.10') ?? '{}').participantId).toBeUndefined();
      expect(JSON.parse(localStorage.getItem('easyFinance.filters.income.10') ?? '{}').status).toBeUndefined();

      store.clearPersistedFilters(10);

      expect(localStorage.getItem('easyFinance.filters.income.10')).toBeNull();
      expect(store.filters()).toEqual(jasmine.objectContaining({ status: 'ACTIVE', from: null, search: null }));
      done();
    });
  });

  it('clears blank search values instead of sending them to the API', (done) => {
    store.loadIncomes(10, { search: '   ' }).subscribe(() => {
      expect(service.listIncomes).toHaveBeenCalledWith(10, jasmine.objectContaining({ search: null }));
      expect(store.filters().search).toBeNull();
      done();
    });
  });
  it('keeps period fields out of calendar filters and persists cycle filters (EF-07)', (done) => {
    store.loadIncomes(10, { year: 2026, month: 5 }, { persist: true }).subscribe(() => {
      expect('periodType' in store.filters()).toBeFalse();
      expect('periodType' in JSON.parse(localStorage.getItem('easyFinance.filters.income.10') ?? '{}')).toBeFalse();

      store
        .loadIncomes(10, { year: 2026, month: 12, periodType: 'FINANCIAL_CYCLE' }, { persist: true })
        .subscribe(() => {
          expect(service.listIncomes.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ periodType: 'FINANCIAL_CYCLE' }));
          expect(JSON.parse(localStorage.getItem('easyFinance.filters.income.10') ?? '{}')).toEqual(jasmine.objectContaining({ periodType: 'FINANCIAL_CYCLE' }));

          store.loadIncomes(10, { periodType: undefined, cycleStartDay: undefined }).subscribe(() => {
            expect('periodType' in store.filters()).toBeFalse();
            done();
          });
        });
    });
  });

  it('reads a persisted RETROSPECTIVE_CYCLE filter as the account cycle and drops its own start day (CICLOS-01 F3)', (done) => {
    localStorage.setItem('easyFinance.filters.income.10', JSON.stringify({ year: 2026, month: 12, periodType: 'RETROSPECTIVE_CYCLE', cycleStartDay: 20 }));

    const restored = store.loadPersistedFilters(10);

    expect(restored.periodType).toBe('FINANCIAL_CYCLE');
    expect('cycleStartDay' in restored).toBeFalse();
    expect(restored.year).toBe(2026);
    expect(restored.month).toBe(12);
    // y lo que se envía al backend y se vuelve a guardar ya no lleva el modo retirado ni su día
    store.loadIncomes(10, restored, { persist: true }).subscribe(() => {
      const sent = service.listIncomes.calls.mostRecent().args[1] as Record<string, unknown>;
      expect(sent['periodType']).toBe('FINANCIAL_CYCLE');
      expect('cycleStartDay' in sent).toBeFalse();
      const saved = JSON.parse(localStorage.getItem('easyFinance.filters.income.10') ?? '{}');
      expect(saved.periodType).toBe('FINANCIAL_CYCLE');
      expect('cycleStartDay' in saved).toBeFalse();
      done();
    });
  });

  it('rejects invalid period values from storage', () => {
    localStorage.setItem('easyFinance.filters.income.10', JSON.stringify({ year: 2026, month: 5, periodType: 'NOPE', cycleStartDay: 99 }));

    const restored = store.loadPersistedFilters(10);

    expect('periodType' in restored).toBeFalse();
    expect('cycleStartDay' in restored).toBeFalse();
  });

  it('defaults basis to ASSIGNED and keeps RECEIVED when requested (CICLOS-01 F1)', (done) => {
    store.loadIncomes(10).subscribe(() => {
      expect(store.filters().basis).toBe('ASSIGNED');
      store.loadIncomes(10, { basis: 'RECEIVED' }).subscribe(() => {
        expect(store.filters().basis).toBe('RECEIVED');
        expect(service.listIncomes.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ basis: 'RECEIVED' }));
        done();
      });
    });
  });

  it('assigns the period of one income and refreshes the list', (done) => {
    store.assignPeriod(10, 1, { mode: 'AUTO' }).subscribe(() => {
      expect(service.updateIncomePeriod).toHaveBeenCalledWith(10, 1, { mode: 'AUTO' });
      expect(service.listIncomes).toHaveBeenCalled();
      done();
    });
  });

  it('assigns periods in bulk, returns the summary and refreshes the list', (done) => {
    store.assignPeriods(10, [1], { mode: 'EXPLICIT', year: 2026, month: 5 }).subscribe((result) => {
      expect(service.assignPeriods).toHaveBeenCalledWith(10, [1], { mode: 'EXPLICIT', year: 2026, month: 5 });
      expect(result.updated).toBe(1);
      expect(service.listIncomes).toHaveBeenCalled();
      done();
    });
  });

  it('exposes the API error when a bulk assignment fails', (done) => {
    service.assignPeriods.and.returnValue(throwError(() => ({ error: { code: 'INCOME_UPDATE_NOT_ALLOWED', message: 'no', status: 403 } })));
    store.assignPeriods(10, [1], { mode: 'AUTO' }).subscribe({
      error: () => {
        expect(store.error()?.code).toBe('INCOME_UPDATE_NOT_ALLOWED');
        done();
      }
    });
  });

  it('period operations keep their error in the panel only (no duplicate global banner); other operations keep the global one', (done) => {
    const global = TestBed.inject(GlobalErrorStore);
    const apiError = { error: { code: 'INCOME_PERIOD_INVALID', message: 'bad', status: 422 } };
    global.set({ code: 'INCOME_PERIOD_INVALID', message: 'bad', status: 422 } as never);
    service.updateIncomePeriod.and.returnValue(throwError(() => apiError));
    store.assignPeriod(10, 1, { mode: 'AUTO' }).subscribe({
      error: () => {
        expect(store.error()?.code).toBe('INCOME_PERIOD_INVALID');
        expect(global.error()).toBeNull();

        global.set({ code: 'X', message: 'x', status: 500 } as never);
        service.updateIncome.and.returnValue(throwError(() => apiError));
        store.updateIncome(10, 1, { categoryId: 2, description: 'a', amount: 1, incomeDate: '2026-05-12' }).subscribe({
          error: () => {
            expect(global.error()).not.toBeNull();
            done();
          }
        });
      }
    });
  });
});
