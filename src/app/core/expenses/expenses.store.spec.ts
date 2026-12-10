import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ExpenseResponseDto } from '../../shared/models';
import { ExpensesApiService } from './expenses-api.service';
import { ExpensesStore } from './expenses.store';

describe('ExpensesStore', () => {
  const expense: ExpenseResponseDto = {
    id: 1,
    accountId: 10,
    categoryId: 2,
    paymentMethodId: 3,
    participantId: 7,
    description: 'Lunch',
    amount: 12000,
    currency: 'COP',
    expenseDate: '2026-05-12',
    paymentState: 'PAID',
    status: 'ACTIVE',
    expenseType: 'SIMPLE',
    createdAt: '',
    updatedAt: ''
  };

  let service: jasmine.SpyObj<ExpensesApiService>;
  let store: ExpensesStore;

  beforeEach(() => {
    localStorage.clear();
    service = jasmine.createSpyObj<ExpensesApiService>('ExpensesApiService', [
      'listExpenses',
      'createExpense',
      'duplicateExpense',
      'cancelExpense',
      'getExpense'
    ]);
    service.listExpenses.and.returnValue(of({ content: [expense], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    service.createExpense.and.returnValue(of(expense));
    service.duplicateExpense.and.returnValue(of({ ...expense, id: 2, expenseDate: '2026-06-12' }));
    service.cancelExpense.and.returnValue(of(undefined));
    service.getExpense.and.returnValue(of(expense));

    TestBed.configureTestingModule({
      providers: [ExpensesStore, { provide: ExpensesApiService, useValue: service }]
    });

    store = TestBed.inject(ExpensesStore);
  });

  afterEach(() => localStorage.clear());

  it('loads expenses and resets when account changes', (done) => {
    store.loadExpenses(10).subscribe(() => {
      expect(store.expenses()).toEqual([expense]);
      service.listExpenses.and.returnValue(of({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));

      store.loadExpenses(11).subscribe(() => {
        expect(store.expenses()).toEqual([]);
        done();
      });
    });
  });

  it('loads persisted filters per account without mixing accounts', () => {
    localStorage.setItem(
      'easyFinance.filters.expenses.10',
      JSON.stringify({
        from: '2026-05-01',
        search: 'lunch',
        status: 'CANCELLED',
        categoryIds: [2],
        paymentState: 'PAID',
        expenseType: 'INSTALLMENT'
      })
    );
    localStorage.setItem('easyFinance.filters.expenses.11', JSON.stringify({ from: '2026-06-01', status: 'ACTIVE' }));

    expect(store.loadPersistedFilters(10)).toEqual(jasmine.objectContaining({
      from: '2026-05-01',
      search: 'lunch',
      recordState: 'ACTIVE', // a legacy persisted `status` is ignored
      categoryIds: [2],
      paymentState: 'PAID',
      expenseType: 'INSTALLMENT'
    }));
    expect(store.loadPersistedFilters(11)).toEqual(jasmine.objectContaining({
      from: '2026-06-01',
      recordState: 'ACTIVE'
    }));
  });

  it('persists filters only when requested and clears persisted filters', (done) => {
    store
      .loadExpenses(10, {
        from: '2026-05-01',
        search: '  lunch  ',
        recordState: 'ACTIVE',
        paymentMethodIds: [3],
        expenseType: 'SIMPLE'
      }, { persist: true })
      .subscribe(() => {
        expect(service.listExpenses).toHaveBeenCalledWith(10, jasmine.objectContaining({ search: 'lunch' }));
        expect(JSON.parse(localStorage.getItem('easyFinance.filters.expenses.10') ?? '{}')).toEqual(jasmine.objectContaining({
          from: '2026-05-01',
          search: 'lunch',
          paymentMethodIds: [3],
          expenseType: 'SIMPLE'
        }));
        store.clearPersistedFilters(10);

        expect(localStorage.getItem('easyFinance.filters.expenses.10')).toBeNull();
        expect(store.filters().recordState).toBe('ACTIVE');
        expect(store.filters().search).toBeNull();
        done();
      });
  });

  it('filters and persists debtPaymentOrigin like other filters', (done) => {
    store
      .loadExpenses(10, { debtPaymentOrigin: true }, { persist: true })
      .subscribe(() => {
        expect(service.listExpenses).toHaveBeenCalledWith(10, jasmine.objectContaining({ debtPaymentOrigin: true }));
        expect(store.filters().debtPaymentOrigin).toBeTrue();
        expect(JSON.parse(localStorage.getItem('easyFinance.filters.expenses.10') ?? '{}')).toEqual(
          jasmine.objectContaining({ debtPaymentOrigin: true })
        );

        store
          .loadExpenses(10, { debtPaymentOrigin: false }, { persist: true })
          .subscribe(() => {
            expect(service.listExpenses).toHaveBeenCalledWith(10, jasmine.objectContaining({ debtPaymentOrigin: false }));
            expect(store.filters().debtPaymentOrigin).toBeFalse();

            const restored = store.loadPersistedFilters(10);
            expect(restored.debtPaymentOrigin).toBeFalse();
            done();
          });
      });
  });

  it('defaults debtPaymentOrigin to null (no filter) when omitted', (done) => {
    store.loadExpenses(10).subscribe(() => {
      expect(service.listExpenses).toHaveBeenCalledWith(10, jasmine.objectContaining({ debtPaymentOrigin: null }));
      expect(store.filters().debtPaymentOrigin).toBeNull();
      done();
    });
  });

  it('clears blank search values instead of sending them to the API', (done) => {
    store.loadExpenses(10, { search: '   ' }).subscribe(() => {
      expect(service.listExpenses).toHaveBeenCalledWith(10, jasmine.objectContaining({ search: null }));
      expect(store.filters().search).toBeNull();
      done();
    });
  });

  it('keeps search when changing page or sort', (done) => {
    store.loadExpenses(10, { search: 'lunch', page: 0 }).subscribe(() => {
      service.listExpenses.calls.reset();

      store.loadExpenses(10, { page: 2 }).subscribe(() => {
        expect(service.listExpenses).toHaveBeenCalledWith(10, jasmine.objectContaining({ search: 'lunch', page: 2 }));
        service.listExpenses.calls.reset();

        store.loadExpenses(10, { sort: 'expenseDate,asc', page: 0 }, { persist: true }).subscribe(() => {
          expect(service.listExpenses).toHaveBeenCalledWith(
            10,
            jasmine.objectContaining({ search: 'lunch', sort: 'expenseDate,asc', page: 0 })
          );
          done();
        });
      });
    });
  });

  it('creates a simple expense and refreshes the list', (done) => {
    store.createSimpleExpense(10, {
      categoryId: 2,
      paymentMethodId: 3,
      description: 'Lunch',
      amount: 12000,
      expenseDate: '2026-05-12',
      paymentState: 'PAID'
    }).subscribe(() => {
      expect(service.createExpense).toHaveBeenCalled();
      expect(service.listExpenses).toHaveBeenCalled();
      done();
    });
  });

  it('duplicates a simple expense, refreshes list and selects the new expense', (done) => {
    store
      .duplicateExpense(10, 1, {
        expenseDate: '2026-06-12',
        amount: 15000,
        description: 'Lunch June',
        paymentState: 'PAID'
      })
      .subscribe((created) => {
        expect(service.duplicateExpense).toHaveBeenCalledWith(10, 1, {
          expenseDate: '2026-06-12',
          amount: 15000,
          description: 'Lunch June',
          paymentState: 'PAID'
        });
        expect(service.listExpenses).toHaveBeenCalled();
        expect(created.id).toBe(2);
        expect(store.selectedExpense()).toEqual(created);
        done();
      });
  });

  it('cancels an expense and refreshes the list', (done) => {
    store.cancelExpense(10, 1).subscribe(() => {
      expect(service.cancelExpense).toHaveBeenCalledWith(10, 1);
      expect(service.listExpenses).toHaveBeenCalled();
      done();
    });
  });

  it('forwards and persists the EF-04 financialStates filter and ignores invalid values', (done) => {
    store.loadExpenses(10, { financialStates: ['SETTLED', 'NO_ACTIVE_OBLIGATION'] }, { persist: true }).subscribe(() => {
      expect(service.listExpenses).toHaveBeenCalledWith(10, jasmine.objectContaining({ financialStates: ['SETTLED', 'NO_ACTIVE_OBLIGATION'], status: 'ACTIVE' }));
      expect(JSON.parse(localStorage.getItem('easyFinance.filters.expenses.10') ?? '{}').financialStates).toEqual(['SETTLED', 'NO_ACTIVE_OBLIGATION']);
      expect(store.loadPersistedFilters(10).financialStates).toEqual(['SETTLED', 'NO_ACTIVE_OBLIGATION']);

      store.loadExpenses(10, { financialStates: ['BOGUS' as never] }).subscribe(() => {
        expect(service.listExpenses.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ financialStates: null }));
        store.clearPersistedFilters(10);
        expect(store.filters().financialStates).toBeNull();
        done();
      });
    });
  });

  it('translates the record state into the API contract and keeps it independent of the financial states', (done) => {
    store.loadExpenses(10, { financialStates: ['NO_ACTIVE_OBLIGATION'] }).subscribe(() => {
      let sent = service.listExpenses.calls.mostRecent().args[1] as Record<string, unknown>;
      expect(sent['status']).toBe('ACTIVE');
      expect(sent['includeCancelled']).toBeNull();
      expect(sent['recordState']).toBeUndefined();

      store.loadExpenses(10, { recordState: 'CANCELLED' }).subscribe(() => {
        sent = service.listExpenses.calls.mostRecent().args[1] as Record<string, unknown>;
        expect(sent['status']).toBe('CANCELLED');
        expect(sent['financialStates']).toEqual(['NO_ACTIVE_OBLIGATION']);

        store.loadExpenses(10, { recordState: 'ALL' }).subscribe(() => {
          sent = service.listExpenses.calls.mostRecent().args[1] as Record<string, unknown>;
          expect(sent['status']).toBeNull();
          expect(sent['includeCancelled']).toBeTrue();
          expect(sent['financialStates']).toEqual(['NO_ACTIVE_OBLIGATION']);
          done();
        });
      });
    });
  });

  it('persists and restores the record state, falls back to ACTIVE when invalid and migrates the legacy single financialState', (done) => {
    store.loadExpenses(10, { recordState: 'ALL', financialStates: ['PENDING'] }, { persist: true }).subscribe(() => {
      expect(JSON.parse(localStorage.getItem('easyFinance.filters.expenses.10') ?? '{}').recordState).toBe('ALL');
      expect(store.loadPersistedFilters(10)).toEqual(jasmine.objectContaining({ recordState: 'ALL', financialStates: ['PENDING'] }));

      localStorage.setItem('easyFinance.filters.expenses.10', JSON.stringify({ recordState: 'BOGUS', financialState: 'SETTLED' }));
      expect(store.loadPersistedFilters(10)).toEqual(jasmine.objectContaining({ recordState: 'ACTIVE', financialStates: ['SETTLED'] }));

      store.clearPersistedFilters(10);
      expect(store.filters()).toEqual(jasmine.objectContaining({ recordState: 'ACTIVE', financialStates: null }));
      done();
    });
  });

  it('keeps the active filters when only the page changes (pagination keeps filters)', (done) => {
    store.loadExpenses(10, { recordState: 'CANCELLED', financialStates: ['SETTLED'], size: 10 }).subscribe(() => {
      store.loadExpenses(10, { page: 1 }).subscribe(() => {
        expect(service.listExpenses.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({ status: 'CANCELLED', financialStates: ['SETTLED'], size: 10, page: 1 }));
        done();
      });
    });
  });
});
