import { DateEsPipe } from '../../shared/format/format.pipes';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { liquidityErrorMessage } from '../../core/liquidity/liquidity-errors';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { copText, sourceTypeLabel, todayBogota } from '../../core/liquidity/liquidity.utils';
import { AccountStore } from '../../core/state/account.store';
import { enumLabel } from '../../shared/ui/enum-labels';
import { LIQUIDITY_STYLES } from './liquidity-styles';
import { LiquidityWarningsComponent } from './liquidity-warnings.component';

/**
 * EF-08: calidad de datos. Solo informa: no ofrece asignar ni convertir movimientos históricos. Lo anterior al corte no afecta los
 * saldos; lo posterior se corrige registrando bien los movimientos nuevos o vinculando los medios de pago (rige desde hoy).
 */
@Component({
  selector: 'ef-data-quality',
  standalone: true,
  imports: [RouterLink, LiquidityWarningsComponent, DateEsPipe],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="page-shell" aria-labelledby="dq-title" data-testid="data-quality-page">
      <header>
        <h1 id="dq-title" class="page-title">Calidad de datos</h1>
        <p class="page-subtitle">Qué movimientos no están llegando a ninguna cuenta financiera y por qué.</p>
      </header>
      <nav class="actions" aria-label="Secciones de cuentas financieras">
        <a class="button secondary" routerLink="..">Volver a Cuentas financieras</a>
        <a class="button secondary" routerLink="../accounts">Cuentas financieras</a>
      </nav>
      <p class="info" role="note" data-testid="dq-no-reinterpret">
        Esta pantalla solo informa. <strong>No reinterpreta el histórico</strong>: los movimientos anteriores al saldo de apertura no afectan los saldos y no se modifican.
      </p>

      <form class="panel toolbar" (submit)="$event.preventDefault(); load()" aria-label="Fecha de consulta">
        <label class="field"><span>Al cierre de</span><input type="date" data-testid="dq-asof" [value]="asOf()" [max]="today" (change)="asOf.set($any($event.target).value)"></label>
        <button class="button btn-info" type="submit" data-testid="dq-load" [disabled]="store.isLoading()">Consultar</button>
      </form>

      @if (errorText(); as text) {
        <p class="error" role="alert" data-testid="dq-error">{{ text }}</p>
      } @else if (store.isLoading() && !store.dataQuality()) {
        <p class="meta" role="status">Cargando…</p>
      } @else if (store.dataQuality(); as dq) {
        <ef-liquidity-warnings [completeness]="dq.completeness" [structuralWarnings]="dq.structuralWarnings" [limitations]="dq.limitations" [unassigned]="dq.unassigned" [showLink]="false" />
        <p class="meta" data-testid="dq-cutoff">{{ dq.cutoffDate ? 'Corte (primera apertura): cierre del ' + (dq.cutoffDate | dateEs) + '.' : 'Aún no hay saldos de apertura registrados.' }}</p>

        <section class="panel stack" aria-labelledby="dq-unassigned-title" data-testid="dq-unassigned">
          <h2 id="dq-unassigned-title">Movimientos sin cuenta asignada</h2>
          @if (dq.unassignedMovements.length === 0) {
            <p class="meta" data-testid="dq-unassigned-empty">No hay movimientos sin cuenta asignada posteriores al corte.</p>
          } @else {
            <div class="table-wrap">
              <table>
                <thead><tr><th scope="col">Fecha</th><th scope="col">Origen</th><th scope="col">Descripción</th><th scope="col">Medio de pago</th><th scope="col" class="num">Importe</th></tr></thead>
                <tbody>
                  @for (m of dq.unassignedMovements; track $index) {
                    <tr>
                      <td>{{ m.date }}</td>
                      <td>{{ source(m.sourceType) }}{{ m.domain === 'CARD' ? ' (tarjeta)' : '' }}</td>
                      <td>{{ m.description || 'Sin información' }}</td>
                      <td>{{ methodName(m.paymentMethodId) }}</td>
                      <td class="num" [class.neg]="m.signedAmount < 0">{{ money(m.signedAmount) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>

        <section class="panel stack" aria-labelledby="dq-unlinked-title" data-testid="dq-unlinked">
          <h2 id="dq-unlinked-title">Medios de pago sin vincular</h2>
          @if (dq.unlinkedPaymentMethods.length === 0) {
            <p class="meta">Todos los medios de pago activos están vinculados a una cuenta financiera.</p>
          } @else {
            <ul>
              @for (m of dq.unlinkedPaymentMethods; track m.paymentMethodId) { <li>{{ m.name }} ({{ type(m.type) }})</li> }
            </ul>
            <p class="hint">Vincularlos rige desde hoy: los movimientos anteriores seguirán sin asignar.</p>
            <a [routerLink]="['../accounts']" data-testid="dq-link-methods">Ir a vínculos de medios de pago</a>
          }
        </section>

        <section class="panel stack" aria-labelledby="dq-incomes-title" data-testid="dq-incomes">
          <h2 id="dq-incomes-title">Ingresos sin cuenta destino</h2>
          @if (dq.incomesWithoutDestination.count === 0) {
            <p class="meta">No hay ingresos sin destino posteriores al corte.</p>
          } @else {
            <p>{{ dq.incomesWithoutDestination.count }} ingresos por {{ money(dq.incomesWithoutDestination.amount) }} posteriores al corte no tienen cuenta destino.</p>
            <p class="hint">Asigna la cuenta destino al crear o editar cada ingreso. Los ingresos anteriores al saldo de apertura no se pueden asignar.</p>
          }
        </section>

        <section class="panel stack" aria-labelledby="dq-withdrawals-title" data-testid="dq-withdrawals">
          <h2 id="dq-withdrawals-title">Posibles retiros registrados como gasto</h2>
          @if (dq.possibleWithdrawalsRegisteredAsExpense.length === 0) {
            <p class="meta">No se detectaron posibles retiros.</p>
          } @else {
            <p class="notice" role="note">Pista informativa: estos gastos podrían ser retiros a efectivo. Si además registras la transferencia, el dinero se descontaría dos veces. No se convierten ni se modifican.</p>
            <div class="table-wrap">
              <table>
                <thead><tr><th scope="col">Fecha</th><th scope="col">Descripción</th><th scope="col">Medio de pago</th><th scope="col" class="num">Importe</th></tr></thead>
                <tbody>
                  @for (w of dq.possibleWithdrawalsRegisteredAsExpense; track w.expenseId) {
                    <tr><td>{{ w.date }}</td><td>{{ w.description || 'Sin información' }}</td><td>{{ methodName(w.paymentMethodId) }}</td><td class="num">{{ money(w.amount) }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      }
    </section>
  `
})
export class DataQualityComponent {
  protected readonly store = inject(LiquidityStore);
  private readonly accountStore = inject(AccountStore);

  readonly today = todayBogota();
  readonly asOf = signal(this.today);
  readonly errorText = computed(() => {
    const error = this.store.loadError();

    return error ? liquidityErrorMessage(error) : null;
  });

  protected readonly money = copText;
  protected readonly source = sourceTypeLabel;
  protected readonly type = (value: string) => enumLabel(value);

  constructor() {
    effect(() => {
      const id = this.accountStore.selectedAccountId();
      if (id) {
        untracked(() => {
          this.store.loadPaymentMethods(id).pipe(take(1)).subscribe({ error: () => undefined });
          this.load();
        });
      }
    });
  }

  methodName(id: number | null): string {
    return id == null ? 'Sin información' : (this.store.paymentMethods().find((method) => method.id === id)?.name ?? `Medio #${id}`);
  }

  load(): void {
    const id = this.accountStore.selectedAccountId();
    if (id) {
      this.store.loadDataQuality(id, this.asOf() || null).pipe(take(1)).subscribe({ error: () => undefined });
    }
  }
}
