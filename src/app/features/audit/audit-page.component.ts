import { DatePipe } from '@angular/common';
import { Component, effect, inject, signal, untracked } from '@angular/core';
import { take } from 'rxjs';

import { AuditApiService } from '../../core/audit/audit-api.service';
import { AuditEventFilters, AuditEventPage, AuditEventView } from '../../core/audit/audit.models';
import { AccountStore } from '../../core/state/account.store';

@Component({
  selector: 'ef-audit-page',
  standalone: true,
  imports: [DatePipe],
  styles: [`
    .audit-filters { align-items: end; }
    .audit-filters .field small { color: var(--color-text-secondary); font-size: .78rem; }
    .audit-filter-actions { display: flex; gap: .6rem; align-items: center; flex-wrap: wrap; }
    .audit-status { min-height: 1.4rem; }
    .audit-table[aria-busy='true'] { opacity: .62; transition: opacity .15s ease; }
    .audit-table code { white-space: pre-wrap; word-break: break-word; }
  `],
  template: `
    <section class="page-shell" aria-labelledby="audit-title">
      <header>
        <h1 id="audit-title" class="page-title">Auditoría</h1>
        <p class="page-subtitle">Consulta administrativa de eventos financieros. Los valores sensibles se muestran redactados.</p>
      </header>

      <form class="panel form-grid audit-filters" aria-label="Filtros de auditoría" (submit)="applyFilters($event)">
        <label class="field"><span>Tipo de evento</span><input name="eventType" [value]="draftEventType()" (input)="draftEventType.set(value($event))"></label>
        <label class="field"><span>Tipo de agregado</span><input name="aggregateType" [value]="draftAggregateType()" (input)="draftAggregateType.set(value($event))"></label>
        <label class="field"><span>ID del agregado</span><input name="aggregateId" inputmode="numeric" [value]="draftAggregateId()" (input)="draftAggregateId.set(value($event))"></label>
        <label class="field"><span>ID del actor</span><input name="actorUserId" inputmode="numeric" [value]="draftActorUserId()" (input)="draftActorUserId.set(value($event))"></label>
        <label class="field"><span>Correlación</span><input name="correlationId" [value]="draftCorrelationId()" (input)="draftCorrelationId.set(value($event))"></label>

        <label class="field"><span>Desde · fecha</span><input name="fromDate" type="text" inputmode="numeric" placeholder="dd/MM/yyyy" autocomplete="off" [value]="draftFromDate()" (input)="draftFromDate.set(value($event))"><small>dd/MM/yyyy</small></label>
        <label class="field"><span>Desde · hora</span><input name="fromTime" type="text" inputmode="numeric" placeholder="HH:mm" autocomplete="off" [value]="draftFromTime()" (input)="draftFromTime.set(value($event))"><small>HH:mm · Bogotá</small></label>
        <label class="field"><span>Hasta · fecha</span><input name="toDate" type="text" inputmode="numeric" placeholder="dd/MM/yyyy" autocomplete="off" [value]="draftToDate()" (input)="draftToDate.set(value($event))"><small>dd/MM/yyyy</small></label>
        <label class="field"><span>Hasta · hora</span><input name="toTime" type="text" inputmode="numeric" placeholder="HH:mm" autocomplete="off" [value]="draftToTime()" (input)="draftToTime.set(value($event))"><small>HH:mm · Bogotá</small></label>

        <div class="audit-filter-actions">
          <button type="submit" class="button">Aplicar filtros</button>
          <button type="button" class="button secondary" (click)="clearFilters()">Limpiar filtros</button>
        </div>
      </form>

      <p class="audit-status" aria-live="polite">
        @if (loading()) { Actualizando auditoría… }
      </p>
      @if (error()) { <p class="error" role="alert">No se pudo consultar la auditoría. <button type="button" (click)="reload()">Reintentar</button></p> }

      @if (page(); as result) {
        <section class="panel audit-table" [attr.aria-busy]="loading()" aria-live="polite">
          @if (result.content.length === 0) {
            <p>No hay eventos para los filtros seleccionados.</p>
          } @else {
            <div class="table-wrap">
              <table>
                <thead><tr><th>Fecha</th><th>Evento</th><th>Agregado</th><th>Actor</th><th>Correlación</th><th>Antes / después</th></tr></thead>
                <tbody>
                  @for (event of result.content; track event.id) {
                    <tr>
                      <td>{{ event.occurredAt | date:'dd/MM/yyyy HH:mm':'America/Bogota' }}</td>
                      <td>{{ event.eventType }}</td>
                      <td>{{ event.aggregateType }} #{{ event.aggregateId ?? '—' }}</td>
                      <td>{{ event.actorUserId ?? '—' }}</td>
                      <td>{{ event.correlationId ?? '—' }}</td>
                      <td><code>{{ snapshot(event) }}</code></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <nav class="actions" aria-label="Paginación">
              <button type="button" class="button secondary" [disabled]="loading() || result.page === 0" (click)="go(result.page - 1)">Anterior</button>
              <span>Página {{ result.page + 1 }} de {{ result.totalPages }} · {{ result.totalElements }} eventos</span>
              <button type="button" class="button secondary" [disabled]="loading() || result.page + 1 >= result.totalPages" (click)="go(result.page + 1)">Siguiente</button>
            </nav>
          }
        </section>
      }
    </section>
  `
})
export class AuditPageComponent {
  private readonly accountStore = inject(AccountStore);
  private readonly api = inject(AuditApiService);
  private requestSequence = 0;

