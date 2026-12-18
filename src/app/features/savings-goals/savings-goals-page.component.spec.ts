import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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

describe('SavingsGoalsPageComponent presentación (formularios bajo demanda y listado)', () => {
  const baseGoal = (over: Record<string, unknown> = {}, fundOver: Record<string, unknown> = {}) => ({
    id: 5, fundId: 9, goalState: 'ACTIVE', fulfilled: false, priority: 'HIGH', purpose: 'Vacaciones', progress: 0.4, achievement: 'IN_PROGRESS', projects: [],
    fund: { id: 9, name: 'Viaje', version: 1, scope: 'FAMILY', balance: 400000, target: { amount: 1000000 }, suggestedContribution: { status: 'OK', perCycle: 150000, approximate: false }, ...fundOver }, ...over
  }) as unknown as SavingsGoalView;
  let store: Record<string, unknown> & { create: jasmine.Spy; attach: jasmine.Spy; load: jasmine.Spy; goals: ReturnType<typeof signal<SavingsGoalView[]>> };
  let el: HTMLElement;
  let fixture: ReturnType<typeof TestBed.createComponent<SavingsGoalsPageComponent>>;
  const q = (id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const click = (id: string) => { (q(id) as HTMLButtonElement).click(); fixture.detectChanges(); };

  async function setup(goals: SavingsGoalView[]) {
    store = {
      goals: signal(goals), history: signal([]), loading: signal(false), saving: signal(false), error: signal(null),
      load: jasmine.createSpy('load').and.returnValue(of([])), create: jasmine.createSpy('create').and.returnValue(of(goals[0])), attach: jasmine.createSpy('attach').and.returnValue(of(goals[0])),
      transition: jasmine.createSpy('transition').and.returnValue(of(goals[0]))
    } as never;
    await TestBed.configureTestingModule({
      imports: [SavingsGoalsPageComponent],
      providers: [
        provideRouter([]),
        { provide: SavingsGoalsStore, useValue: store },
        { provide: AccountStore, useValue: { selectedAccountId: signal(1), selectedAccount: signal({ id: 1, status: 'ACTIVE', role: 'ACCOUNT_ADMIN' }) } },
        { provide: FundsApiService, useValue: jasmine.createSpyObj('FundsApiService', { list: of([{ id: 3, name: 'Libre', state: 'ACTIVE', balance: 0 }]) }) },
        { provide: AccountsApiService, useValue: jasmine.createSpyObj('AccountsApiService', { listMembers: of([]) }) }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(SavingsGoalsPageComponent);
    fixture.detectChanges();
    el = fixture.nativeElement;
  }

  it('muestra el listado por defecto y deja ocultos ambos formularios', async () => {
    await setup([baseGoal()]);
    expect(q('savings-goals-table')).not.toBeNull();
    expect(q('create-goal-form')).toBeNull();
    expect(q('attach-goal-form')).toBeNull();
  });

  it('solo se ve un formulario a la vez, con la opción activa resaltada, y Cancelar lo oculta', async () => {
    await setup([baseGoal()]);
    click('open-create-goal');
    expect(q('create-goal-form')).not.toBeNull();
    expect(q('open-create-goal')!.classList).toContain('active');
    click('open-attach-goal');
    expect(q('create-goal-form')).toBeNull();
    expect(q('attach-goal-form')).not.toBeNull();
    expect(q('open-attach-goal')!.getAttribute('aria-pressed')).toBe('true');
    click('cancel-attach-goal');
    expect(q('attach-goal-form')).toBeNull();
    expect(q('create-goal-form')).toBeNull();
  });

  it('al crear una meta oculta el formulario y actualiza el listado', async () => {
    await setup([baseGoal()]);
    click('open-create-goal');
    (q('goal-name') as HTMLInputElement).value = 'Nueva';
    (q('create-goal-form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
    expect(store.create).toHaveBeenCalled();
    expect(q('create-goal-form')).toBeNull();
    expect(store.load).toHaveBeenCalledTimes(2);
  });

  it('al vincular un fondo oculta el formulario y actualiza el listado', async () => {
    await setup([baseGoal()]);
    click('open-attach-goal');
    const select = q('attach-goal-form')!.querySelector('select') as HTMLSelectElement;
    select.value = '3';
    (q('attach-goal-form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
    expect(store.attach).toHaveBeenCalled();
    expect(q('attach-goal-form')).toBeNull();
    expect(store.load).toHaveBeenCalledTimes(2);
  });

  it('conserva las acciones de cada meta según su estado', async () => {
    await setup([baseGoal(), baseGoal({ id: 6, goalState: 'PAUSED' }), baseGoal({ id: 7, goalState: 'CLOSED' })]);
    const rows = Array.from(el.querySelectorAll('tbody tr')).map((tr) => Array.from(tr.querySelectorAll('.goal-actions button')).map((b) => b.textContent!.trim()));
    expect(rows[0]).toEqual(['Editar', 'Historial', 'Pausar', 'Cumplida', 'Cerrar']);
    expect(rows[1]).toEqual(['Editar', 'Historial', 'Reanudar', 'Cerrar']);
    expect(rows[2]).toEqual(['Editar', 'Historial', 'Reabrir']);
  });

  it('muestra la barra de progreso con su porcentaje y el saldo con el objetivo', async () => {
    await setup([baseGoal()]);
    expect(el.querySelector('.goal-progress [role="progressbar"]')!.getAttribute('aria-valuenow')).toBe('40');
    expect(el.querySelector('.goal-progress .pct')!.textContent).toContain('40');
    expect(el.querySelector('.goal-money')!.textContent).toMatch(/400\.000/);
  });

  it('el aporte sugerido usa etiquetas correctas y nunca «Valor no reconocido» ni cero para lo desconocido', async () => {
    const cases: [Record<string, unknown> | undefined, RegExp][] = [
      [{ status: 'OK', perCycle: 150000, approximate: false }, /150\.000/],
      [{ status: 'NO_TARGET', approximate: false }, /Sin objetivo/],
      [{ status: 'NO_TARGET_DATE', approximate: false }, /Sin fecha objetivo/],
      [{ status: 'FUNDED', approximate: false }, /Objetivo cubierto/],
      [{ status: 'OVERDUE', shortfall: 20000, approximate: false }, /Fecha vencida[\s\S]*20\.000/],
      [{ status: 'OK', approximate: false }, /Sin información/],
      [undefined, /Sin información/]
    ];
    for (const [suggested, expected] of cases) {
      TestBed.resetTestingModule();
      await setup([baseGoal({}, { suggestedContribution: suggested })]);
      const cell = el.querySelectorAll('tbody tr:first-child td')[3].textContent!;
      expect(cell).toMatch(expected);
      expect(cell).not.toContain('Valor no reconocido');
      if (!/Sin información/.test(cell) && !/150|20\.000/.test(cell)) {
        expect(cell).not.toMatch(/\$\s?0\b/);
      }
    }
  });
});
