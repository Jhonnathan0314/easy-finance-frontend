import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize, take } from 'rxjs';
import { AccountStore } from '../../core/state/account.store';
import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AccountMemberResponseDto } from '../../shared/models';
import { FundView } from '../../core/funds/funds.models';
import { FundsApiService } from '../../core/funds/funds-api.service';
import { copText } from '../../core/funds/funds.utils';
import { SavingsGoalView } from '../../core/savings-goals/savings-goals.models';
import { SavingsGoalsStore } from '../../core/savings-goals/savings-goals.store';
import { formatPercent } from '../../shared/format/format';
import { labelFor } from '../../shared/labels/labels';
import { DialogService } from '../../shared/dialog/dialog.service';

@Component({
  selector: 'ef-savings-goals-page', standalone: true, imports: [RouterLink],
  template: `
    <section class="page-shell" aria-labelledby="goals-title" data-testid="savings-goals-page">
      <header><h1 id="goals-title" class="page-title">Metas de ahorro</h1><p class="page-subtitle">El saldo y progreso provienen del fondo; esta pantalla no crea movimientos financieros.</p></header>
      @if (message()) { <p class="success" role="status">{{ message() }}</p> }
      @if (store.error()) { <p class="error" role="alert">No se pudieron cargar las metas. <button type="button" (click)="load()">Reintentar</button></p> }
      <form class="panel ef-form" (submit)="create($event)" data-testid="create-goal-form">
        <h2>Nueva meta</h2>
        <label class="field"><span>Nombre</span><input required name="name" data-testid="goal-name"></label>
        <label class="field"><span>Propósito</span><input name="purpose"></label>
        <label class="field"><span>Alcance</span><select name="scope" (change)="scope.set($any($event.target).value)"><option value="FAMILY">Familiar</option><option value="INDIVIDUAL">Individual</option></select></label>
        @if (scope() === 'INDIVIDUAL') { <label class="field"><span>Propietario</span><select name="ownerParticipantId" required><option value="">Selecciona un participante</option>@for (member of members(); track member.participantId) { <option [value]="member.participantId">{{ member.displayName || member.email }}</option> }</select></label> }
        <label class="field"><span>Objetivo</span><input name="targetAmount" type="number" min="0"></label>
        <label class="field"><span>Fecha</span><input name="targetDate" type="date"></label>
        <label class="field"><span>Prioridad</span><select name="priority"><option value="LOW">{{ labelFor('goalPriority', 'LOW') }}</option><option value="MEDIUM" selected>{{ labelFor('goalPriority', 'MEDIUM') }}</option><option value="HIGH">{{ labelFor('goalPriority', 'HIGH') }}</option><option value="CRITICAL">{{ labelFor('goalPriority', 'CRITICAL') }}</option></select></label>
        <div class="ef-form-actions"><button class="button btn-success" type="submit" [disabled]="store.saving()">Crear meta</button></div>
      </form>
      <form class="panel ef-form" (submit)="attach($event)" data-testid="attach-goal-form">
        <h2>Vincular fondo existente</h2>
        <label class="field"><span>Fondo</span><select name="fundId" required><option value="">Selecciona un fondo</option>@for (fund of availableFunds(); track fund.id) { <option [value]="fund.id">{{ fund.name }} · {{ money(fund.balance) }}</option> }</select></label>
        <label class="field"><span>Propósito</span><input name="attachPurpose"></label>
        <div class="ef-form-actions"><button class="button btn-success" type="submit" [disabled]="store.saving() || availableFunds().length === 0">Vincular sin crear reserva</button></div>
      </form>
      @if (editing(); as goal) {
        <form class="panel ef-form" data-testid="edit-goal-form" (submit)="saveEdit($event, goal)">
          <h2>Editar meta: {{ goal.fund.name }}</h2>
          <label class="field"><span>Propósito</span><input name="purpose" [value]="goal.purpose || ''"></label>
          <label class="field"><span>Objetivo</span><input name="targetAmount" type="number" min="0" [value]="goal.fund.target?.amount || ''"></label>
          <label class="field"><span>Fecha</span><input name="targetDate" type="date" [value]="goal.fund.target?.date || ''"></label>
          <label class="field"><span>Prioridad</span><select name="priority"><option value="LOW" [selected]="goal.priority === 'LOW'">{{ labelFor('goalPriority', 'LOW') }}</option><option value="MEDIUM" [selected]="goal.priority === 'MEDIUM'">{{ labelFor('goalPriority', 'MEDIUM') }}</option><option value="HIGH" [selected]="goal.priority === 'HIGH'">{{ labelFor('goalPriority', 'HIGH') }}</option><option value="CRITICAL" [selected]="goal.priority === 'CRITICAL'">{{ labelFor('goalPriority', 'CRITICAL') }}</option></select></label>
          <div class="ef-form-actions"><button class="button btn-success" type="submit" [disabled]="store.saving()">Guardar cambios</button><button class="btn-danger" type="button" (click)="editing.set(null)">Cancelar</button></div>
        </form>
      }
      @if (store.loading() && store.goals().length === 0) { <p class="ef-meta">Cargando metas…</p> }
      @if (!store.loading() && !store.error() && store.goals().length === 0) { <section class="panel"><h2>No hay metas</h2><p class="ef-meta">Crea una meta o vincula un fondo existente.</p></section> }
      @if (store.goals().length > 0) { <div class="ef-table-wrap"><table data-testid="savings-goals-table"><thead><tr><th>Meta</th><th>Estado / alcance</th><th>Progreso</th><th>Saldo / objetivo</th><th>Aporte sugerido</th><th>Proyectos</th><th>Acciones</th></tr></thead><tbody>
        @for (goal of store.goals(); track goal.id) { <tr><th><a [routerLink]="['/app/accounts', accountId(), 'funds', goal.fundId]">{{ goal.fund.name }}</a><small>{{ goal.purpose || 'Sin propósito' }} · {{ labelFor('goalPriority', goal.priority) }}</small></th><td>{{ labelFor('goalState', goal.goalState) }} · {{ labelFor('scope', goal.fund.scope) }}</td><td>{{ percent(goal.progress) }} · {{ labelFor('goalAchievement', goal.achievement) }}</td><td>{{ money(goal.fund.balance) }} / {{ money(goal.fund.target?.amount) }}</td><td>{{ labelFor('suggestionStatus', goal.fund.suggestedContribution?.status || 'SUSPENDIDA') }} {{ money(goal.fund.suggestedContribution?.perCycle) }}</td><td>{{ goal.projects.length }}</td><td class="ef-actions"><button type="button" (click)="edit(goal)">Editar</button><button type="button" (click)="toggleHistory(goal)">Historial</button>@if (goal.goalState === 'ACTIVE') { <button type="button" (click)="transition(goal, 'pause')">Pausar</button><button type="button" (click)="transition(goal, 'achieve')" [disabled]="!goal.fulfilled">Cumplida</button> } @if (goal.goalState === 'PAUSED') { <button type="button" (click)="transition(goal, 'resume')">Reanudar</button> } @if (goal.goalState !== 'CLOSED') { <button type="button" (click)="transition(goal, 'close')">Cerrar</button> } @if (goal.goalState === 'CLOSED') { <button type="button" (click)="transition(goal, 'reopen')">Reabrir</button> }</td></tr>
          @if (selected()?.id === goal.id) { <tr><td colspan="5"><strong>Historial</strong>@for (h of store.history(); track h.id) { <div>{{ labelFor('goalChange', h.changeType) }} · {{ labelFor('goalState', h.previousState) }} → {{ labelFor('goalState', h.newState) }} · {{ h.reason || 'Sin motivo' }}</div> } @if (store.history().length === 0) { <span class="ef-meta">Sin historial.</span> }</td></tr> }
        }
      </tbody></table></div> }
    </section>`
})
export class SavingsGoalsPageComponent {
  private readonly dialog = inject(DialogService);
  private readonly inFlight = new Set<string>();
  protected readonly labelFor = labelFor;
  protected readonly store = inject(SavingsGoalsStore);
  private readonly accountStore = inject(AccountStore);
  private readonly fundsApi = inject(FundsApiService);
  private readonly accountsApi = inject(AccountsApiService);
  protected readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly message = signal<string | null>(null);
  readonly selected = signal<SavingsGoalView | null>(null);
  readonly editing = signal<SavingsGoalView | null>(null);
  readonly funds = signal<FundView[]>([]);
  readonly members = signal<AccountMemberResponseDto[]>([]);
  readonly scope = signal<'FAMILY' | 'INDIVIDUAL'>('FAMILY');
  readonly availableFunds = computed(() => { const linked = new Set(this.store.goals().map((goal) => goal.fundId)); return this.funds().filter((fund) => !linked.has(fund.id) && fund.state === 'ACTIVE'); });
  constructor() { effect(() => { const id = this.accountStore.selectedAccountId(); if (id) untracked(() => { this.load(); this.fundsApi.list(id).pipe(take(1)).subscribe((funds) => this.funds.set(funds)); this.accountsApi.listMembers(id).pipe(take(1)).subscribe((members) => this.members.set(members.filter((member) => member.status === 'ACTIVE'))); }); }); }
  protected readonly money = (value: number | null | undefined) => copText(value);
  protected readonly percent = (value: number | null | undefined) => formatPercent(value, { base: 'fraction' });
  load(): void { const id = this.accountId(); if (id) this.store.load(id).pipe(take(1)).subscribe(); }
  create(event: Event): void { event.preventDefault(); const form = event.target as HTMLFormElement; const data = new FormData(form); const date = String(data.get('targetDate') || ''); const amount = Number(data.get('targetAmount')); const scope = String(data.get('scope') || 'FAMILY') as 'FAMILY' | 'INDIVIDUAL'; const owner = Number(data.get('ownerParticipantId')); this.store.create(this.accountId(), { name: String(data.get('name') || ''), purpose: String(data.get('purpose') || '') || null, scope, ownerParticipantId: scope === 'INDIVIDUAL' && owner ? owner : null, targetAmount: amount > 0 ? amount : null, targetDate: date || null, targetDatePrecision: date ? 'EXACT' : 'NONE', priority: String(data.get('priority') || 'MEDIUM') as never, idempotencyKey: this.key('create') }).pipe(take(1)).subscribe({ next: () => { this.message.set('Meta creada sin movimiento financiero.'); form.reset(); this.scope.set('FAMILY'); }, error: () => this.message.set('No se pudo crear la meta.') }); }
  attach(event: Event): void { event.preventDefault(); const form = event.target as HTMLFormElement; const data = new FormData(form); const fundId = Number(data.get('fundId')); if (!fundId) return; this.store.attach(this.accountId(), fundId, { purpose: String(data.get('attachPurpose') || '') || undefined, idempotencyKey: this.key('attach') }).pipe(take(1)).subscribe({ next: () => { this.message.set('Fondo vinculado sin duplicar reservas.'); form.reset(); }, error: () => this.message.set('No se pudo vincular el fondo.') }); }
  edit(goal: SavingsGoalView): void { this.editing.set(goal); }
  saveEdit(event: Event, goal: SavingsGoalView): void { event.preventDefault(); const data = new FormData(event.target as HTMLFormElement); const date = String(data.get('targetDate') || ''); const amount = Number(data.get('targetAmount')); this.store.update(this.accountId(), goal.id, { version: goal.version, fundVersion: goal.fund.version, purpose: String(data.get('purpose') || '') || null, priority: String(data.get('priority') || 'MEDIUM') as never, targetAmount: amount > 0 ? amount : null, targetDate: date || null, targetDatePrecision: date ? 'EXACT' : 'NONE', reason: 'Edición desde Metas de ahorro', idempotencyKey: this.key('update') }).pipe(take(1)).subscribe({ next: () => { this.message.set('Meta actualizada y registrada en historial.'); this.editing.set(null); }, error: () => this.message.set('No se pudo actualizar la meta.') }); }
  toggleHistory(goal: SavingsGoalView): void { const open = this.selected()?.id === goal.id; this.selected.set(open ? null : goal); if (!open) this.store.loadHistory(this.accountId(), goal.id).pipe(take(1)).subscribe(); }
  async transition(goal: SavingsGoalView, action: 'pause'|'resume'|'achieve'|'close'|'reopen'): Promise<void> {
    const accountId = this.accountId();
    const inFlightKey = `goalTransition:${goal.id}`;

    if (this.inFlight.has(inFlightKey)) {
      return;
    }

    this.inFlight.add(inFlightKey);
    let started = false;
    let reason: string | undefined;
    let release = false;

    try {
      if (action === 'close') {
        const answer = await this.dialog.prompt({ title: 'Cerrar meta de ahorro', label: 'Motivo del cierre', confirmLabel: 'Continuar' });
        if (answer === null) return;
        reason = answer;
        const choice = await this.dialog.choose({ title: '¿Qué hacer con la reserva del fondo?', message: 'Puedes liberar la reserva o conservarla en el fondo. Si cierras este cuadro sin elegir (Escape o «Volver»), la meta no se cierra.', confirmLabel: 'Liberar reserva', alternateLabel: 'Conservar reserva', cancelLabel: 'Volver' });
        if (choice === 'dismiss') return;
        release = choice === 'confirm';
      }

      const current = this.store.goals().find((item) => item.id === goal.id);
      if (this.accountId() !== accountId || !current || current.goalState !== goal.goalState) return;
      started = true;
    } finally {
      if (!started) this.inFlight.delete(inFlightKey);
    }

    this.store.transition(accountId, goal.id, action, reason, release).pipe(take(1), finalize(() => this.inFlight.delete(inFlightKey))).subscribe({ next: () => this.message.set(release ? 'Meta cerrada y reserva liberada desde el fondo.' : 'Operación completada; la reserva se conserva.'), error: () => this.message.set('La operación no pudo completarse.') });
  }
  private key(action: string): string { return `goal-${action}-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
}

