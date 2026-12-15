import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { take } from 'rxjs';

import { FinancialFlowsStore } from '../../core/financial-flows/financial-flows.store';
import {
  ECONOMIC_CLASS_OPTIONS,
  cashSectionLabel,
  copText,
  economicClassLabel,
  flowsErrorMessage
} from '../../core/financial-flows/financial-flows.utils';
import { sourceTypeLabel } from '../../core/liquidity/liquidity.utils';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';
import { DateEsPipe } from '../../shared/format/format.pipes';

/** Libro de eventos clasificados (auditoría de cualquier cifra): paginado y filtrable por clase económica. */
@Component({
  selector: 'ef-financial-events',
  standalone: true,
  imports: [DateEsPipe],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="fe-title" data-testid="financial-events">
      <h2 id="fe-title">Libro de eventos clasificados</h2>
      <p class="hint">Cada fila es un evento económico con su clase y sus efectos. Úsalo para auditar cualquier cifra de esta pantalla. Solo lectura.</p>
      <div class="toolbar">
        <label class="field">
          <span>Clase económica</span>
          <select data-testid="events-class" (change)="setClass($any($event.target).value)">
            <option value="" [selected]="!economicClass()">Todas</option>
            @for (option of classOptions; track option) {
              <option [value]="option" [selected]="option === economicClass()">{{ classLabel(option) }}</option>
            }
          </select>
        </label>
        <p class="meta" aria-live="polite" data-testid="events-range">Del {{ from() | dateEs }} al {{ to() | dateEs }}.</p>
      </div>

      @if (errorText(); as text) {
        <p class="error" role="alert" data-testid="events-error">{{ text }} <button type="button" (click)="load()">Reintentar</button></p>
      } @else if (store.eventsLoading() && !store.events()) {
        <p class="meta" role="status" aria-live="polite">Cargando eventos…</p>
      } @else if (store.events(); as page) {
        @if (hasCounts(page.countsByClass)) {
          <p class="hint" data-testid="events-counts">
            Por clase:
            @for (entry of counts(page.countsByClass); track entry[0]; let last = $last) { {{ classLabel(entry[0]) }} {{ entry[1] }}{{ last ? '.' : ' ·' }} }
          </p>
        }
        @if (page.content.length === 0) {
          <p class="meta" data-testid="events-empty">No hay eventos para este rango y filtro.</p>
        } @else {
          <div class="table-wrap">
            <table>
              <caption class="sr-only">Eventos financieros clasificados</caption>
              <thead>
                <tr>
                  <th scope="col">Fecha</th><th scope="col">Origen</th><th scope="col">Clase</th><th scope="col">Sección</th>
                  <th scope="col" class="num">Importe</th><th scope="col" class="num">Consumo</th><th scope="col" class="num">Liquidez</th>
                  <th scope="col" class="num">Deuda</th><th scope="col" class="num">Por cobrar</th><th scope="col" class="num">Patrimonio fin.</th>
                </tr>
              </thead>
              <tbody>
                @for (event of page.content; track event.eventId) {
                  <tr [attr.data-testid]="'event-row-' + event.eventId">
                    <td>{{ event.date }}</td>
                    <td>{{ source(event.sourceType) }} #{{ event.sourceId }}@if (event.flags) { <br><span class="badge muted">{{ event.flags }}</span> }</td>
                    <td>{{ classLabel(event.economicClass) }}@if (!event.monetary) { <br><span class="badge muted">Sin dinero</span> }</td>
                    <td>{{ section(event.cashSection) }}</td>
                    <td class="num">{{ money(event.amount) }}</td>
                    <td class="num">{{ money(event.consumptionAmount) }}</td>
                    <td class="num">{{ money(event.liquidityDelta) }}</td>
                    <td class="num">{{ money(event.debtDelta) }}</td>
                    <td class="num">{{ money(event.receivableDelta) }}</td>
                    <td class="num">{{ money(event.financialNetWorthDelta) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <nav class="pager" aria-label="Paginación de eventos">
            <button type="button" class="button secondary" data-testid="events-prev" [disabled]="page.page <= 0 || store.eventsLoading()" (click)="go(page.page - 1)">Anterior</button>
            <span class="meta" data-testid="events-page">Página {{ page.page + 1 }} de {{ pages(page.totalPages) }} · {{ page.totalElements }} eventos</span>
            <button type="button" class="button secondary" data-testid="events-next" [disabled]="page.page + 1 >= page.totalPages || store.eventsLoading()" (click)="go(page.page + 1)">Siguiente</button>
          </nav>
        }
      }
    </section>
  `
})
export class FinancialEventsComponent {
  protected readonly store = inject(FinancialFlowsStore);

  readonly accountId = input.required<number>();
  readonly from = input.required<string>();
  readonly to = input.required<string>();

  readonly economicClass = signal<string | null>(null);
  readonly page = signal(0);
  protected readonly classOptions = ECONOMIC_CLASS_OPTIONS;
  protected readonly classLabel = economicClassLabel;
  protected readonly section = cashSectionLabel;
  protected readonly source = sourceTypeLabel;
  protected readonly money = copText;
  protected readonly errorText = computed(() => {
    const error = this.store.eventsError();

    return error ? flowsErrorMessage(error) : null;
  });

  constructor() {
    // Cambia la cuenta o el rango: se vuelve a la primera página.
    effect(() => {
      this.accountId();
      this.from();
      this.to();
      untracked(() => {
        this.page.set(0);
        this.load();
      });
    });
  }

  setClass(value: string): void {
    this.economicClass.set(value || null);
    this.page.set(0);
    this.load();
  }

  go(page: number): void {
    this.page.set(Math.max(0, page));
    this.load();
  }

  load(): void {
    this.store
      .loadEvents(this.accountId(), { from: this.from(), to: this.to(), economicClass: this.economicClass(), page: this.page(), size: 50 })
      .pipe(take(1))
      .subscribe({ error: () => undefined });
  }

  hasCounts(counts: Record<string, number> | null | undefined): boolean {
    return Object.keys(counts ?? {}).length > 0;
  }

  counts(counts: Record<string, number>): [string, number][] {
    return Object.entries(counts);
  }

  pages(total: number): number {
    return Math.max(1, total);
  }
}
