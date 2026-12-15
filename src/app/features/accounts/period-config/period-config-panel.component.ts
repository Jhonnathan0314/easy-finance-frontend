import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { Subscription, take } from 'rxjs';

import { PERIOD_ERROR_MESSAGES, isDefinitiveRejection, periodErrorCode, periodErrorMessage } from '../../../core/periods/period-errors';
import { formatDayMonth } from '../../../core/periods/period-dates';
import { PeriodStore } from '../../../core/periods/period.store';
import { formatLabelOnly, formatPeriodLabel, isValidCycleStartDay, startDayFor } from '../../../core/periods/period-resolver';
import { PeriodsApiService } from '../../../core/periods/periods-api.service';
import { AccountStore } from '../../../core/state/account.store';
import { MoneyPipe } from '../../../shared/format/format.pipes';
import { DialogService } from '../../../shared/dialog/dialog.service';
import { UniformPreviewDto } from '../../../shared/models';

interface Intent {
  accountId: number;
  day: number;
  hash: string;
}

const INCONSISTENT_MESSAGE =
  'La cuenta o el día cambiaron mientras confirmabas, así que no se aplicó nada. Vuelve a ver los efectos y confirma de nuevo.';

const STATUS_LABELS: Record<string, string> = { ACTIVE: 'Activa', PAID: 'Pagada', CANCELLED: 'Cancelada' };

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
        se nombra con el mes en que termina. Al cambiarlo, cada presupuesto conserva su etiqueta (mes) y su plan, pero su ventana de fechas se reinterpreta con el día nuevo (por eso el gasto que cuenta en él puede cambiar),
        y las cuotas de deudas se reubican en el presupuesto que les corresponde. No se modifica ningún gasto, ingreso ni cuota registrada, y las asignaciones de ingresos que elegiste a mano se conservan.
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
              <button class="button secondary" type="submit" [disabled]="previewLoading() || applying() || uncertain() !== null || form.invalid">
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
        @if (reloadFailed()) {
          <div class="pc-error" role="alert">
            El cambio se aplicó, pero no pudimos actualizar esta pantalla con la configuración nueva.
            <button class="button secondary" type="button" (click)="refreshAfterApply()">Actualizar</button>
          </div>
        }
        @if (uncertain(); as pendingIntent) {
          <div class="pc-error" role="alert">
            <p>
              No pudimos confirmar si el día {{ pendingIntent.day }} se aplicó (se perdió la conexión o el servidor no respondió a tiempo).
              Es posible que el cambio sí se haya guardado.
            </p>
            <p>Pulsa «Reintentar»: es seguro, si ya estaba aplicado no se repite ni se duplica nada. Hasta resolverlo no se puede iniciar otro cambio.</p>
            <button class="button secondary" type="button" (click)="retryUncertain()" [disabled]="applying()">Reintentar</button>
          </div>
        }

        @if (preview(); as p) {
          <section class="pc-effects" aria-labelledby="pc-effects-title" aria-live="polite">
            <h3 id="pc-effects-title">Efectos de usar el día {{ p.targetDay }}</h3>

            @if (p.alreadyApplied) {
              <p class="pc-readonly">La cuenta ya usa el día {{ p.targetDay }} en todo el historial: no hay nada que cambiar.</p>
            } @else {
              <ul class="pc-counts">
                <li><strong>{{ p.budgetChanges.length }}</strong> presupuestos conservan su etiqueta y su plan, y su ventana de fechas se reinterpreta con el día nuevo.</li>
                <li>
                  <strong>{{ p.impactMoves.length }}</strong> cuotas de deudas se reubican en otro período:
                  {{ movesByStatus('ACTIVE') }} activas, {{ movesByStatus('PAID') }} pagadas y {{ movesByStatus('CANCELLED') }} canceladas.
                </li>
                @if (coherenceCount() > 0) {
                  <li class="pc-note">
                    {{ coherenceCount() }} de ellas ({{ coherenceByStatus() }}) estaban en un presupuesto cuyas fechas no incluían su fecha de vencimiento: se reubican para que cada cuota quede en el ciclo
                    que contiene su vencimiento. Sus importes, pagos y estados no cambian: solo cambia el período donde se cuentan.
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
                <details class="pc-detail" (toggle)="onToggle('budgets', $event)">
                  <summary>Ver los {{ p.budgetChanges.length }} presupuestos que cambian de fechas</summary>
                  @if (open().has('budgets')) {
                    <div class="pc-table-wrap">
                      <table class="pc-table">
                        <thead>
                          <tr><th>Presupuesto</th><th>Antes</th><th>Después</th></tr>
                        </thead>
                        <tbody>
                          @for (change of p.budgetChanges; track change.budgetId) {
                            <tr>
                              <td>{{ labelText(change.year, change.month) }}</td>
                              <td>{{ rangeText(change.fromStart, change.fromEnd) }}</td>
                              <td>{{ rangeText(change.toStart, change.toEnd) }}</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  }
                </details>
              }

              @if (p.executionByLabel.length) {
                <details class="pc-detail" (toggle)="onToggle('execution', $event)">
                  <summary>Ver el gasto manual de {{ p.executionByLabel.length }} presupuestos con las fechas nuevas</summary>
                  @if (open().has('execution')) {
                    <div class="pc-table-wrap">
                      <table class="pc-table">
                        <thead>
                          <tr><th>Presupuesto</th><th>Antes</th><th>Después</th></tr>
                        </thead>
                        <tbody>
                          @for (row of p.executionByLabel; track row.year * 100 + row.month) {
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
                </details>
              }

              @if (p.impactMoves.length) {
                <details class="pc-detail" (toggle)="onToggle('installments', $event)">
                  <summary>Ver las {{ p.impactMoves.length }} cuotas que se reubican</summary>
                  @if (open().has('installments')) {
                    <div class="pc-table-wrap">
                      <table class="pc-table">
                        <thead>
                          <tr><th>Deuda</th><th>Vence</th><th>Estado</th><th>Período actual</th><th>Período nuevo</th><th>Motivo</th></tr>
                        </thead>
                        <tbody>
                          @for (move of p.impactMoves; track move.impactId) {
                            <tr>
                              <td>#{{ move.debtId }}</td>
                              <td>{{ move.installmentDate }}</td>
                              <td>{{ statusText(move.status) }}</td>
                              <td>{{ labelText(move.fromYear, move.fromMonth) }}</td>
                              <td>{{ labelText(move.toYear, move.toMonth) }}{{ move.targetBudgetExists ? '' : ' (presupuesto nuevo)' }}</td>
                              <td>{{ reasonText(move.reason) }}</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  }
                </details>
              }

              @if (canEdit()) {
                @if (p.applyEnabled === false) {
                  <p class="pc-apply-disabled" role="note" data-testid="apply-disabled">
                    Aplicar el ciclo uniforme todavía no está habilitado en este entorno. Puedes ver sus efectos, pero no aplicarlos hasta que se active expresamente.
                  </p>
                }
                <div class="pc-confirm">
                  <button class="button btn-success" type="button" (click)="confirmApply()" [disabled]="applying() || inFlight() || uncertain() !== null || p.blockers.length > 0 || p.applyEnabled === false">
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

  /** Secciones de detalle abiertas: la tabla se pinta solo al abrir (puede tener miles de filas). */
  readonly open = signal<ReadonlySet<string>>(new Set());
  readonly previewLoading = signal(false);
  readonly applying = signal(false);
  readonly formError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly preview = signal<UniformPreviewDto | null>(null);
  /**
   * Intención de la cuenta seleccionada cuyo PUT terminó sin respuesta confiable (pudo haberse aplicado). Vive en el store por cuenta:
   * no se pierde al cambiar de cuenta, de día o de pantalla, y no hay forma de descartarla: se resuelve reintentando con la misma clave.
   */
  /** ¿Hay un PUT de esta cuenta en vuelo (también el de una visita anterior)? Bloquea otra aplicación hasta su respuesta. */
  readonly inFlight = computed(() => {
    const accountId = this.accountStore.selectedAccountId();
    return accountId !== null && this.periodStore.applyOperations()[accountId]?.status === 'IN_FLIGHT';
  });

  readonly uncertain = computed<Intent | null>(() => {
    const accountId = this.accountStore.selectedAccountId();
    const request = accountId ? this.periodStore.unresolvedApplies()[accountId] : undefined;
    return accountId && request ? { accountId, day: request.cycleStartDay, hash: request.previewHash } : null;
  });
  /** El cambio se aplicó pero la pantalla no pudo recargar la configuración. */
  readonly reloadFailed = signal(false);

  readonly form = this.fb.group({
    cycleStartDay: [15, [Validators.required, Validators.min(1), Validators.max(28)]]
  });

  readonly canEdit = computed(() => {
    const account = this.accountStore.selectedAccount();
    return account?.currentUserRole === 'ACCOUNT_ADMIN' && account.status !== 'ARCHIVED';
  });

  readonly currentPeriodText = computed(() => formatPeriodLabel(this.periodStore.currentPeriod(), { alwaysRange: true }));
  readonly currentStartDay = computed(() => startDayFor(this.periodStore.labelForToday(), this.periodStore.entries()));
  /** Cuotas cuyo presupuesto actual no contenía su fecha de vencimiento (motivo COHERENCE): pueden estar en cualquier estado. */
  readonly coherenceMoves = computed(() => (this.preview()?.impactMoves ?? []).filter((move) => move.reason === 'COHERENCE'));
  readonly coherenceCount = computed(() => this.coherenceMoves().length);
  readonly coherenceByStatus = computed(() => {
    const moves = this.coherenceMoves();
    const count = (status: string) => moves.filter((move) => move.status === status).length;
    return `${count('ACTIVE')} activas, ${count('PAID')} pagadas y ${count('CANCELLED')} canceladas`;
  });

  private previewRequest: Subscription | null = null;
  /** Se incrementa en cada cambio de cuenta: una respuesta o diálogo de una generación anterior (A → B → A) se descarta aunque la cuenta coincida. */
  private generation = 0;

  constructor() {
    // Cambiar el día invalida la vista previa mostrada y cancela la consulta en vuelo: nunca se muestra ni se confirma un efecto que ya no corresponde al campo.
    this.form.controls.cycleStartDay.valueChanges.subscribe(() => {
      if (!this.applying()) {
        this.resetPreview();
        this.formError.set(null);
      }
    });

    // Cambiar de cuenta hace lo mismo con la vista previa, el mensaje de éxito y cualquier consulta en vuelo.
    effect(() => {
      this.accountStore.selectedAccountId();
      untracked(() => {
        this.generation += 1;
        this.resetPreview();
        this.formError.set(null);
        this.successMessage.set(null);
        this.reloadFailed.set(false);
        this.finishApplying();
      });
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

    // Con una aplicación posiblemente confirmada no se inicia otra intención: primero se resuelve con «Reintentar».
    if (!accountId || this.previewLoading() || this.applying() || this.uncertain()) {
      return;
    }

    if (this.form.invalid || !isValidCycleStartDay(day)) {
      this.formError.set(PERIOD_ERROR_MESSAGES['PERIOD_CONFIG_INVALID_DAY']);
      return;
    }

    this.formError.set(null);
    this.previewLoading.set(true);
    const generation = this.generation;
    this.previewRequest = this.periodsApi
      .previewUniformCycle(accountId, day)
      .pipe(take(1))
      .subscribe({
        next: (preview) => {
          this.previewLoading.set(false);

          // La respuesta solo vale si sigue siendo la que se pidió: misma cuenta, mismo día en el campo y mismo día/cuenta en el cuerpo.
          if (generation === this.generation && this.matchesIntent(accountId, day) && preview.accountId === accountId && preview.targetDay === day) {
            this.preview.set(preview);
          }
        },
        error: (error: unknown) => {
          this.previewLoading.set(false);

          if (generation === this.generation && this.matchesIntent(accountId, day)) {
            this.preview.set(null);
            this.formError.set(periodErrorMessage(periodErrorCode(error), 'No se pudieron consultar los efectos del cambio.'));
          }
        }
      });
  }

  discardPreview(): void {
    this.resetPreview();
    this.formError.set(null);
  }

  async confirmApply(): Promise<void> {
    const preview = this.preview();
    const accountId = this.accountStore.selectedAccountId();

    // Un envío a la vez: el botón se deshabilita, pero el guard cubre Enter/doble clic antes de que Angular repinte.
    if (!accountId || !preview || this.applying() || this.inFlight() || this.uncertain() || preview.blockers.length > 0 || preview.alreadyApplied || preview.applyEnabled === false) {
      return;
    }

    // Intención original: la cuenta, el día y la vista previa que la persona vio al pulsar «Aplicar».
    const intent: Intent = { accountId, day: preview.targetDay, hash: preview.previewHash };
    const generation = this.generation;

    if (preview.accountId !== intent.accountId || !this.matchesIntent(intent.accountId, intent.day)) {
      this.formError.set(INCONSISTENT_MESSAGE);
      return;
    }

    this.applying.set(true);
    this.form.disable({ emitEvent: false });
    const confirmed = await this.dialogs.confirm({
      title: `¿Aplicar el día ${intent.day} a todo el historial?`,
      message:
        `Se reinterpretarán las fechas de ${preview.budgetChanges.length} presupuestos y se reubicarán ${preview.impactMoves.length} cuotas de deudas. ` +
        'Cada presupuesto conserva su etiqueta y su plan, pero sus fechas se reinterpretan (el gasto que cuenta en cada uno puede cambiar). No se modifica ningún gasto, ingreso ni importe de cuota, ni se pierden asignaciones de ingresos. Si algo cambia en la cuenta mientras tanto, no se aplica nada y se te pedirá revisar de nuevo.',
      confirmLabel: 'Aplicar cambio',
      cancelLabel: 'Volver'
    });

    // Lo primero tras el diálogo: ¿sigue siendo la misma visita? Si no, esta operación ya no es de la pantalla actual y no toca ninguna
    // señal ni desbloquea el formulario (que puede pertenecer a otra operación).
    if (generation !== this.generation) {
      return;
    }

    // Después, la cuenta, el día y la vista previa deben seguir siendo los de la intención original; si no, no se envía nada.
    if (!confirmed) {
      this.finishApplying();
      return;
    }

    if (this.preview() !== preview || !this.matchesIntent(intent.accountId, intent.day)) {
      this.finishApplying();
      this.formError.set(INCONSISTENT_MESSAGE);
      return;
    }

    this.submit(intent, false);
  }

  /** Reintento tras un resultado incierto: misma intención y misma Idempotency-Key, así que si ya se confirmó solo se repite la respuesta. */
  retryUncertain(): void {
    const intent = this.uncertain();

    if (!intent || this.applying() || this.inFlight()) {
      return;
    }

    this.applying.set(true);
    this.form.disable({ emitEvent: false });
    this.submit(intent, true);
  }

  /** Reintenta solo la recarga de la configuración, cuando el cambio ya se aplicó pero la pantalla no pudo actualizarse. */
  refreshAfterApply(): void {
    const accountId = this.accountStore.selectedAccountId();
    const generation = this.generation;

    if (accountId) {
      this.periodStore.refreshConfig(accountId).pipe(take(1)).subscribe((ok) => {
        if (generation === this.generation && this.accountStore.selectedAccountId() === accountId) {
          this.reloadFailed.set(!ok);
        }
      });
    }
  }

  private submit(intent: Intent, isRetry: boolean): void {
    const generation = this.generation;
    this.formError.set(null);
    this.reloadFailed.set(false);
    this.periodStore
      .applyUniformCycle(intent.accountId, { cycleStartDay: intent.day, previewHash: intent.hash })
      .pipe(take(1))
      .subscribe({
        next: ({ reloaded }) => {
          // La respuesta solo se muestra en la misma generación de la pantalla (no tras A → B → A); el store ya la registró.
          if (generation !== this.generation) {
            return;
          }

          this.finishApplying();

          if (this.accountStore.selectedAccountId() === intent.accountId) {
            this.resetPreview();
            this.reloadFailed.set(!reloaded);
            this.successMessage.set(
              intent.day === 1
                ? 'Listo: la cuenta volvió al mes calendario en todo el historial.'
                : `Listo: la cuenta usa el ciclo desde el día ${intent.day} en todo el historial.`
            );
          }
        },
        error: (error: unknown) => {
          if (generation !== this.generation) {
            return;
          }

          this.finishApplying();

          // Sin respuesta o error del servidor: el store ya dejó la intención como pendiente (`uncertain`); no se afirma que falló
          // y se conserva la vista previa original.
          if (!isDefinitiveRejection(error)) {
            return;
          }

          if (isRetry) {
            // La intención original quedó resuelta (rechazada): cualquier otra requiere una consulta nueva.
            this.resetPreview();
          }

          const code = periodErrorCode(error);

          if (code === 'PERIOD_PREVIEW_STALE' || code === 'PERIOD_UNIFORM_BLOCKED') {
            // La vista previa ya no es válida: se vuelve a consultar sola para que el usuario vea el estado actual y decida.
            this.resetPreview();
            this.loadPreview();
          }

          this.formError.set(periodErrorMessage(code, 'No se pudo aplicar el ciclo financiero. No se modificó nada: puedes volver a intentarlo.'));
        }
      });
  }

  onToggle(section: string, event: Event): void {
    const isOpen = (event.target as HTMLDetailsElement).open;
    this.open.update((current) => {
      const next = new Set(current);
      if (isOpen) {
        next.add(section);
      } else {
        next.delete(section);
      }
      return next;
    });
  }

  statusText(status: string): string {
    return STATUS_LABELS[status] ?? status;
  }

  reasonText(reason: string): string {
    return reason === 'COHERENCE' ? 'Su vencimiento no cabía en su presupuesto' : 'Nuevo ciclo';
  }

  /** ¿Siguen siendo los de la intención la cuenta seleccionada y el día del campo? */
  private matchesIntent(accountId: number, day: number): boolean {
    return this.accountStore.selectedAccountId() === accountId && this.form.getRawValue().cycleStartDay === day;
  }

  private resetPreview(): void {
    this.previewRequest?.unsubscribe();
    this.previewRequest = null;
    this.previewLoading.set(false);
    this.preview.set(null);
    this.open.set(new Set());
  }

  private finishApplying(): void {
    this.applying.set(false);
    this.form.enable({ emitEvent: false });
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
