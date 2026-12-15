import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { forkJoin, of, catchError, take } from 'rxjs';

import { CardsApiService } from '../../core/cards/cards-api.service';
import { cardErrorMessage } from '../../core/cards/cards-errors';
import { CardReconciliationView, ComponentComparison, StatementComparisonView } from '../../core/cards/cards.models';
import { CARD_CAUSE_OPTIONS, IdempotencyKeyHolder, amountText, cardCauseLabel, componentLabel, isCopAmountText } from '../../core/cards/cards.utils';
import { CARD_CAUSE_LABELS } from '../../shared/labels/domains/cards.labels';
import { BasisBadgeComponent } from './card-shared.component';
import { LIQUIDITY_STYLES } from '../liquidity/liquidity-styles';
import { LiquidityWarningsComponent } from '../liquidity/liquidity-warnings.component';

/**
 * EF-11: conciliación de un extracto. Compara, componente a componente, lo declarado por el banco con lo calculado. Explica la diferencia con una causa de
 * lista cerrada y una nota; NUNCA crea ni modifica gastos, pagos o ajustes. Una conciliación obsoleta (`stale`) se rehace con la comparación actual.
 */
@Component({
  selector: 'ef-card-comparison',
  standalone: true,
  imports: [ReactiveFormsModule, BasisBadgeComponent, LiquidityWarningsComponent],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="cmp-title" data-testid="card-comparison">
      <h2 id="cmp-title">Conciliación del extracto #{{ statementId() }}</h2>
      <p class="info" role="note" data-testid="cmp-no-adjust">Conciliar compara lo declarado con lo calculado y registra la causa de la diferencia. <strong>No cambia datos</strong>: no crea gastos, pagos ni ajustes. Si falta un movimiento, regístralo aparte en Movimientos de tarjeta y concilia de nuevo.</p>
      @if (loadError(); as text) {
        <p class="error" role="alert" data-testid="cmp-error">{{ text }}</p>
      } @else if (comparison(); as c) {
        <div class="table-wrap">
          <table data-testid="cmp-table">
            <caption class="sr-only">Comparación entre lo declarado y lo calculado por componente</caption>
            <thead><tr><th scope="col">Componente</th><th scope="col" class="num">Declarado</th><th scope="col" class="num">Calculado</th><th scope="col" class="num">Diferencia</th></tr></thead>
            <tbody>
              @for (row of c.components; track row.component) {
                <tr [attr.data-testid]="'cmp-row-' + row.component">
                  <th scope="row">{{ label(row.component) }}</th>
                  <td class="num">{{ amount(row.declared) }} <ef-basis [basis]="row.declaredBasis" /></td>
                  <td class="num">{{ amount(row.calculated) }} <ef-basis [basis]="row.calculatedBasis" /></td>
                  <td class="num" [class.neg]="(row.difference ?? 0) !== 0" data-testid="cmp-difference">{{ row.difference != null ? amount(row.difference) : 'No comparable' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p data-testid="cmp-total-difference">Diferencia total: <strong>{{ c.totalDifference != null ? amount(c.totalDifference) : 'No comparable' }}</strong></p>
        <ef-liquidity-warnings [completeness]="c.completeness" [limitations]="c.limitations ?? []" [dataWarnings]="c.dataWarnings ?? []" [showLink]="false" />

        @if (!c.reconcilable) {
          <p class="notice" data-testid="cmp-not-reconcilable">Este extracto no se puede conciliar (anterior a la apertura, anulado o sin apertura de la tarjeta). Se consulta solo como declarado.</p>
        } @else if (canWrite()) {
          <form [formGroup]="form" (ngSubmit)="submit()" class="stack" data-testid="cmp-form" aria-label="Registrar conciliación del extracto">
            <h3>Explicar diferencias</h3>
            @if (differing().length === 0) { <p class="success" data-testid="cmp-matched">Todos los componentes comparables cuadran.</p> }
            <div formArrayName="causes" class="stack">
              @for (row of differing(); track row.component; let i = $index) {
                <fieldset [formGroupName]="i" [attr.data-testid]="'cmp-cause-' + row.component">
                  <legend>{{ label(row.component) }}: diferencia {{ amount(row.difference) }}</legend>
                  <div class="ef-form">
                    <label class="field"><span>Causa</span>
                      <select formControlName="causeCode" [attr.data-testid]="'cmp-cause-code-' + row.component">
                        <option value="">Sin explicar</option>
                        @for (cause of causeOptions; track cause) { <option [value]="cause">{{ causeLabels[cause] }}</option> }
                      </select>
                    </label>
                    <label class="field"><span>Importe explicado (COP)</span><input type="number" step="0.01" min="0" formControlName="explainedAmount" [attr.data-testid]="'cmp-explained-' + row.component"></label>
                    <label class="field wide"><span>Nota (opcional)</span><input type="text" maxlength="500" formControlName="note"></label>
                  </div>
                </fieldset>
              }
            </div>
            <label class="field"><span>Nota general (opcional)</span><input type="text" maxlength="500" formControlName="note" data-testid="cmp-note"></label>
            @if (error(); as text) { <p class="form-error" role="alert" data-testid="cmp-form-error">{{ text }}</p> }
            @if (message(); as text) { <p class="success" role="status" data-testid="cmp-success">{{ text }}</p> }
            <div class="ef-form-actions"><button class="button btn-success" type="submit" data-testid="cmp-save" [disabled]="saving()" [attr.aria-busy]="saving() ? 'true' : null">{{ saving() ? 'Guardando…' : 'Registrar conciliación' }}</button></div>
          </form>
        } @else {
          <p class="hint" data-testid="cmp-readonly">Solo el administrador o el titular de la tarjeta pueden registrar conciliaciones.</p>
        }
      } @else {
        <p class="meta" role="status">Cargando comparación…</p>
      }

      @if (reconciliations().length) {
        <h3>Conciliaciones registradas</h3>
        <ul data-testid="cmp-history">
          @for (r of reconciliations(); track r.id) {
            <li [attr.data-testid]="'recon-' + r.id">
              #{{ r.id }} · diferencia {{ amount(r.totalDifference) }} · explicado {{ amount(r.explainedAmount) }} · sin explicar {{ amount(r.unexplained) }}
              @for (cause of r.causes ?? []; track $index) { <span class="badge muted">{{ label(cause.component) }}: {{ causeText(cause.causeCode) }}</span> }
              @if (r.stale) {
                <p class="notice" role="alert" [attr.data-testid]="'recon-stale-' + r.id">Esta conciliación está obsoleta: los movimientos de la tarjeta cambiaron después de registrarla.
                  @if (canWrite() && comparison()?.reconcilable) { <button type="button" class="button btn-info" data-testid="recon-redo" (click)="redo()">Reconciliar con los datos actuales</button> }
                </p>
              }
            </li>
          }
        </ul>
      }
    </section>
  `
})
export class CardComparisonComponent {
  private readonly api = inject(CardsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();

  readonly accountId = input.required<number>();
  readonly financialAccountId = input.required<number>();
  readonly statementId = input.required<number>();
  readonly canWrite = input(false);

  readonly comparison = signal<StatementComparisonView | null>(null);
  readonly reconciliations = signal<CardReconciliationView[]>([]);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly causeOptions = CARD_CAUSE_OPTIONS;
  protected readonly causeLabels = CARD_CAUSE_LABELS;
  protected readonly amount = amountText;
  protected readonly label = componentLabel;
  protected readonly causeText = cardCauseLabel;

  readonly differing = computed<ComponentComparison[]>(() => (this.comparison()?.components ?? []).filter((row) => row.difference != null && row.difference !== 0));
  readonly form = new FormGroup({ causes: new FormArray<FormGroup>([]), note: new FormControl('', { nonNullable: true }) });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.saving()) {
        this.key.renew();
      }
    });
    effect(() => {
      const account = this.accountId();
      const card = this.financialAccountId();
      const statement = this.statementId();
      untracked(() => this.load(account, card, statement));
    });
  }

  get idempotencyKey(): string {
    return this.key.current;
  }

  load(accountId: number, faId: number, statementId: number): void {
    this.loadError.set(null);
    forkJoin([this.api.comparison(accountId, faId, statementId), this.api.listReconciliations(accountId, faId, statementId).pipe(catchError(() => of([] as CardReconciliationView[])))])
      .pipe(take(1))
      .subscribe({
        next: ([comparison, list]) => {
          this.comparison.set(comparison);
          this.reconciliations.set(list);
          this.rebuild(comparison);
        },
        error: (error: unknown) => {
          this.comparison.set(null);
          this.loadError.set(cardErrorMessage(error));
        }
      });
  }

  redo(): void {
    this.message.set(null);
    this.load(this.accountId(), this.financialAccountId(), this.statementId());
  }

  private rebuild(comparison: StatementComparisonView): void {
    const causes = this.form.controls.causes;
    causes.clear({ emitEvent: false });
    for (const row of comparison.components.filter((r) => r.difference != null && r.difference !== 0)) {
      causes.push(new FormGroup({ component: new FormControl(row.component, { nonNullable: true }), causeCode: new FormControl('', { nonNullable: true }), explainedAmount: new FormControl<number | null>(null), note: new FormControl('', { nonNullable: true }) }), { emitEvent: false });
    }
  }

  submit(): void {
    if (this.saving()) {
      return;
    }
    this.error.set(null);
    this.message.set(null);
    const chosen = this.form.controls.causes.getRawValue().filter((c) => c['causeCode']);
    const comparison = this.comparison();

    for (const cause of chosen) {
      const row = comparison?.components.find((r) => r.component === cause['component']);
      const explained = cause['explainedAmount'];
      if (explained != null && explained !== '' && !isCopAmountText(explained)) {
        this.error.set('El importe explicado debe ser de 0 o más con máximo 2 decimales.');
        return;
      }
      if (explained != null && explained !== '' && row?.difference != null && Number(explained) > Math.abs(row.difference)) {
        this.error.set('El importe explicado no puede superar la diferencia del componente.');
        return;
      }
    }
    this.saving.set(true);
    this.api
      .reconcile(this.accountId(), this.financialAccountId(), this.statementId(), {
        causes: chosen.map((c) => ({ component: c['component'], causeCode: c['causeCode'], explainedAmount: c['explainedAmount'] === '' ? null : c['explainedAmount'], note: (c['note'] as string)?.trim() || null })),
        note: this.form.controls.note.value.trim() || null,
        idempotencyKey: this.key.current
      })
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.saving.set(false);
          this.message.set(result.replayed ? 'Esta conciliación ya estaba registrada (reintento seguro).' : 'Conciliación registrada. No se creó ni modificó ningún dato.');
          this.key.renew();
          this.load(this.accountId(), this.financialAccountId(), this.statementId());
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(cardErrorMessage(error));
        }
      });
  }
}
