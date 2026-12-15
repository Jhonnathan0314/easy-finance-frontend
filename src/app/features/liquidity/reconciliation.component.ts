import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { take } from 'rxjs';

import { limitationText } from '../../core/financial-flows/financial-flows.utils';
import { LiquidityApiService } from '../../core/liquidity/liquidity-api.service';
import { isPreviewStale, liquidityErrorMessage, liquidityMessage } from '../../core/liquidity/liquidity-errors';
import { LiquidityWarning, ReconciliationCause, ReconciliationPreviewView, ReconciliationView } from '../../core/liquidity/liquidity.models';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { CAUSE_OPTIONS, IdempotencyKeyHolder, causeLabel, copText, reconciliationStatusLabel, todayBogota } from '../../core/liquidity/liquidity.utils';
import { LIQUIDITY_STYLES } from './liquidity-styles';
import { LiquidityWarningsComponent } from './liquidity-warnings.component';
import { DateEsPipe } from '../../shared/format/format.pipes';

/**
 * EF-08: asistente de conciliación (saldo declarado vs calculado). Pasos: vista previa -> registrar (planHash + idempotencyKey)
 * -> explicar -> anular. NUNCA genera ajustes automáticos: cualquier corrección es manual y se vuelve a conciliar.
 */
@Component({
  selector: 'ef-reconciliation',
  standalone: true,
  imports: [DateEsPipe, ReactiveFormsModule, LiquidityWarningsComponent],
  styles: [LIQUIDITY_STYLES],
  template: `
    <section class="panel stack" aria-labelledby="rec-title" data-testid="reconciliation">
      <h2 id="rec-title">Conciliación</h2>
      <p class="info" role="note" data-testid="recon-no-adjust">
        Compara el saldo que muestra tu banco o tu efectivo con el saldo calculado. <strong>No se generan ajustes automáticos</strong>:
        si hay diferencia, la explicas con una causa y una nota; cualquier corrección la haces tú con un movimiento real y vuelves a conciliar.
      </p>

      @if (store.canWrite()) {
        <ol class="stack" style="list-style: none; padding: 0; margin: 0">
          <li>
            <form [formGroup]="form" (ngSubmit)="preview()" class="ef-form" data-testid="recon-form" aria-label="Paso 1: vista previa de la conciliación">
              <h3 class="wide">Paso 1. Vista previa</h3>
              <label class="field"><span>Fecha (cierre del día)</span><input type="date" formControlName="asOfDate" [max]="today" data-testid="recon-date"></label>
              <label class="field"><span>Saldo declarado (COP)</span><input type="number" step="0.01" formControlName="declaredBalance" data-testid="recon-declared"></label>
              <div class="ef-form-actions"><button type="submit" class="button btn-info" data-testid="recon-preview" [disabled]="form.invalid || working()">Calcular diferencia</button></div>
            </form>
          </li>

          @if (error(); as text) { <li><p class="form-error" role="alert" data-testid="recon-error">{{ text }}</p></li> }

          @if (previewResult(); as p) {
            <li class="stack" data-testid="recon-preview-result" aria-label="Resultado de la vista previa">
              <h3>Paso 2. Revisar y registrar</h3>
              <dl class="summary">
                <div class="figure"><dt>Saldo declarado</dt><dd>{{ money(p.declaredBalance) }}</dd></div>
                <div class="figure"><dt>Saldo calculado</dt><dd data-testid="recon-computed">{{ money(p.computedBalance) }}</dd></div>
                <div class="figure"><dt>Diferencia (declarado − calculado)</dt><dd data-testid="recon-difference" [class.neg]="p.difference !== 0">{{ money(p.difference) }}</dd><small>{{ statusText(p.status) }}</small></div>
                <div class="figure"><dt>Movimientos sin cuenta (aparte)</dt><dd data-testid="recon-unassigned">{{ money(p.unassignedAmount) }}</dd><small>{{ p.unassignedCount }} movimientos, no incluidos en el calculado</small></div>
                <div class="figure"><dt>Diferencia tras sin asignar</dt><dd data-testid="recon-difference-after">{{ money(p.differenceAfterUnassigned) }}</dd></div>
              </dl>
              <ef-liquidity-warnings
                [completeness]="p.completeness"
                [structuralWarnings]="p.structuralWarnings"
                [dataWarnings]="p.dataWarnings"
                [unassigned]="{ count: p.unassignedCount, amount: p.unassignedAmount }"
                [limitations]="p.limitations" />
              <div class="actions">
                <button type="button" class="button btn-success" data-testid="recon-register" [disabled]="working()" (click)="register()" [attr.aria-busy]="working() ? 'true' : null">{{ working() ? 'Registrando…' : 'Registrar conciliación' }}</button>
              </div>
            </li>
          }

          @if (lastResult(); as r) {
            <li class="success" role="status" data-testid="recon-registered">
              {{ r.replayed ? 'Esta conciliación ya estaba registrada (reintento seguro): no se duplicó.' : 'Conciliación registrada.' }}
              Estado: {{ statusText(r.status) }}.
              @if (r.status === 'DIFFERENCE_OPEN') { Explica la diferencia en el historial. }
            </li>
          }
        </ol>
      } @else {
        <p class="hint" data-testid="recon-readonly">Solo el administrador puede conciliar. Aquí puedes consultar el historial.</p>
      }

      <h3>Historial</h3>
      @if (history().length === 0) {
        <p class="meta" data-testid="recon-empty">Aún no hay conciliaciones registradas para esta cuenta.</p>
      } @else {
        <ul class="stack" style="list-style: none; padding: 0; margin: 0" data-testid="recon-history">
          @for (item of history(); track item.id) {
            <li class="figure stack" [attr.data-testid]="'recon-item-' + item.id">
              <div class="actions">
                <strong>{{ item.asOfDate | dateEs }}</strong>
                <span class="badge" [class.ok]="item.status === 'MATCHED'" [class.warn]="item.status === 'DIFFERENCE_OPEN'" [class.muted]="item.status === 'CANCELLED'" [attr.data-testid]="'recon-status-' + item.id">{{ statusText(item.status) }}</span>
                @if (item.stale) { <span class="badge bad" [attr.data-testid]="'recon-stale-' + item.id" title="Los movimientos o la apertura cambiaron después de conciliar">Obsoleta</span> }
              </div>
              <p class="meta">Declarado {{ money(item.declaredBalance) }} · calculado {{ money(item.computedBalance) }} · diferencia {{ money(item.difference) }} · tras sin asignar {{ money(item.differenceAfterUnassigned) }}</p>
              @if (item.stale) { <p class="notice" role="note">Obsoleta: cambiaron movimientos desde esta conciliación, por lo que su saldo calculado ya no coincide. Concilia de nuevo.</p> }
              @if (item.causeCode) { <p class="meta">Causa: {{ cause(item.causeCode) }}{{ item.note ? ' — ' + item.note : '' }}</p> }
              @if (item.completeness === 'PARTIAL_EF09_PENDING') { <p class="hint" data-testid="recon-legacy-partial">Conciliación registrada con cobertura parcial (anterior a la integración de préstamos y cobros).</p> }
              @else if (item.completeness === 'PARTIAL') {
                <p class="hint" data-testid="recon-partial">Cobertura parcial al conciliar. {{ limitationTexts(item.limitations) }}</p>
              }
              @if (item.unassignedCount > 0) { <p class="hint">{{ item.unassignedCount }} movimientos sin cuenta asignada por {{ money(abs(item.unassignedAmount)) }} no incluidos.</p> }
              @if (store.canWrite() && item.status !== 'CANCELLED') {
                <div class="actions">
                  @if (item.status === 'DIFFERENCE_OPEN') {
                    <button type="button" class="button secondary" [attr.data-testid]="'recon-explain-' + item.id" (click)="startExplain(item)">Explicar diferencia</button>
                  }
                  <button type="button" class="button secondary" [attr.data-testid]="'recon-cancel-' + item.id" (click)="startCancel(item)">Anular</button>
                </div>
              }
              @if (explaining()?.id === item.id) {
                <form [formGroup]="explainForm" (ngSubmit)="explain()" class="ef-form" [attr.data-testid]="'recon-explain-form-' + item.id" aria-label="Explicar diferencia">
                  <label class="field"><span>Causa</span>
                    <select formControlName="cause" data-testid="recon-cause">
                      @for (option of causes; track option) { <option [value]="option">{{ cause(option) }}</option> }
                    </select>
                  </label>
                  <label class="field wide"><span>Nota (obligatoria)</span><input type="text" formControlName="note" maxlength="1000" data-testid="recon-note"></label>
                  @if (explainForm.controls.cause.value === 'UNREGISTERED_MOVEMENT') { <p class="info wide">Registra el movimiento faltante (gasto, ingreso o transferencia) y concilia de nuevo. No se crea ningún ajuste.</p> }
                  @if (itemError(); as text) { <p class="form-error wide" role="alert" data-testid="recon-item-error">{{ text }}</p> }
                  <div class="ef-form-actions">
                    <button type="submit" class="button btn-success" data-testid="recon-explain-save" [disabled]="explainForm.invalid || working()">Guardar explicación</button>
                    <button type="button" class="btn-danger" (click)="explaining.set(null)">Cancelar</button>
                  </div>
                </form>
              }
              @if (cancelling()?.id === item.id) {
                <form [formGroup]="cancelForm" (ngSubmit)="cancel()" class="ef-form" [attr.data-testid]="'recon-cancel-form-' + item.id" aria-label="Anular conciliación">
                  <label class="field wide"><span>Motivo (opcional)</span><input type="text" formControlName="reason" maxlength="500" data-testid="recon-cancel-reason"></label>
                  @if (itemError(); as text) { <p class="form-error wide" role="alert" data-testid="recon-item-error">{{ text }}</p> }
                  <div class="ef-form-actions">
                    <button type="submit" class="btn-danger" data-testid="recon-cancel-confirm" [disabled]="working()">Confirmar anulación</button>
                    <button type="button" class="button secondary" (click)="cancelling.set(null)">Volver</button>
                  </div>
                </form>
              }
            </li>
          }
        </ul>
      }
    </section>
  `
})
export class ReconciliationComponent {
  private readonly api = inject(LiquidityApiService);
  protected readonly store = inject(LiquidityStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new IdempotencyKeyHolder();

  readonly accountId = input.required<number>();
  readonly financialAccountId = input.required<number>();
  readonly refreshKey = input(0);
  readonly changed = output<void>();

  readonly today = todayBogota();
  readonly causes = CAUSE_OPTIONS;
  readonly previewResult = signal<ReconciliationPreviewView | null>(null);
  readonly lastResult = signal<ReconciliationView | null>(null);
  readonly history = signal<ReconciliationView[]>([]);
  readonly explaining = signal<ReconciliationView | null>(null);
  readonly cancelling = signal<ReconciliationView | null>(null);
  readonly working = signal(false);
  readonly error = signal<string | null>(null);
  readonly itemError = signal<string | null>(null);
  readonly hasPreview = computed(() => this.previewResult() !== null);

  readonly form = new FormGroup({
    asOfDate: new FormControl(this.today, { nonNullable: true, validators: [Validators.required] }),
    declaredBalance: new FormControl<number | null>(null, { validators: [Validators.required] })
  });
  readonly explainForm = new FormGroup({
    cause: new FormControl<ReconciliationCause>('UNREGISTERED_MOVEMENT', { nonNullable: true }),
    note: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(1000)] })
  });
  readonly cancelForm = new FormGroup({ reason: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }) });

  protected readonly money = copText;
  protected readonly cause = causeLabel;
  protected readonly statusText = reconciliationStatusLabel;

  constructor() {
    effect(() => {
      this.accountId();
      this.financialAccountId();
      this.refreshKey();
      untracked(() => this.loadHistory());
    });
    // Cambiar fecha o saldo invalida la vista previa y abre un intento nuevo (clave nueva).
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.working()) {
        this.previewResult.set(null);
        this.lastResult.set(null);
        this.key.renew();
      }
    });
  }

  get idempotencyKey(): string {
    return this.key.current;
  }

  limitationTexts(items: LiquidityWarning[]): string {
    return items.map((item) => limitationText(item)).join(' ');
  }

  abs(value: number): number {
    return Math.abs(value);
  }

  preview(): void {
    if (this.form.invalid || this.working()) {
      return;
    }
    const raw = this.form.getRawValue();
    if (raw.asOfDate > this.today) {
      this.error.set(liquidityMessage('RECONCILIATION_DATE_IN_FUTURE'));
      return;
    }
    this.error.set(null);
    this.working.set(true);
    this.api.previewReconciliation(this.accountId(), this.financialAccountId(), { asOfDate: raw.asOfDate, declaredBalance: Number(raw.declaredBalance) }).pipe(take(1)).subscribe({
      next: (result) => {
        this.working.set(false);
        this.previewResult.set(result);
        this.lastResult.set(null);
      },
      error: (error: unknown) => {
        this.working.set(false);
        this.previewResult.set(null);
        this.error.set(liquidityErrorMessage(error));
      }
    });
  }

  register(): void {
    const preview = this.previewResult();
    if (!preview || this.working()) {
      return;
    }
    this.error.set(null);
    this.working.set(true);
    this.api
      .createReconciliation(this.accountId(), this.financialAccountId(), {
        asOfDate: preview.asOfDate,
        declaredBalance: preview.declaredBalance,
        idempotencyKey: this.key.current,
        planHash: preview.planHash
      })
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.working.set(false);
          this.lastResult.set(result);
          this.previewResult.set(null);
          this.key.renew();
          this.loadHistory();
          this.changed.emit();
        },
        error: (error: unknown) => {
          this.working.set(false);
          if (isPreviewStale(error)) {
            // Los movimientos cambiaron: la vista previa ya no sirve. Se descarta y se pide recalcular (clave nueva).
            this.previewResult.set(null);
            this.key.renew();
          }
          this.error.set(liquidityErrorMessage(error));
        }
      });
  }

  startExplain(item: ReconciliationView): void {
    this.cancelling.set(null);
    this.itemError.set(null);
    this.explainForm.reset({ cause: 'UNREGISTERED_MOVEMENT', note: '' });
    this.explaining.set(item);
  }

  startCancel(item: ReconciliationView): void {
    this.explaining.set(null);
    this.itemError.set(null);
    this.cancelForm.reset({ reason: '' });
    this.cancelling.set(item);
  }

  explain(): void {
    const item = this.explaining();
    if (!item || this.explainForm.invalid || this.working()) {
      return;
    }
    const raw = this.explainForm.getRawValue();
    this.working.set(true);
    this.itemError.set(null);
    this.api.explainReconciliation(this.accountId(), this.financialAccountId(), item.id, raw.cause, raw.note.trim()).pipe(take(1)).subscribe({
      next: () => {
        this.working.set(false);
        this.explaining.set(null);
        this.loadHistory();
      },
      error: (error: unknown) => {
        this.working.set(false);
        this.itemError.set(liquidityErrorMessage(error));
      }
    });
  }

  cancel(): void {
    const item = this.cancelling();
    if (!item || this.working()) {
      return;
    }
    this.working.set(true);
    this.itemError.set(null);
    this.api.cancelReconciliation(this.accountId(), this.financialAccountId(), item.id, this.cancelForm.getRawValue().reason.trim() || null).pipe(take(1)).subscribe({
      next: () => {
        this.working.set(false);
        this.cancelling.set(null);
        this.loadHistory();
      },
      error: (error: unknown) => {
        this.working.set(false);
        this.itemError.set(liquidityErrorMessage(error));
      }
    });
  }

  private loadHistory(): void {
    this.api.listReconciliations(this.accountId(), this.financialAccountId()).pipe(take(1)).subscribe({
      next: (list) => this.history.set(list),
      error: (error: unknown) => {
        this.history.set([]);
        this.error.set(liquidityErrorMessage(error));
      }
    });
  }
}
