import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { LiquidityApiService } from '../../core/liquidity/liquidity-api.service';
import { liquidityErrorMessage } from '../../core/liquidity/liquidity-errors';
import { LedgerPage, UnassignedView } from '../../core/liquidity/liquidity.models';
import { copText, sourceTypeLabel, unassignedText } from '../../core/liquidity/liquidity.utils';
import { LIQUIDITY_STYLES } from './liquidity-styles';
import { DateEsPipe } from '../../shared/format/format.pipes';

/** EF-08: libro de movimientos de una cuenta financiera con saldo corrido. Solo lectura: no ofrece reinterpretar histórico. */
@Component({
  selector: 'ef-account-ledger',
  standalone: true,
  imports: [DateEsPipe, RouterLink],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="ledger-title" data-testid="ledger">
      <h2 id="ledger-title">Movimientos</h2>
      <div class="toolbar">
        <label class="field"><span>Desde</span><input type="date" data-testid="ledger-from" [value]="from()" (change)="from.set($any($event.target).value)"></label>
        <label class="field"><span>Hasta</span><input type="date" data-testid="ledger-to" [value]="to()" (change)="to.set($any($event.target).value)"></label>
        <button type="button" class="button btn-info" data-testid="ledger-filter" (click)="load(0)">Filtrar</button>
      </div>

      @if (unassigned(); as bucket) {
        @if (bucket.count > 0) {
          <p class="notice" data-testid="ledger-unassigned">
            Sin cuenta asignada (no están en este libro ni en el saldo): {{ unassignedLabel(bucket) }}.
            <a [routerLink]="['/app/accounts', accountId(), 'liquidity', 'data-quality']">Ver calidad de datos</a>
          </p>
        }
      }

      @if (error(); as text) {
        <p class="error" role="alert" data-testid="ledger-error">{{ text }}</p>
      } @else if (loading()) {
        <p class="meta" role="status" aria-live="polite">Cargando movimientos…</p>
      } @else if (page(); as data) {
        @if (data.balanceDate) {
          <p class="meta" data-testid="ledger-opening">Apertura al cierre del {{ data.balanceDate | dateEs }}: {{ money(data.openingAmount) }}. Solo se listan movimientos posteriores.</p>
        }
        @if (data.content.length === 0) {
          <p class="meta" data-testid="ledger-empty">No hay movimientos en este rango.</p>
        } @else {
          <div class="table-wrap">
            <table data-testid="ledger-table">
              <thead><tr><th scope="col">Fecha</th><th scope="col">Origen</th><th scope="col">Descripción</th><th scope="col" class="num">Importe</th><th scope="col" class="num">Saldo corrido</th></tr></thead>
              <tbody>
                @for (entry of data.content; track $index) {
                  <tr>
                    <td>{{ entry.date }}</td>
                    <td>{{ source(entry.sourceType) }}</td>
                    <td>{{ entry.description || 'Sin información' }}</td>
                    <td class="num" [class.neg]="entry.signedAmount < 0">{{ money(entry.signedAmount) }}</td>
                    <td class="num">{{ entry.runningBalance == null ? 'Sin información' : money(entry.runningBalance) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <div class="pager">
            <button type="button" class="button secondary" data-testid="ledger-prev" [disabled]="data.page <= 0" (click)="load(data.page - 1)">Anterior</button>
            <span>Página {{ data.totalPages ? data.page + 1 : 0 }} de {{ data.totalPages }} · {{ data.totalElements }} movimientos</span>
            <button type="button" class="button secondary" data-testid="ledger-next" [disabled]="data.page + 1 >= data.totalPages" (click)="load(data.page + 1)">Siguiente</button>
          </div>
        }
      }
    </section>
  `
})
export class AccountLedgerComponent {
  private readonly api = inject(LiquidityApiService);

  readonly accountId = input.required<number>();
  readonly financialAccountId = input.required<number>();
  /** Cambia cuando se registra algo que altera el libro (apertura, conciliación): vuelve a cargar. */
  readonly refreshKey = input(0);
  readonly unassigned = input<UnassignedView | null>(null);

  readonly from = signal('');
  readonly to = signal('');
  readonly page = signal<LedgerPage | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  protected readonly money = copText;
  protected readonly source = sourceTypeLabel;

  constructor() {
    effect(() => {
      this.accountId();
      this.financialAccountId();
      this.refreshKey();
      untracked(() => this.load(0));
    });
  }

  unassignedLabel(value: UnassignedView): string {
    return unassignedText(value);
  }

  load(pageNumber: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .getMovements(this.accountId(), this.financialAccountId(), { from: this.from() || null, to: this.to() || null, page: pageNumber, size: 50 })
      .pipe(take(1))
      .subscribe({
        next: (data) => {
          this.page.set(data);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.page.set(null);
          this.error.set(liquidityErrorMessage(error));
          this.loading.set(false);
        }
      });
  }
}
