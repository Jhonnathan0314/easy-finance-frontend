import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, tap, throwError } from 'rxjs';

import { AccountStore } from '../state/account.store';
import { FinancialFlowsApiService } from './financial-flows-api.service';
import { EventsQuery, FinancialEventsPage, FinancialFlowsView, FinancialPositionView, FlowsQuery } from './financial-flows.models';

/** EF-09: estado de las tres lecturas (flujos, posición, eventos). Solo lectura: cualquier miembro activo (también cuentas archivadas). */
@Injectable({ providedIn: 'root' })
export class FinancialFlowsStore {
  private readonly api = inject(FinancialFlowsApiService);
  private readonly accountStore = inject(AccountStore);
  private currentAccountId: number | null = null;

  readonly flows = signal<FinancialFlowsView | null>(null);
  readonly position = signal<FinancialPositionView | null>(null);
  readonly events = signal<FinancialEventsPage | null>(null);
  readonly flowsLoading = signal(false);
  readonly positionLoading = signal(false);
  readonly eventsLoading = signal(false);
  readonly flowsError = signal<unknown>(null);
  readonly positionError = signal<unknown>(null);
  readonly eventsError = signal<unknown>(null);

  readonly archived = computed(() => this.accountStore.selectedAccountArchived());

  loadFlows(accountId: number, query: FlowsQuery): Observable<FinancialFlowsView> {
    this.ensureAccount(accountId);
    this.flowsLoading.set(true);
    this.flowsError.set(null);
    this.flows.set(null);

    return this.api.getFlows(accountId, query).pipe(
      tap((view) => this.flows.set(view)),
      catchError((error: unknown) => {
        this.flowsError.set(error);
        return throwError(() => error);
      }),
      finalize(() => this.flowsLoading.set(false))
    );
  }

  loadPosition(accountId: number, asOf?: string | null): Observable<FinancialPositionView> {
    this.ensureAccount(accountId);
    this.positionLoading.set(true);
    this.positionError.set(null);
    this.position.set(null);

    return this.api.getPosition(accountId, asOf).pipe(
      tap((view) => this.position.set(view)),
      catchError((error: unknown) => {
        this.positionError.set(error);
        return throwError(() => error);
      }),
      finalize(() => this.positionLoading.set(false))
    );
  }

  loadEvents(accountId: number, query: EventsQuery): Observable<FinancialEventsPage> {
    this.ensureAccount(accountId);
    this.eventsLoading.set(true);
    this.eventsError.set(null);

    return this.api.getEvents(accountId, query).pipe(
      tap((page) => this.events.set(page)),
      catchError((error: unknown) => {
        this.eventsError.set(error);
        this.events.set(null);
        return throwError(() => error);
      }),
      finalize(() => this.eventsLoading.set(false))
    );
  }

  clear(): void {
    this.currentAccountId = null;
    this.flows.set(null);
    this.position.set(null);
    this.events.set(null);
    this.flowsError.set(null);
    this.positionError.set(null);
    this.eventsError.set(null);
  }

  private ensureAccount(accountId: number): void {
    if (this.currentAccountId !== null && this.currentAccountId !== accountId) {
      this.clear();
    }
    this.currentAccountId = accountId;
  }
}