  readonly page = signal<AuditEventPage | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);

  readonly draftEventType = signal('');
  readonly draftAggregateType = signal('');
  readonly draftAggregateId = signal('');
  readonly draftActorUserId = signal('');
  readonly draftCorrelationId = signal('');
  readonly draftFromDate = signal('');
  readonly draftFromTime = signal('');
  readonly draftToDate = signal('');
  readonly draftToTime = signal('');

  private readonly appliedFilters = signal<AuditEventFilters>({});

  constructor() {
    effect(() => {
      const accountId = this.accountStore.selectedAccountId();
      // load() reads page, filters and loading signals. Keep those reads out of this effect;
      // otherwise every response/page transition would schedule another HTTP request.
      untracked(() => { if (accountId) this.load(0); });
    });
  }

  load(pageNumber = this.page()?.page ?? 0): void {
    const accountId = this.accountStore.selectedAccountId();
    if (!accountId) return;
    const sequence = ++this.requestSequence;
    this.loading.set(true);
    this.error.set(false);
    this.api.list(accountId, { ...this.appliedFilters(), page: pageNumber, size: 25 }).pipe(take(1)).subscribe({
      next: result => {
        if (sequence !== this.requestSequence) return;
        this.page.set(result);
        this.loading.set(false);
      },
      error: () => {
        if (sequence !== this.requestSequence) return;
        this.error.set(true);
        this.loading.set(false);
      }
    });
  }

  applyFilters(event: Event): void {
    event.preventDefault();
    this.appliedFilters.set(this.filtersFromDraft());
    this.load(0);
  }

  clearFilters(): void {
    this.draftEventType.set('');
    this.draftAggregateType.set('');
    this.draftAggregateId.set('');
    this.draftActorUserId.set('');
    this.draftCorrelationId.set('');
    this.draftFromDate.set('');
    this.draftFromTime.set('');
    this.draftToDate.set('');
    this.draftToTime.set('');
    this.appliedFilters.set({});
    this.load(0);
  }

  reload(): void { this.load(this.page()?.page ?? 0); }

  go(pageNumber: number): void { this.load(pageNumber); }

  value(event: Event): string { return (event.target as HTMLInputElement).value; }

  snapshot(event: AuditEventView): string {
    return JSON.stringify({ before: event.previousState, after: event.newState });
  }

  private filtersFromDraft(): AuditEventFilters {
    return {
      eventType: this.optionalText(this.draftEventType()),
      aggregateType: this.optionalText(this.draftAggregateType()),
      aggregateId: this.optionalNumber(this.draftAggregateId()),
      actorUserId: this.optionalNumber(this.draftActorUserId()),
      correlationId: this.optionalText(this.draftCorrelationId()),
      from: this.toInstant(this.draftFromDate(), this.draftFromTime(), false),
      to: this.toInstant(this.draftToDate(), this.draftToTime(), true)
    };
  }

  private optionalText(value: string): string | undefined {
    const normalized = value.trim();
    return normalized || undefined;
  }

  private optionalNumber(value: string): number | undefined {
    const normalized = value.trim();
    if (!normalized) return undefined;
    const parsed = Number(normalized);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  }

  /** Converts the Easy Finance local display (America/Bogota) to an ISO instant for Spring. */
  private toInstant(dateText: string, timeText: string, endOfDate: boolean): string | undefined {
    if (!dateText.trim()) return undefined;
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateText.trim());
    if (!match) return undefined;
    const [, day, month, year] = match;
    const time = timeText.trim();
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return undefined;
    if (!time && endOfDate) {
      const next = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day) + 1));
      const nextDay = String(next.getUTCDate()).padStart(2, '0');
      const nextMonth = String(next.getUTCMonth() + 1).padStart(2, '0');
      return `${next.getUTCFullYear()}-${nextMonth}-${nextDay}T00:00:00-05:00`;
    }
    return `${year}-${month}-${day}T${time || '00:00'}:00-05:00`;
  }
}
