import { Injectable, inject, signal } from '@angular/core';
import { catchError, finalize, tap, throwError } from 'rxjs';
import { SavingsGoalsApiService } from './savings-goals-api.service';
import { CreateSavingsGoalRequest, GoalHistoryView, SavingsGoalView, UpdateSavingsGoalRequest } from './savings-goals.models';
@Injectable({ providedIn: 'root' })
export class SavingsGoalsStore {
  private readonly api = inject(SavingsGoalsApiService); readonly goals = signal<SavingsGoalView[]>([]); readonly history = signal<GoalHistoryView[]>([]); readonly loading = signal(false); readonly saving = signal(false); readonly error = signal<unknown>(null);
  load(accountId: number) { this.loading.set(true); this.error.set(null); return this.api.list(accountId).pipe(tap((v) => this.goals.set(v)), catchError((e) => { this.goals.set([]); this.error.set(e); return throwError(() => e); }), finalize(() => this.loading.set(false))); }
  create(accountId: number, body: CreateSavingsGoalRequest) { this.saving.set(true); return this.api.create(accountId, body).pipe(tap((v) => this.goals.update((all) => [v, ...all])), finalize(() => this.saving.set(false))); }
  attach(accountId: number, fundId: number, body: { purpose?: string; priority?: 'LOW'|'MEDIUM'|'HIGH'|'CRITICAL'; idempotencyKey: string }) { this.saving.set(true); return this.api.attach(accountId, fundId, body).pipe(tap((v) => this.goals.update((all) => [v, ...all])), finalize(() => this.saving.set(false))); }
  update(accountId: number, goalId: number, body: UpdateSavingsGoalRequest) { this.saving.set(true); return this.api.update(accountId, goalId, body).pipe(tap((v) => this.replace(v)), finalize(() => this.saving.set(false))); }
  transition(accountId: number, goalId: number, action: 'pause'|'resume'|'achieve'|'close'|'reopen', reason?: string, releaseFundBalance = false) { this.saving.set(true); return this.api.transition(accountId, goalId, action, reason, releaseFundBalance).pipe(tap((v) => this.replace(v)), finalize(() => this.saving.set(false))); }
  loadHistory(accountId: number, goalId: number) { return this.api.history(accountId, goalId).pipe(tap((v) => this.history.set(v))); }
  private replace(value: SavingsGoalView) { this.goals.update((all) => all.map((g) => g.id === value.id ? value : g)); }
}
