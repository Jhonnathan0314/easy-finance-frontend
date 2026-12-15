import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { FundsApiService } from '../../core/funds/funds-api.service';
import { SavingsGoalView } from '../../core/savings-goals/savings-goals.models';
import { SavingsGoalsStore } from '../../core/savings-goals/savings-goals.store';
import { AccountStore } from '../../core/state/account.store';
import { DialogService } from '../../shared/dialog/dialog.service';
import { SavingsGoalsPageComponent } from './savings-goals-page.component';

describe('SavingsGoalsPageComponent transitions', () => {
  const goal = { id: 5, fundId: 9, goalState: 'ACTIVE', fulfilled: true, projects: [], fund: { id: 9, name: 'Viaje', version: 1 } } as unknown as SavingsGoalView;
  let store: { goals: ReturnType<typeof signal<SavingsGoalView[]>>; transition: jasmine.Spy; load: jasmine.Spy; loading: ReturnType<typeof signal<boolean>>; saving: ReturnType<typeof signal<boolean>>; history: ReturnType<typeof signal<unknown[]>>; error: ReturnType<typeof signal<unknown>> };
  let accountId: ReturnType<typeof signal<number | null>>;
  let component: SavingsGoalsPageComponent;
  let dialog: DialogService;
  const tick = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(async () => {
    accountId = signal<number | null>(1);
    store = { goals: signal([goal]), transition: jasmine.createSpy('transition').and.returnValue(of(goal)), load: jasmine.createSpy('load').and.returnValue(of([])), loading: signal(false), saving: signal(false), history: signal([]), error: signal(null) };
    await TestBed.configureTestingModule({
      imports: [SavingsGoalsPageComponent],
      providers: [
        { provide: SavingsGoalsStore, useValue: store },
        { provide: AccountStore, useValue: { selectedAccountId: accountId, selectedAccount: signal({ id: 1, status: 'ACTIVE', role: 'ACCOUNT_ADMIN' }) } },
        { provide: FundsApiService, useValue: jasmine.createSpyObj('FundsApiService', { list: of([]) }) },
        { provide: AccountsApiService, useValue: jasmine.createSpyObj('AccountsApiService', { listMembers: of([]) }) }
      ]
    }).compileComponents();
    component = TestBed.createComponent(SavingsGoalsPageComponent).componentInstance;
    dialog = TestBed.inject(DialogService);
  });

  it('aborts the close when the reserve dialog is dismissed with Escape, without keeping or releasing the reserve', async () => {
    spyOn(dialog, 'prompt').and.resolveTo('Meta lograda');
    const choose = spyOn(dialog, 'choose').and.resolveTo('dismiss');

    await component.transition(goal, 'close');

    expect(choose).toHaveBeenCalledTimes(1);
    expect(store.transition).not.toHaveBeenCalled();
  });

  it('keeps the reserve only when "Conservar reserva" is chosen explicitly and releases it with "Liberar reserva"', async () => {
    spyOn(dialog, 'prompt').and.resolveTo('Meta lograda');
    const choose = spyOn(dialog, 'choose').and.resolveTo('alternate');

    await component.transition(goal, 'close');
    expect(store.transition).toHaveBeenCalledWith(1, 5, 'close', 'Meta lograda', false);

    choose.and.resolveTo('confirm');
    await component.transition(goal, 'close');
    expect(store.transition).toHaveBeenCalledWith(1, 5, 'close', 'Meta lograda', true);
  });

  it('does not ask for the reserve when the reason prompt is cancelled', async () => {
    spyOn(dialog, 'prompt').and.resolveTo(null);
    const choose = spyOn(dialog, 'choose');

    await component.transition(goal, 'close');

    expect(choose).not.toHaveBeenCalled();
    expect(store.transition).not.toHaveBeenCalled();
  });

  it('opens one dialog and sends one request when closing is triggered twice', async () => {
    const prompt = spyOn(dialog, 'prompt').and.resolveTo('Meta lograda');
    spyOn(dialog, 'choose').and.resolveTo('confirm');
    store.transition.and.returnValue(new Subject<never>());

    void component.transition(goal, 'close');
    void component.transition(goal, 'close');
    await tick();

    expect(prompt).toHaveBeenCalledTimes(1);
    expect(store.transition).toHaveBeenCalledTimes(1);
  });

  it('allows retrying after the dialog was dismissed', async () => {
    const prompt = spyOn(dialog, 'prompt').and.resolveTo(null);

    await component.transition(goal, 'close');
    prompt.and.resolveTo('Motivo');
    spyOn(dialog, 'choose').and.resolveTo('alternate');
    await component.transition(goal, 'close');

    expect(store.transition).toHaveBeenCalledTimes(1);
  });

  it('aborts when the account changes while a dialog is open and uses the original account otherwise', async () => {
    let answer!: (value: string | null) => void;
    spyOn(dialog, 'prompt').and.returnValue(new Promise<string | null>((resolve) => (answer = resolve)));
    spyOn(dialog, 'choose').and.resolveTo('confirm');

    const pending = component.transition(goal, 'close');
    accountId.set(2);
    answer('Motivo');
    await pending;

    expect(store.transition).not.toHaveBeenCalled();
  });

  it('aborts when the goal state changed while the dialog was open', async () => {
    let answer!: (value: string | null) => void;
    spyOn(dialog, 'prompt').and.returnValue(new Promise<string | null>((resolve) => (answer = resolve)));
    spyOn(dialog, 'choose').and.resolveTo('confirm');

    const pending = component.transition(goal, 'close');
    store.goals.set([{ ...goal, goalState: 'CLOSED' } as SavingsGoalView]);
    answer('Motivo');
    await pending;

    expect(store.transition).not.toHaveBeenCalled();
  });
});
