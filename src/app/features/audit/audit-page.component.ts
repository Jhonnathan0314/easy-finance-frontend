import { Component, effect, inject, signal, untracked } from '@angular/core';
import { take } from 'rxjs';

import { AuditApiService } from '../../core/audit/audit-api.service';
import { AuditEventFilters, AuditEventPage, AuditEventView } from '../../core/audit/audit.models';
import { AccountStore } from '../../core/state/account.store';
import { DateTimeEsPipe } from '../../shared/format/format.pipes';
import { auditEntityLabel, auditEventLabel } from '../../shared/labels/labels';

@Component({
  selector: 'ef-audit-page',
  standalone: true,
  imports: [DateTimeEsPipe],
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
      @if (validationError()) { <p class="error" role="alert">{{ validationError() }}</p> }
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
                      <td>{{ event.occurredAt | dateTimeEs }}</td>
                      <td>{{ eventLabel(event.eventType) }}</td>
                      <td>{{ entityLabel(event.aggregateType) }} · N.º {{ event.aggregateId ?? 'Sin información' }}</td>
                      <td>{{ event.actorUserId ?? 'Sin información' }}</td>
                      <td>{{ event.correlationId ?? 'Sin información' }}</td>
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
  protected readonly eventLabel = auditEventLabel;
  protected readonly entityLabel = auditEntityLabel;
  private readonly accountStore = inject(AccountStore);
  private readonly api = inject(AuditApiService);
  private requestSequence = 0;
  private failedPage: number | null = null;

  readonly page = signal<AuditEventPage | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly validationError = signal<string | null>(null);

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
      untracked(() => this.accountChanged(accountId));
    });
  }

  load(pageNumber = this.page()?.page ?? 0): void {
    const accountId = this.accountStore.selectedAccountId();
    if (!accountId) return;
    const sequence = ++this.requestSequence;
    this.failedPage = null;
    this.loading.set(true);
    this.error.set(false);
    this.api.list(accountId, { ...this.appliedFilters(), page: pageNumber, size: 25 }).pipe(take(1)).subscribe({
      next: result => {
        if (sequence !== this.requestSequence) return;
        this.page.set(result);
        this.loading.set(false);
        this.failedPage = null;
      },
      error: () => {
        if (sequence !== this.requestSequence) return;
        this.error.set(true);
        this.loading.set(false);
        this.failedPage = pageNumber;
      }
    });
  }

  applyFilters(event: Event): void {
    event.preventDefault();
    const filters = this.filtersFromDraft();
    if (typeof filters === 'string') {
      this.validationError.set(filters);
      return;
    }
    this.validationError.set(null);
    this.appliedFilters.set(filters);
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
    this.validationError.set(null);
    this.load(0);
  }

  reload(): void { this.load(this.failedPage ?? this.page()?.page ?? 0); }

  go(pageNumber: number): void { this.load(pageNumber); }

  value(event: Event): string { return (event.target as HTMLInputElement).value; }

  snapshot(event: AuditEventView): string {
    return JSON.stringify({ before: event.previousState, after: event.newState });
  }

  private filtersFromDraft(): AuditEventFilters | string {
    const validation = this.validateDraft();
    if (validation) return validation;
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
    return Number(normalized);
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

  private accountChanged(accountId: number | null): void {
    this.requestSequence++;
    this.failedPage = null;
    this.page.set(null);
    this.loading.set(false);
    this.error.set(false);
    if (accountId) this.load(0);
  }

  private validateDraft(): string | null {
    const numericFields: Array<[string, string]> = [
      ['ID del agregado', this.draftAggregateId()],
      ['ID del actor', this.draftActorUserId()]
    ];
    for (const [label, value] of numericFields) {
      if (value.trim() && (!/^\d+$/.test(value.trim()) || Number(value) <= 0)) {
        return `${label} debe ser un entero positivo.`;
      }
    }

    const dates: Array<[string, string]> = [
      ['Desde', this.draftFromDate()],
      ['Hasta', this.draftToDate()]
    ];
    for (const [label, value] of dates) {
      if (value.trim() && !this.isRealDate(value.trim())) {
        return `${label}: usa una fecha real con formato dd/MM/yyyy.`;
      }
    }

    const times: Array<[string, string, string]> = [
      ['Desde', this.draftFromDate(), this.draftFromTime()],
      ['Hasta', this.draftToDate(), this.draftToTime()]
    ];
    for (const [label, date, time] of times) {
      if (time.trim() && !date.trim()) return `${label}: la hora requiere una fecha.`;
      if (time.trim() && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time.trim())) {
        return `${label}: usa una hora válida con formato HH:mm.`;
      }
    }

    const from = this.toInstant(this.draftFromDate(), this.draftFromTime(), false);
    const to = this.toInstant(this.draftToDate(), this.draftToTime(), true);
    if (from && to && new Date(from).getTime() >= new Date(to).getTime()) {
      return 'El rango de fechas es inválido: Desde debe ser anterior a Hasta.';
    }
    return null;
  }

  private isRealDate(value: string): boolean {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
    if (!match) return false;
    const [, dayText, monthText, yearText] = match;
    const day = Number(dayText);
    const month = Number(monthText);
    const year = Number(yearText);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }
}
