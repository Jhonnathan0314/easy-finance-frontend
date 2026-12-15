import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { take } from 'rxjs';

import { PERIOD_ERROR_MESSAGES, periodErrorCode, periodErrorMessage } from '../../../core/periods/period-errors';
import { formatDayMonth } from '../../../core/periods/period-dates';
import { PeriodStore } from '../../../core/periods/period.store';
import { formatLabelOnly, formatPeriodLabel, isValidCycleStartDay, startDayFor } from '../../../core/periods/period-resolver';
import { PeriodsApiService } from '../../../core/periods/periods-api.service';
import { AccountStore } from '../../../core/state/account.store';
import { MoneyPipe } from '../../../shared/format/format.pipes';
import { DialogService } from '../../../shared/dialog/dialog.service';
import { UniformPreviewDto } from '../../../shared/models';

/** Filas que se listan antes de «y N más»: la pantalla resume y el detalle completo vive en el backend. */
const LIST_LIMIT = 8;

/** Sección «Ciclo financiero» de los ajustes de la cuenta. Un solo día de inicio para todo el historial. Solo ADMIN edita; los miembros ven. */
@Component({
  selector: 'ef-period-config-panel',
  standalone: true,
  imports: [ReactiveFormsModule, MoneyPipe],
  styleUrl: './period-config-panel.component.scss',
  template: `
    <section class="panel period-config" aria-labelledby="period-config-title">
      <div class="pc-heading">
        <h2 id="period-config-title">Ciclo financiero</h2>
        <span class="pc-badge" [class.cycle]="periodStore.usesCycles()">
          {{ periodStore.usesCycles() ? 'Ciclo desde el día ' + currentStartDay() : 'Mes calendario' }}
        </span>
      </div>
      <p class="pc-help">
        Tu cuenta usa <strong>un único día de inicio</strong> para todo el historial: cada ciclo va desde ese día hasta el día anterior del mes siguiente y
        se nombra con el mes en que termina. Al cambiarlo, los presupuestos y las cuotas de deudas se reubican en los ciclos nuevos; no cambia ningún importe,
        gasto ni ingreso, y las asignaciones de ingresos que elegiste a mano se conservan.
      </p>

      @if (periodStore.loading() && !periodStore.config()) {
        <p>Cargando configuración...</p>
      } @else {
        <dl class="pc-summary">
          <div>
            <dt>Período actual</dt>
            <dd>{{ currentPeriodText() }}</dd>
          </div>
          <div>
            <dt>Día de inicio vigente</dt>
            <dd>{{ currentStartDay() === 1 ? '1 (mes calendario)' : currentStartDay() }}</dd>
          </div>
        </dl>

        @if (periodStore.pendingConfig(); as pending) {
          <div class="pc-pending" role="status">
            Hay una vigencia futura programada con el modelo anterior (día {{ pending.cycleStartDay }} desde
            {{ labelText(pending.effectiveYear, pending.effectiveMonth) }}). Al aplicar un día nuevo se reemplaza por el día único.
          </div>
        }

        @if (!canEdit()) {
          <p class="pc-readonly">Solo lectura. Necesitas rol administrador para cambiar el ciclo financiero.</p>
        } @else {
          <form class="ef-form pc-form" [formGroup]="form" (ngSubmit)="loadPreview()">
            <label class="field">
              <span>Nuevo día de inicio (1–28)</span>
              <input type="number" min="1" max="28" formControlName="cycleStartDay" aria-describedby="pc-day-help" [attr.aria-invalid]="form.invalid">
              <small id="pc-day-help">Con 1 el ciclo coincide con el mes calendario.</small>
            </label>
            <div class="ef-form-actions">
              <button class="button secondary" type="submit" [disabled]="previewLoading() || applying() || form.invalid">
                {{ previewLoading() ? 'Consultando...' : 'Ver efectos del cambio' }}
              </button>
            </div>
          </form>
          <p class="pc-help">Ver los efectos no modifica nada: primero revisas qué cambiaría y después confirmas.</p>
        }

        @if (formError(); as error) {
          <div class="pc-error" role="alert">{{ error }}</div>
        }
        @if (successMessage(); as success) {
          <div class="pc-success" role="status">{{ success }}</div>
        }

        @if (preview(); as p) {
          <section class="pc-effects" aria-labelledby="pc-effects-title" aria-live="polite">
            <h3 id="pc-effects-title">Efectos de usar el día {{ p.targetDay }}</h3>

            @if (p.alreadyApplied) {
              <p class="pc-readonly">La cuenta ya usa el día {{ p.targetDay }} en todo el historial: no hay nada que cambiar.</p>
            } @else {
              <ul class="pc-counts">
                <li><strong>{{ p.budgetChanges.length }}</strong> presupuestos cambian de fechas (conservan su mes y sus montos).</li>
                <li>
                  <strong>{{ p.impactMoves.length }}</strong> cuotas de deudas se reubican en otro período:
                  {{ movesByStatus('ACTIVE') }} activas, {{ movesByStatus('PAID') }} pagadas y {{ movesByStatus('CANCELLED') }} canceladas.
                </li>
                @if (p.normalizedImpacts) {
                  <li class="pc-note">
                    {{ p.normalizedImpacts }} de ellas están pagadas o canceladas y se reubican solo para que cada cuota quede en el ciclo que contiene su fecha de pago; sus importes y estados no cambian.
                  </li>
                }
                @if (p.budgetsToCreate.length) {
                  <li><strong>{{ p.budgetsToCreate.length }}</strong> presupuestos vacíos se crean para recibir cuotas: {{ p.budgetsToCreate.join(', ') }}.</li>
                }
                <li><strong>{{ p.explicitIncomeAssignments }}</strong> ingresos con período asignado a mano se conservan tal cual.</li>
                <li>
                  {{ p.cycleOccurrencesToRegenerate }} ocurrencias futuras de recurrencias por ciclo y {{ p.staleBudgetAlertsToRemove }} alertas de presupuesto
                  desactualizadas se regeneran con las fechas nuevas. Lo ya confirmado, omitido, pospuesto o resuelto no se toca.
                </li>
              </ul>

              @if (p.blockers.length) {
                <div class="pc-error" role="alert">
                  <strong>No se puede aplicar todavía:</strong>
                  <ul>
                    @for (blocker of p.blockers; track $index) {
                      <li>{{ blockerText(blocker.code) }}</li>
                    }
                  </ul>
                </div>
              }

              @if (p.budgetChanges.length) {
                <h4>Presupuestos que cambian de fechas</h4>
                <div class="pc-table-wrap">
                  <table class="pc-table">
                    <thead>
                      <tr><th>Presupuesto</th><th>Antes</th><th>Después</th></tr>
                    </thead>
                    <tbody>
                      @for (change of visibleChanges(); track change.budgetId) {
                        <tr>
                          <td>{{ labelText(change.year, change.month) }}</td>
                          <td>{{ rangeText(change.fromStart, change.fromEnd) }}</td>
                          <td>{{ rangeText(change.toStart, change.toEnd) }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                @if (p.budgetChanges.length > limit) {
                  <p class="pc-help">…y {{ p.budgetChanges.length - limit }} más.</p>
                }
              }

              @if (visibleExecution().length) {
                <h4>Gasto manual de cada presupuesto con las fechas nuevas</h4>
                <div class="pc-table-wrap">
                  <table class="pc-table">
                    <thead>
                      <tr><th>Presupuesto</th><th>Antes</th><th>Después</th></tr>
                    </thead>
                    <tbody>
                      @for (row of visibleExecution(); track row.year * 100 + row.month) {
                        <tr>
                          <td>{{ labelText(row.year, row.month) }}</td>
                          <td>{{ row.executedBefore | money }}</td>
                          <td>{{ row.executedAfter | money }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }

              @if (canEdit()) {
                <div class="pc-confirm">
                  <button class="button btn-success" type="button" (click)="confirmApply()" [disabled]="applying() || p.blockers.length > 0">
                    {{ applying() ? 'Aplicando...' : 'Aplicar el día ' + p.targetDay }}
                  </button>
                  <button class="button secondary" type="button" (click)="discardPreview()" [disabled]="applying()">Descartar</button>
                </div>
              }
            }
          </section>
        }
      }
    </section>
  `
})
export class PeriodConfigPanelComponent implements OnInit {
  protected readonly periodStore = inject(PeriodStore);
  private readonly accountStore = inject(AccountStore);
  private readonly periodsApi = inject(PeriodsApiService);
  private readonly dialogs = inject(DialogService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly limit = LIST_LIMIT;
  readonly previewLoading = signal(false);
  readonly applying = signal(false);
  readonly formError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly preview = signal<UniformPreviewDto | null>(null);

  readonly form = this.fb.group({
    cycleStartDay: [15, [Validators.required, Validators.min(1), Validators.max(28)]]
  });

  readonly canEdit = computed(() => {
    const account = this.accountStore.selectedAccount();
    return account?.currentUserRole === 'ACCOUNT_ADMIN' && account.status !== 'ARCHIVED';
  });

  readonly currentPeriodText = computed(() => formatPeriodLabel(this.periodStore.currentPeriod(), { alwaysRange: true }));
  readonly currentStartDay = computed(() => startDayFor(this.periodStore.labelForToday(), this.periodStore.entries()));
  readonly visibleChanges = computed(() => (this.preview()?.budgetChanges ?? []).slice(0, LIST_LIMIT));
  /** Solo los presupuestos donde el gasto manual cambia: lo demás no aporta a la decisión. */
  readonly visibleExecution = computed(() =>
    (this.preview()?.executionByLabel ?? []).filter((row) => row.executedBefore !== row.executedAfter).slice(0, LIST_LIMIT)
  );

  constructor() {
    // Cambiar el día invalida la vista previa mostrada: nunca se confirma un efecto que ya no corresponde al valor del campo.
    this.form.controls.cycleStartDay.valueChanges.subscribe(() => {
      if (!this.applying()) {
        this.preview.set(null);
        this.formError.set(null);
      }
    });
  }

  ngOnInit(): void {
    const accountId = this.accountStore.selectedAccountId();

    if (accountId) {
      this.periodStore.ensureLoaded(accountId).pipe(take(1)).subscribe();
    }
  }

  loadPreview(): void {
    const accountId = this.accountStore.selectedAccountId();
    const day = this.form.getRawValue().cycleStartDay;
    this.successMessage.set(null);

    if (!accountId || this.previewLoading() || this.applying()) {
      return;
    }

    if (this.form.invalid || !isValidCycleStartDay(day)) {
      this.formError.set(PERIOD_ERROR_MESSAGES['PERIOD_CONFIG_INVALID_DAY']);
      return;
    }

    this.formError.set(null);
    this.previewLoading.set(true);
    this.periodsApi
      .previewUniformCycle(accountId, day)
      .pipe(take(1))
      .subscribe({
        next: (preview) => {
          this.preview.set(preview);
          this.previewLoading.set(false);
        },
        error: (error: unknown) => {
          this.preview.set(null);
          this.previewLoading.set(false);
          this.formError.set(periodErrorMessage(periodErrorCode(error), 'No se pudieron consultar los efectos del cambio.'));
        }
      });
  }

  discardPreview(): void {
    this.preview.set(null);
    this.formError.set(null);
  }

  async confirmApply(): Promise<void> {
    const accountId = this.accountStore.selectedAccountId();
    const preview = this.preview();

    // Un envío a la vez: el botón se deshabilita, pero el guard cubre Enter/doble clic antes de que Angular repinte.
    if (!accountId || !preview || this.applying() || preview.blockers.length > 0 || preview.alreadyApplied) {
      return;
    }

    this.applying.set(true);
    const confirmed = await this.dialogs.confirm({
      title: `¿Aplicar el día ${preview.targetDay} a todo el historial?`,
      message:
        `Se reubicarán ${preview.budgetChanges.length} presupuestos y ${preview.impactMoves.length} cuotas de deudas. ` +
        'No cambia ningún importe ni se pierden asignaciones de ingresos. Si algo cambia en la cuenta mientras tanto, no se aplica nada y se te pedirá revisar de nuevo.',
      confirmLabel: 'Aplicar cambio',
      cancelLabel: 'Volver'
    });

    if (!confirmed || this.preview() !== preview) {
      this.applying.set(false);
      return;
    }

    this.formError.set(null);
    this.periodStore
      .applyUniformCycle(accountId, { cycleStartDay: preview.targetDay, previewHash: preview.previewHash })
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.applying.set(false);
          this.preview.set(null);
          this.successMessage.set(
            preview.targetDay === 1
              ? 'Listo: la cuenta volvió al mes calendario en todo el historial.'
              : `Listo: la cuenta usa el ciclo desde el día ${preview.targetDay} en todo el historial.`
          );
        },
        error: (error: unknown) => {
          this.applying.set(false);
          const code = periodErrorCode(error);

          if (code === 'PERIOD_PREVIEW_STALE' || code === 'PERIOD_UNIFORM_BLOCKED') {
            // La vista previa ya no es válida: se vuelve a consultar sola para que el usuario vea el estado actual y decida.
            this.preview.set(null);
            this.loadPreview();
          }

          this.formError.set(periodErrorMessage(code, 'No se pudo aplicar el ciclo financiero. No se modificó nada: puedes volver a intentarlo.'));
        }
      });
  }

  movesByStatus(status: string): number {
    return (this.preview()?.impactMoves ?? []).filter((move) => move.status === status).length;
  }

  blockerText(code: string): string {
    return PERIOD_ERROR_MESSAGES[code] ?? 'Hay una condición que impide aplicar el cambio. Revisa los presupuestos y las deudas de la cuenta.';
  }

  labelText(year: number, month: number): string {
    return formatLabelOnly({ year, month });
  }

  rangeText(start: string, end: string): string {
    return `${formatDayMonth(start)} – ${formatDayMonth(end)}`;
  }
}
