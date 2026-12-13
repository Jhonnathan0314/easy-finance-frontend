import { Component, effect, inject, signal } from '@angular/core';
import { AccountStore } from '../../core/state/account.store';
import { AuditApiService } from '../../core/audit/audit-api.service';
import { AuditEventPage, AuditEventView } from '../../core/audit/audit.models';
import { take } from 'rxjs';
import { DatePipe } from '@angular/common';

@Component({
  selector: 'ef-audit-page', standalone: true, imports: [DatePipe],
  template: `<section class="page-shell" aria-labelledby="audit-title"><header><h1 id="audit-title" class="page-title">Auditoría</h1><p class="page-subtitle">Consulta administrativa de eventos financieros. Los valores sensibles se muestran redactados.</p></header>
    <form class="panel form-grid" (submit)="search($event)"><label class="field"><span>Tipo de evento</span><input name="eventType" [value]="eventType()"></label><label class="field"><span>Agregado</span><input name="aggregateType" [value]="aggregateType()"></label><label class="field"><span>Desde</span><input name="from" type="datetime-local" [value]="from()"></label><label class="field"><span>Hasta</span><input name="to" type="datetime-local" [value]="to()"></label><button type="submit">Buscar</button></form>
    @if (error()) { <p class="error" role="alert">No se pudo consultar la auditoría. <button type="button" (click)="load()">Reintentar</button></p> }
    @if (!error() && page() && page()!.content.length === 0) { <section class="panel"><p>No hay eventos para los filtros seleccionados.</p></section> }
    @if (page(); as result) { @if (result.content.length > 0) { <div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Evento</th><th>Agregado</th><th>Actor</th><th>Correlación</th><th>Antes / después</th></tr></thead><tbody>@for (event of result.content; track event.id) { <tr><td>{{ event.occurredAt | date:'short' }}</td><td>{{ event.eventType }}</td><td>{{ event.aggregateType }} #{{ event.aggregateId }}</td><td>{{ event.actorUserId ?? '—' }}</td><td>{{ event.correlationId ?? '—' }}</td><td><code>{{ snapshot(event) }}</code></td></tr> }</tbody></table></div><nav class="actions" aria-label="Paginación"><button type="button" [disabled]="result.page === 0" (click)="go(result.page - 1)">Anterior</button><span>Página {{ result.page + 1 }} de {{ result.totalPages }}</span><button type="button" [disabled]="result.page + 1 >= result.totalPages" (click)="go(result.page + 1)">Siguiente</button></nav> } }</section>`
})
export class AuditPageComponent {
  private readonly accountStore = inject(AccountStore); private readonly api = inject(AuditApiService);
  readonly page = signal<AuditEventPage | null>(null); readonly error = signal(false);
  readonly eventType = signal(''); readonly aggregateType = signal(''); readonly from = signal(''); readonly to = signal('');
  constructor() { effect(() => { if (this.accountStore.selectedAccountId()) this.load(); }); }
  load(): void { const id = this.accountStore.selectedAccountId(); if (!id) return; this.error.set(false); this.api.list(id, { eventType: this.eventType() || undefined, aggregateType: this.aggregateType() || undefined, from: this.from() || undefined, to: this.to() || undefined, page: this.page()?.page ?? 0, size: 25 }).pipe(take(1)).subscribe({ next: value => this.page.set(value), error: () => { this.error.set(true); this.page.set(null); } }); }
  search(event: Event): void { event.preventDefault(); const data = new FormData(event.target as HTMLFormElement); this.eventType.set(String(data.get('eventType') || '')); this.aggregateType.set(String(data.get('aggregateType') || '')); this.from.set(String(data.get('from') || '')); this.to.set(String(data.get('to') || '')); this.page.set(null); this.load(); }
  go(page: number): void { this.page.update(current => current ? { ...current, page } : current); this.load(); }
  snapshot(event: AuditEventView): string { return JSON.stringify({ before: event.previousState, after: event.newState }); }
}
