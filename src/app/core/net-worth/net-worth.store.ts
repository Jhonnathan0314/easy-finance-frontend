import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, tap, throwError } from 'rxjs';

import { NetWorthChangesView, NetWorthView } from '../../shared/models';
import { NetWorthApiService } from './net-worth-api.service';

/** EF-12: estado de la pantalla de Patrimonio (composición a una fecha y variación por causa). */
@Injectable({ providedIn: 'root' })
export class NetWorthStore {
  private readonly api = inject(NetWorthApiService);

  readonly view = signal<NetWorthView | null>(null);
  readonly viewLoading = signal(false);
  readonly viewError = signal<unknown>(null);
  readonly changes = signal<NetWorthChangesView | null>(null);
  readonly changesLoading = signal(false);
  readonly changesError = signal<unknown>(null);

  load(accountId: number, asOf?: string | null): Observable<NetWorthView> {
    this.viewLoading.set(true);
    this.viewError.set(null);

    return this.api.get(accountId, asOf).pipe(
      tap((view) => this.view.set(view)),
      catchError((error: unknown) => {
        this.view.set(null);
        this.viewError.set(error);
        return throwError(() => error);
      }),
      finalize(() => this.viewLoading.set(false))
    );
  }

  loadChanges(accountId: number, from: string, to: string): Observable<NetWorthChangesView> {
    this.changesLoading.set(true);
    this.changesError.set(null);

    return this.api.changes(accountId, from, to).pipe(
      tap((view) => this.changes.set(view)),
      catchError((error: unknown) => {
        this.changes.set(null);
        this.changesError.set(error);
        return throwError(() => error);
      }),
      finalize(() => this.changesLoading.set(false))
    );
  }

  clear(): void {
    this.view.set(null);
    this.changes.set(null);
    this.viewError.set(null);
    this.changesError.set(null);
  }
}
