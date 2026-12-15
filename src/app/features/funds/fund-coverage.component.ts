import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { FundsApiService } from '../../core/funds/funds-api.service';
import { fundErrorMessage } from '../../core/funds/funds-errors';
import { FundExpenseCoverageView } from '../../core/funds/funds.models';
import { copText } from '../../core/funds/funds.utils';
import { AccountStore } from '../../core/state/account.store';
import { DateEsPipe } from '../../shared/format/format.pipes';

/**
 * EF-10: indicador «cubierto por fondo» de un gasto, solo lectura y bajo demanda (no consulta nada hasta que se pide). El gasto no cambia:
 * conserva su categoría, su consumo y su caja. Lo cubierto por fondos individuales ajenos solo aparece como monto agregado, sin nombres.
 */
@Component({
  selector: 'ef-fund-coverage',
  standalone: true,
  imports: [DateEsPipe, RouterLink],
  styles: `
    :host { display: block; grid-column: 1 / -1; font-size: 0.85rem; }
    p, ul { margin: 0.25rem 0 0; }
    ul { padding-left: 1.1rem; }
    .error { color: var(--color-error-text); }
    .hint { color: var(--color-text-secondary); }
  `,
  template: `
    @if (!data() && !error()) {
      <button type="button" class="button secondary" data-testid="coverage-load" [disabled]="loading()" (click)="load()" [attr.aria-busy]="loading() ? 'true' : null">{{ loading() ? 'Consultando…' : 'Ver cobertura por fondos' }}</button>
    }
    @if (error(); as text) { <p class="error" role="alert" data-testid="coverage-error">{{ text }}</p> }
    @if (data(); as c) {
      <div role="status" data-testid="coverage-result">
        @if (c.covered > 0) {
          <p><strong data-testid="coverage-badge">Cubierto por fondo</strong>: {{ money(c.covered) }} de {{ money(c.effectiveAmount) }}@if (c.uncovered > 0) { · pendiente {{ money(c.uncovered) }} }.</p>
          @if (c.funds.length) {
            <ul>
              @for (l of c.funds; track l.movementId) {
                <li><a [routerLink]="['/app/accounts', accountId(), 'funds', l.fundId]">{{ l.fundName }}</a>: {{ money(l.amount) }} ({{ l.movementDate | dateEs }})</li>
              }
            </ul>
          }
          @if (c.hiddenCovered > 0) { <p class="hint" data-testid="coverage-hidden">{{ money(c.hiddenCovered) }} están cubiertos por fondos individuales de otros miembros (sin detalle).</p> }
          <p class="hint">Es informativo: el gasto conserva su categoría, su consumo y su efecto de caja.</p>
        } @else {
          <p data-testid="coverage-none">Ningún fondo cubre este gasto.</p>
        }
      </div>
    }
  `
})
export class FundCoverageComponent {
  readonly expenseId = input.required<number>();

  private readonly api = inject(FundsApiService);
  private readonly accountStore = inject(AccountStore);
  protected readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  protected readonly money = copText;
  readonly data = signal<FundExpenseCoverageView | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.expenseCoverage(this.accountId(), this.expenseId()).pipe(take(1)).subscribe({
      next: (view) => {
        this.data.set(view);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(fundErrorMessage(error));
        this.loading.set(false);
      }
    });
  }
}
