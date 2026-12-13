import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '../http/api-client';
import { CreateSavingsGoalRequest, GoalHistoryView, SavingsGoalPriority, SavingsGoalState, SavingsGoalView, UpdateSavingsGoalRequest } from './savings-goals.models';
@Injectable({ providedIn: 'root' })
export class SavingsGoalsApiService {
  private readonly api = inject(ApiClient);
  private base(accountId: number): string { return `/accounts/${accountId}/savings-goals`; }
  list(accountId: number, state?: SavingsGoalState, priority?: SavingsGoalPriority): Observable<SavingsGoalView[]> { return this.api.get(this.base(accountId), { state, priority }); }
  get(accountId: number, goalId: number): Observable<SavingsGoalView> { return this.api.get(`${this.base(accountId)}/${goalId}`); }
  fund(accountId: number, goalId: number): Observable<unknown> { return this.api.get(`${this.base(accountId)}/${goalId}/fund`); }
  history(accountId: number, goalId: number): Observable<GoalHistoryView[]> { return this.api.get(`${this.base(accountId)}/${goalId}/history`); }
  create(accountId: number, body: CreateSavingsGoalRequest): Observable<SavingsGoalView> { return this.api.post(this.base(accountId), body); }
  attach(accountId: number, fundId: number, body: { purpose?: string; priority?: SavingsGoalPriority; idempotencyKey: string }): Observable<SavingsGoalView> { return this.api.post(`${this.base(accountId)}/from-fund/${fundId}`, body); }
  update(accountId: number, goalId: number, body: UpdateSavingsGoalRequest): Observable<SavingsGoalView> { return this.api.patch(`${this.base(accountId)}/${goalId}`, body); }
  transition(accountId: number, goalId: number, action: 'pause'|'resume'|'achieve'|'close'|'reopen', reason?: string, releaseFundBalance = false): Observable<SavingsGoalView> { return this.api.post(`${this.base(accountId)}/${goalId}/${action}`, { reason: reason ?? null, releaseFundBalance, idempotencyKey: `goal-${action}-${goalId}-${Date.now()}` }); }
}
