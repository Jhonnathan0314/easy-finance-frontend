import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { ProjectsApiService } from '../../core/projects/projects-api.service';
import { ProjectsStore } from '../../core/projects/projects.store';
import { ExpensesStore } from '../../core/expenses/expenses.store';
import { FundsApiService } from '../../core/funds/funds-api.service';
import { AssetsApiService } from '../../core/assets/assets-api.service';
import { DebtsApiService } from '../../core/debts/debts-api.service';
import { ExpenseResponseDto } from '../../shared/models';
import { ProjectsDetailComponent } from './projects-detail.component';

describe('ProjectsDetailComponent EF-13 review controls', () => {
  let fixture: ComponentFixture<ProjectsDetailComponent>;
  let component: ProjectsDetailComponent;
  let api: jasmine.SpyObj<ProjectsApiService>;
  let expenses: jasmine.SpyObj<ExpensesStore>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ProjectsApiService>('ProjectsApiService', [
      'get', 'stages', 'budgetLines', 'revisions', 'allocations', 'commitments', 'financing', 'assets', 'deviations',
      'reviseBudgetLine', 'addStage', 'addBudgetLine', 'allocateExpense', 'cancelAllocation', 'replaceAllocation',
      'addCommitment', 'realizeCommitment', 'reverseCommitmentRealization', 'addFinancing', 'adjustFinancing', 'linkAsset', 'close', 'reopen'
    ]);
    Object.keys(api).forEach((key) => {
      const candidate = (api as unknown as Record<string, unknown>)[key];
      if (typeof candidate === 'function') (candidate as jasmine.Spy).and.returnValue(of([]));
    });
    api.revisions.and.returnValue(of([{ id: 1, revision_type: 'INCREASE', previous_amount: 100, new_amount: 120, reason: 'alcance' }]));
    api.reviseBudgetLine.and.returnValue(of(undefined));

    expenses = jasmine.createSpyObj<ExpensesStore>('ExpensesStore', [], {
      expenses: signal<ExpenseResponseDto[]>([{ id: 10, accountId: 1, categoryId: 1, paymentMethodId: 1, participantId: 1, description: 'Compra', amount: 120, currency: 'COP', expenseDate: '2026-12-01', paymentState: 'PAID', status: 'ACTIVE', expenseType: 'SIMPLE', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' }]),
      filters: signal({ from: null, to: null, search: null, categoryIds: null, paymentMethodIds: null, participantId: null, paymentState: null, financialStates: null, expenseType: null, recordState: 'ACTIVE', debtPaymentOrigin: null, page: 0, size: 20, sort: 'expenseDate,desc' }),
      pagination: signal({ page: 0, size: 20, totalElements: 21, totalPages: 2 }),
      loadExpenses: jasmine.createSpy('loadExpenses').and.returnValue(of([]))
    });
    const projectStore = jasmine.createSpyObj<ProjectsStore>('ProjectsStore', [], {
      selected: signal({ project: { id: 3, name: 'Obra', state: 'ACTIVE', scope: 'FAMILY', version: 1 }, summary: { current: 120, executed: 0, paid: 0, pendingPayment: 0, committed: 0, balanceToCommit: 120, overspent: 0, variancePercent: 0, original: 120, capitalPaid: 0, capitalPending: 0 } }),
      open: jasmine.createSpy('open').and.returnValue(of({}))
    });
    await TestBed.configureTestingModule({
      imports: [ProjectsDetailComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { parent: { snapshot: { paramMap: new Map([['accountId', '1']]) } }, snapshot: { paramMap: new Map([['projectId', '3']]) } } },
        { provide: ProjectsApiService, useValue: api }, { provide: ProjectsStore, useValue: projectStore }, { provide: ExpensesStore, useValue: expenses },
        { provide: FundsApiService, useValue: jasmine.createSpyObj('FundsApiService', { list: of([]) }) },
        { provide: AssetsApiService, useValue: jasmine.createSpyObj('AssetsApiService', { list: of([]) }) },
        { provide: DebtsApiService, useValue: jasmine.createSpyObj('DebtsApiService', { listDebts: of({ content: [] }) }) }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(ProjectsDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('reuses the expense store search and pagination instead of loading a fixed batch', () => {
    const form = document.createElement('form');
    const input = document.createElement('input'); input.name = 'search'; input.value = '  compra  '; form.appendChild(input);
    component.searchExpenses({ preventDefault: () => undefined, target: form } as unknown as Event);
    expect(expenses.loadExpenses).toHaveBeenCalledWith(1, jasmine.objectContaining({ search: '  compra  ', page: 0, recordState: 'ACTIVE' }));
    component.changeExpensePage(1);
    expect(expenses.loadExpenses).toHaveBeenCalledWith(1, jasmine.objectContaining({ page: 1, recordState: 'ACTIVE' }));
  });

  it('loads and renders budget revision history and submits a reviewed amount', () => {
    component['rows'].set({ stages: [], budgetLines: [{ id: 7, name: 'Material', planned_amount: 100, status: 'ACTIVE' }], allocations: [], commitments: [], financing: [], assets: [], deviations: [] });
    component.loadRevisions(7);
    expect(component['rows']().budgetLines[0]['revisions']).toEqual([{ id: 1, revision_type: 'INCREASE', previous_amount: 100, new_amount: 120, reason: 'alcance' }]);
    spyOn(window, 'prompt').and.returnValues('120', 'alcance');
    component.reviseBudgetLine(7, 100);
    expect(api.reviseBudgetLine).toHaveBeenCalledWith(1, 3, 7, jasmine.objectContaining({ plannedAmount: 120, reason: 'alcance' }));
  });
});
