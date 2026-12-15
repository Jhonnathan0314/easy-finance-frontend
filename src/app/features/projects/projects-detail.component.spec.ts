import { DialogService } from '../../shared/dialog/dialog.service';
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

  it('loads and renders budget revision history and submits a reviewed amount', async () => {
    component['rows'].set({ stages: [], budgetLines: [{ id: 7, name: 'Material', planned_amount: 100, status: 'ACTIVE' }], allocations: [], commitments: [], financing: [], assets: [], deviations: [] });
    component.loadRevisions(7);
    expect(component['rows']().budgetLines[0]['revisions']).toEqual([{ id: 1, revision_type: 'INCREASE', previous_amount: 100, new_amount: 120, reason: 'alcance' }]);
    spyOn(TestBed.inject(DialogService), 'prompt').and.returnValues(Promise.resolve('120'), Promise.resolve('alcance'));
    component.reviseBudgetLine(7, 100);
    await new Promise((resolve) => setTimeout(resolve));
    expect(api.reviseBudgetLine).toHaveBeenCalledWith(1, 3, 7, jasmine.objectContaining({ plannedAmount: 120, reason: 'alcance' }));
  });

  describe('dialogs: confirmations, amount validation and cancellations', () => {
    const tick = () => new Promise((resolve) => setTimeout(resolve));

    it('does nothing when a destructive confirmation is dismissed', async () => {
      const confirm = spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(false);

      await component.cancelAllocation(5);
      await component.reverseCommitment(6);
      await component.releaseFinancing(7);
      await component.close();
      await component.reopen();

      expect(confirm).toHaveBeenCalledTimes(5);
      expect(api.cancelAllocation).not.toHaveBeenCalled();
      expect(api.reverseCommitmentRealization).not.toHaveBeenCalled();
      expect(api.adjustFinancing).not.toHaveBeenCalled();
      expect(api.close).not.toHaveBeenCalled();
      expect(api.reopen).not.toHaveBeenCalled();
    });

    it('marks every destructive confirmation as destructive and keeps the original business payloads', async () => {
      const confirm = spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);

      await component.cancelAllocation(5);
      await component.releaseFinancing(7);

      expect(confirm.calls.allArgs().every(([options]) => options.destructive === true)).toBeTrue();
      expect(api.cancelAllocation).toHaveBeenCalledWith(1, 3, 5, { reason: 'Corrección de asociación' });
      expect(api.adjustFinancing).toHaveBeenCalledWith(1, 3, 7, jasmine.objectContaining({ plannedAmount: 0, reason: 'Liberación de reserva' }));
    });

    it('asks for the amount with a validator that rejects negative and non numeric values', async () => {
      const prompt = spyOn(TestBed.inject(DialogService), 'prompt').and.resolveTo(null);

      await component.replaceAllocation(5, 10, 80);

      const options = prompt.calls.mostRecent().args[0];
      expect(options.inputType).toBe('number');
      expect(options.initialValue).toBe('80');
      expect(options.validate!('-1')).toContain('importe válido');
      expect(options.validate!('abc')).toContain('importe válido');
      expect(options.validate!('0')).toBeNull();
      expect(options.validate!('150.5')).toBeNull();
    });

    it('does not call the API when the amount or the reason prompt is cancelled', async () => {
      const prompt = spyOn(TestBed.inject(DialogService), 'prompt').and.resolveTo(null);

      await component.replaceAllocation(5, 10, 80);
      await component.reviseBudgetLine(7, 100);
      expect(api.replaceAllocation).not.toHaveBeenCalled();
      expect(api.reviseBudgetLine).not.toHaveBeenCalled();

      prompt.and.returnValues(Promise.resolve('120'), Promise.resolve(null));
      await component.reviseBudgetLine(7, 100);
      expect(api.reviseBudgetLine).not.toHaveBeenCalled();
    });

    it('replaces the allocation with the numeric amount typed in the dialog', async () => {
      spyOn(TestBed.inject(DialogService), 'prompt').and.resolveTo('95.5');

      await component.replaceAllocation(5, 10, 80);
      await tick();

      expect(api.replaceAllocation).toHaveBeenCalledWith(1, 3, 5, jasmine.objectContaining({ expenseId: 10, amount: 95.5, reason: 'Corrección de asociación' }));
    });
  });
});

