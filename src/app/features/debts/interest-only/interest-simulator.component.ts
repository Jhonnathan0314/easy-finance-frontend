import { CurrencyPipe } from '@angular/common';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { DebtsStore } from '../../../core/debts/debts.store';
import { DebtResponseDto, InterestProjectionResponse } from '../../../shared/models';
import { formatPercent, interestOnlyErrorMessage } from './interest-only.utils';


/** EF-05: simulador «¿Y si abono…?». Solo lectura: nunca registra pagos ni cambia el saldo. */
@Component({
  selector: 'ef-interest-simulator',
  standalone: true,
  imports: [CurrencyPipe, ReactiveFormsModule],
  styles: `
    :host { display: block; }
    .sim { display: grid; gap: 0.75rem; border: 1px solid var(--color-border); border-radius: 8px; padding: 0.85rem; background: var(--color-bg); }
    .sim h3, .sim p { margin: 0; }
    .sim-row { display: flex; flex-wrap: wrap; align-items: end; gap: 0.75rem; }
    .sim-row .field { flex: 1 1 12rem; min-width: 0; }
    .hint, .sim-note { color: var(--color-text-secondary); font-size: 0.85rem; }
    .form-error { color: var(--color-error-text); }
    .sim-result { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: 0.6rem; margin: 0; }
    .sim-result div { border: 1px solid var(--color-border); border-radius: 8px; padding: 0.6rem 0.75rem; background: var(--color-bg-panel); min-width: 0; }
    .sim-result dt { color: var(--color-text-secondary); font-size: 0.8rem; }
    .sim-result dd { margin: 0; font-weight: 700; color: var(--color-text); overflow-wrap: anywhere; }
    .sim-result .saving dd { color: var(--color-success-text); }
  `,
  template: `
    <section class="sim" aria-labelledby="sim-title">
      <h3 id="sim-title">¿Y si abono…?</h3>
      <p id="sim-hint" class="hint">Simulación de solo lectura: no registra ningún pago ni cambia el saldo. El interés se calcula sobre el capital pendiente.</p>
      <form class="sim-row" [attr.aria-busy]="loading()" (submit)="$event.preventDefault(); simulate()" (keydown.escape)="reset()">
        <label class="field">
          <span>Abono extra a capital</span>
          <input type="number" min="0.01" step="0.01" [formControl]="extra" inputmode="decimal" aria-describedby="sim-hint">
        </label>
        <button class="button btn-info" type="submit" [disabled]="loading()">{{ loading() ? 'Simulando…' : 'Simular' }}</button>
      </form>
      @if (error(); as message) {
        <p class="form-error" role="alert">{{ message }}</p>
      }
      @if (result(); as r) {
        <dl class="sim-result" aria-label="Resultado de la simulación" aria-live="polite">
          <div><dt>Saldo actual</dt><dd>{{ r.currentBalance | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
          <div><dt>Interés mensual actual</dt><dd>{{ r.expectedInterest | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
          @if (r.balanceAfter !== null && r.balanceAfter !== undefined) {
            <div><dt>Saldo resultante</dt><dd>{{ r.balanceAfter | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
            <div><dt>Interés mensual resultante</dt><dd>{{ r.expectedInterestAfter | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
            <div class="saving"><dt>Ahorro mensual</dt><dd>{{ r.monthlySaving | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
          }
        </dl>
        <p class="sim-note">Tasa mensual {{ rateText(r) }}. Estimación informativa; no se registró ningún movimiento.</p>
      }
    </section>
  `
})
export class InterestSimulatorComponent {
  private readonly store = inject(DebtsStore);

  readonly accountId = input.required<number>();
  readonly debt = input.required<DebtResponseDto>();

  readonly extra = new FormControl<number | null>(null);
  readonly result = signal<InterestProjectionResponse | null>(null);
  readonly error = signal<string | null>(null);
  readonly loading = signal(false);

  constructor() {
    // Cambiar de deuda (o de saldo) descarta una simulación anterior.
    effect(() => {
      const current = this.debt();
      void current.id;
      void current.remainingAmount;
      untracked(() => {
        this.result.set(null);
        this.error.set(null);
      });
    });
  }

  /** Escape limpia el resultado y el error de la simulación (no hay nada que guardar). */
  reset(): void {
    this.result.set(null);
    this.error.set(null);
  }

  rateText(result: InterestProjectionResponse): string {
    return formatPercent(result.periodicInterestRate);
  }

  simulate(): void {
    const value = Number(this.extra.value);
    const balance = this.debt().remainingAmount;
    this.result.set(null);

    if (!Number.isFinite(value) || value <= 0) {
      this.error.set('Ingresa un abono mayor a cero.');
      return;
    }

    if (Math.round(value * 100) > Math.round(balance * 100)) {
      this.error.set('El abono no puede superar el saldo pendiente.');
      return;
    }

    this.error.set(null);
    this.loading.set(true);
    this.store
      .getInterestProjection(this.accountId(), this.debt().id, value)
      .pipe(take(1))
      .subscribe({
        next: (projection) => {
          this.result.set(projection);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.error.set(interestOnlyErrorMessage(error, 'No se pudo simular el abono. Revisa el valor e inténtalo de nuevo.'));
          this.loading.set(false);
        }
      });
  }
}