describe('ProjectsDetailComponent guarded confirmations', () => {
  let component: ProjectsDetailComponent;
  let api: jasmine.SpyObj<ProjectsApiService>;
  let route: { parent: { snapshot: { paramMap: Map<string, string> } }; snapshot: { paramMap: Map<string, string> } };

  beforeEach(async () => {
    api = jasmine.createSpyObj<ProjectsApiService>('ProjectsApiService', ['stages', 'budgetLines', 'allocations', 'commitments', 'financing', 'assets', 'deviations', 'cancelAllocation', 'close', 'reviseBudgetLine']);
    ['stages', 'budgetLines', 'allocations', 'commitments', 'financing', 'assets', 'deviations'].forEach((key) => (api as unknown as Record<string, jasmine.Spy>)[key].and.returnValue(of([])));
    api.cancelAllocation.and.returnValue(of(undefined));
    (api.close as jasmine.Spy).and.returnValue(of({}));
    api.reviseBudgetLine.and.returnValue(of(undefined));
    route = { parent: { snapshot: { paramMap: new Map([['accountId', '1']]) } }, snapshot: { paramMap: new Map([['projectId', '3']]) } };
    await TestBed.configureTestingModule({
      imports: [ProjectsDetailComponent],
      providers: [
        { provide: ActivatedRoute, useValue: route },
        { provide: ProjectsApiService, useValue: api },
        { provide: ProjectsStore, useValue: jasmine.createSpyObj('ProjectsStore', { open: of({}) }, { selected: signal(null) }) },
        { provide: ExpensesStore, useValue: jasmine.createSpyObj('ExpensesStore', { loadExpenses: of([]) }, { expenses: signal([]), filters: signal({}), pagination: signal({ page: 0, size: 20, totalElements: 0, totalPages: 0 }) }) },
        { provide: FundsApiService, useValue: jasmine.createSpyObj('FundsApiService', { list: of([]) }) },
        { provide: AssetsApiService, useValue: jasmine.createSpyObj('AssetsApiService', { list: of([]) }) },
        { provide: DebtsApiService, useValue: jasmine.createSpyObj('DebtsApiService', { listDebts: of({ content: [] }) }) }
      ]
    }).compileComponents();
    component = TestBed.createComponent(ProjectsDetailComponent).componentInstance;
  });

  const tick = () => new Promise((resolve) => setTimeout(resolve));

  it('opens one dialog and sends one request when the same action is triggered twice', async () => {
    const confirm = spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);

    void component.cancelAllocation(7);
    void component.cancelAllocation(7);
    await tick();

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(api.cancelAllocation).toHaveBeenCalledTimes(1);
  });

  it('allows the action again after the dialog is dismissed', async () => {
    const confirm = spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(false);

    await component.close();
    expect(api.close).not.toHaveBeenCalled();

    confirm.and.resolveTo(true);
    await component.close();
    expect(api.close).toHaveBeenCalledTimes(1);
  });

  it('aborts when the project changes while the dialog is open', async () => {
    let accept!: (value: boolean) => void;
    spyOn(TestBed.inject(DialogService), 'confirm').and.returnValue(new Promise<boolean>((resolve) => (accept = resolve)));

    const pending = component.cancelAllocation(7);
    route.snapshot = { paramMap: new Map([['projectId', '4']]) };
    accept(true);
    await pending;

    expect(api.cancelAllocation).not.toHaveBeenCalled();
  });

  it('sends the original account and project ids even if the route changes after confirming', async () => {
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);

    await component.close();

    expect(api.close.calls.mostRecent().args.slice(0, 2)).toEqual([1, 3]);
  });

  it('aborts a two-step revision when either prompt is cancelled', async () => {
    const prompt = spyOn(TestBed.inject(DialogService), 'prompt').and.returnValues(Promise.resolve('150'), Promise.resolve(null));

    await component.reviseBudgetLine(5, 100);

    expect(prompt).toHaveBeenCalledTimes(2);
    expect(api.reviseBudgetLine).not.toHaveBeenCalled();
  });
});
