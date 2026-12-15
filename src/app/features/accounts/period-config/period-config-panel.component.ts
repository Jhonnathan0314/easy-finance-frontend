import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { take } from 'rxjs';

import { PERIOD_ERROR_MESSAGES, periodErrorCode, periodErrorMessage } from '../../../core/periods/period-errors';
import { MONTH_OPTIONS, formatDayMonth } from '../../../core/periods/period-dates';
import { PeriodStore } from '../../../core/periods/period.store';
import {
  CycleConfigEntry,
  addMonthsToLabel,
  formatLabelOnly,
  formatPeriodLabel,
  isValidCycleStartDay,
  labelIndex,
  listPeriods,
  normalizeConfigs,
  resolveOperativePeriod,
  startDayFor
} from '../../../core/periods/period-resolver';
import { PeriodsApiService } from '../../../core/periods/periods-api.service';
import { AccountStore } from '../../../core/state/account.store';
import { BudgetAdaptationProposalItem, PeriodLabel, ResolvedPeriod } from '../../../shared/models';
import { MoneyPipe } from '../../../shared/format/format.pipes';

const ACTION_LABELS: Record<string, string> = {
  REPLACE_EMPTY: 'Reemplazar (presupuesto vacío)',
  REVIEW_WITH_PLAN: 'Revisar con plan',
  TRANSITION_SHORT_MANUAL: 'Ciclo de transición corto: plan manual'
};

/** Sección «Ciclo financiero» de los ajustes de la cuenta. Solo ADMIN edita; los miembros ven. */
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
          {{ periodStore.usesCycles() ? 'Ciclo financiero' : 'Mes calendario' }}
        </span>
      </div>
      <p class="pc-help">
        El ciclo agrupa tus movimientos desde el día de inicio (inclusivo) hasta el día anterior del mes siguiente.
        La etiqueta es el mes de cierre. Cambiar la configuración no modifica presupuestos ni movimientos existentes.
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
            Vigencia pendiente: día {{ pending.cycleStartDay }} desde {{ labelText(pending.effectiveYear, pending.effectiveMonth) }}.
          </div>
        }

        @if (periodStore.entries().length) {
          <h3>Historial de vigencias</h3>
          <ul class="pc-history">
            @for (entry of periodStore.entries(); track entry.effectiveYear * 100 + entry.effectiveMonth) {
              <li>Día {{ entry.cycleStartDay }} desde {{ labelText(entry.effectiveYear, entry.effectiveMonth) }}</li>
            }
          </ul>
        }

        @if (!canEdit()) {
          <p class="pc-readonly">Solo lectura. Necesitas rol administrador para cambiar el ciclo financiero.</p>
        } @else {
          <form class="ef-form pc-form" [formGroup]="form" (ngSubmit)="save()">
            <label class="field">
              <span>Día de inicio (1–28)</span>
              <input type="number" min="1" max="28" formControlName="cycleStartDay" aria-describedby="pc-day-help">
              <small id="pc-day-help">Con 1 vuelve al mes calendario.</small>
            </label>
            <label class="field">
              <span>Vigente desde (mes)</span>
              <select formControlName="effectiveMonth">
                @for (month of monthOptions; track month.value) {
                  <option [ngValue]="month.value">{{ month.label }}</option>
                }
              </select>
            </label>
            <label class="field">
              <span>Año</span>
              <input type="number" min="2000" max="2100" formControlName="effectiveYear">
            </label>
            <div class="ef-form-actions">
              <button class="button btn-success" type="submit" [disabled]="saving() || form.invalid">
                {{ saving() ? 'Guardando...' : 'Guardar ciclo' }}
              </button>
            </div>
          </form>
          <p class="pc-help">La vigencia debe ser un ciclo posterior al que está en curso ({{ currentLabelText() }}).</p>
        }

        @if (formError(); as error) {
          <div class="pc-error" role="alert">{{ error }}</div>
        }
        @if (successMessage(); as success) {
          <div class="pc-success" role="status">{{ success }}</div>
        }

        @if (preview().length) {
          <h3>Vista previa de los próximos 3 ciclos</h3>
          <ol class="pc-preview" aria-label="Próximos ciclos">
            @for (item of preview(); track item.year * 100 + item.month) {
              <li [class.transition]="item.transition">
                <strong>{{ periodText(item) }}</strong>
                <span>{{ item.days }} días</span>
                @if (item.transition) {
                  <em>Transición: duración distinta de la regular por el cambio del día de inicio.</em>
                }
              </li>
            }
          </ol>
        }

        @if (proposalParams(); as params) {
          <div class="pc-proposal-actions">
            <button type="button" class="button secondary" (click)="loadProposal()" [disabled]="proposalLoading()">
              {{ proposalLoading() ? 'Consultando...' : 'Ver propuesta de adaptación de presupuestos' }}
            </button>
            <small>Solo lectura: no modifica presupuestos.</small>
          </div>
        }
        @if (proposalError(); as error) {
          <div class="pc-error" role="alert">{{ error }}</div>
        }
        @if (proposal(); as items) {
          <h3>Propuesta de adaptación (solo lectura)</h3>
          @if (!items.length) {
            <p>No hay presupuestos afectados por esta vigencia.</p>
          } @else {
            <div class="pc-table-wrap">
              <table class="pc-table">
                <thead>
                  <tr>
                    <th>Etiqueta</th>
                    <th>Rango actual</th>
                    <th>Rango propuesto</th>
                    <th>Planificado</th>
                    <th>Ejecución</th>
                    <th>Subpresupuestos manuales</th>
                    <th>Acción sugerida</th>
                    <th>Conflictos</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of items; track item.year * 100 + item.month) {
                    <tr>
                      <td>{{ labelText(item.year, item.month) }}</td>
                      <td>{{ rangeText(item.currentStart, item.currentEnd) }}</td>
                      <td>{{ rangeText(item.proposedStart, item.proposedEnd) }}</td>
                      <td>{{ item.plannedTotal ?? 0 | money }}</td>
                      <td>{{ item.hasExecution ? 'Sí' : 'No' }}</td>
                      <td>{{ item.hasManualSubBudgets ? 'Sí' : 'No' }}</td>
                      <td>{{ actionLabel(item.suggestedAction) }}</td>
                      <td>{{ item.conflicts.length ? item.conflicts.join('; ') : 'Sin información' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        }
      }
    </section>
  `
})
export class PeriodConfigPanelComponent implements OnInit {
  protected readonly periodStore = inject(PeriodStore);
  private readonly accountStore = inject(AccountStore);
  private readonly periodsApi = inject(PeriodsApiService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly monthOptions = MONTH_OPTIONS;
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly proposal = signal<BudgetAdaptationProposalItem[] | null>(null);
  readonly proposalLoading = signal(false);
  readonly proposalError = signal<string | null>(null);

  private readonly defaultEffective = addMonthsToLabel(this.periodStore.labelForToday(), 1);

  readonly form = this.fb.group({
    cycleStartDay: [15, [Validators.required, Validators.min(1), Validators.max(28)]],
    effectiveYear: [this.defaultEffective.year, [Validators.required, Validators.min(2000), Validators.max(2100)]],
    effectiveMonth: [this.defaultEffective.month, [Validators.required, Validators.min(1), Validators.max(12)]]
  });

  private readonly formValue = signal(this.form.getRawValue());

  readonly canEdit = computed(() => {
    const account = this.accountStore.selectedAccount();
    return account?.currentUserRole === 'ACCOUNT_ADMIN' && account.status !== 'ARCHIVED';
  });

  readonly currentLabelText = computed(() => formatLabelOnly(this.periodStore.labelForToday()));
  readonly currentPeriodText = computed(() => formatPeriodLabel(this.periodStore.currentPeriod(), { alwaysRange: true }));
  readonly currentStartDay = computed(() => startDayFor(this.periodStore.labelForToday(), this.periodStore.entries()));

  /** Entradas con la vigencia candidata (reemplaza la pendiente o cualquier vigencia de la misma etiqueta). */
  private readonly candidate = computed<CycleConfigEntry | null>(() => {
    if (!this.canEdit()) {
      return null;
    }

    const value = this.formValue();
    const label: PeriodLabel = { year: Number(value.effectiveYear), month: Number(value.effectiveMonth) };

    if (!isValidCycleStartDay(Number(value.cycleStartDay)) || !label.year || !label.month) {
      return null;
    }

    return { cycleStartDay: Number(value.cycleStartDay), effectiveYear: label.year, effectiveMonth: label.month };
  });

  /** Próximos 3 ciclos desde el ciclo de transición (etiqueta anterior a la vigencia). */
  readonly preview = computed<ResolvedPeriod[]>(() => {
    const candidate = this.candidate();
    const pending = this.periodStore.pendingConfig();
    const effective = candidate ?? pending;

    if (!effective) {
      return [];
    }

    const base = this.periodStore.entries().filter((entry) => !this.isPending(entry));
    const entries = normalizeConfigs([...base, effective]);
    const start = addMonthsToLabel({ year: effective.effectiveYear, month: effective.effectiveMonth }, -1);

    if (labelIndex(start) < labelIndex(this.periodStore.labelForToday())) {
      return [];
    }

    return listPeriods(start, 3, (label) => resolveOperativePeriod(label, entries));
  });

  readonly proposalParams = computed(() => {
    const candidate = this.candidate();
    const pending = this.periodStore.pendingConfig();
    const source = candidate ?? pending;

    return source
      ? { cycleStartDay: source.cycleStartDay, effectiveYear: source.effectiveYear, effectiveMonth: source.effectiveMonth }
      : null;
  });

  constructor() {
    this.form.valueChanges.subscribe(() => {
      this.formValue.set(this.form.getRawValue());
      this.proposal.set(null);
    });
  }

  ngOnInit(): void {
    const accountId = this.accountStore.selectedAccountId();

    if (accountId) {
      this.periodStore.ensureLoaded(accountId).pipe(take(1)).subscribe();
    }
  }

  save(): void {
    const accountId = this.accountStore.selectedAccountId();
    const value = this.form.getRawValue();
    this.successMessage.set(null);

    if (!accountId || this.form.invalid || !isValidCycleStartDay(value.cycleStartDay)) {
      this.formError.set(PERIOD_ERROR_MESSAGES['PERIOD_CONFIG_INVALID_DAY']);
      return;
    }

    const effective = { year: value.effectiveYear, month: value.effectiveMonth };

    if (labelIndex(effective) <= labelIndex(this.periodStore.labelForToday())) {
      this.formError.set(PERIOD_ERROR_MESSAGES['PERIOD_CONFIG_EFFECTIVE_IN_PAST']);
      return;
    }

    this.formError.set(null);
    this.saving.set(true);
    this.periodStore
      .saveConfig(accountId, {
        cycleStartDay: value.cycleStartDay,
        effectiveYear: value.effectiveYear,
        effectiveMonth: value.effectiveMonth
      })
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.successMessage.set(
            value.cycleStartDay === 1
              ? 'Se programó el regreso al mes calendario.'
              : 'Ciclo financiero guardado. Los presupuestos existentes no se modificaron.'
          );
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.formError.set(periodErrorMessage(periodErrorCode(error), 'No se pudo guardar el ciclo financiero.'));
        }
      });
  }

  loadProposal(): void {
    const accountId = this.accountStore.selectedAccountId();
    const params = this.proposalParams();

    if (!accountId || !params) {
      return;
    }

    this.proposalLoading.set(true);
    this.proposalError.set(null);
    this.periodsApi
      .getCycleAdaptationProposal(accountId, params)
      .pipe(take(1))
      .subscribe({
        next: (items) => {
          this.proposal.set(items);
          this.proposalLoading.set(false);
        },
        error: (error: unknown) => {
          this.proposal.set(null);
          this.proposalLoading.set(false);
          this.proposalError.set(
            periodErrorMessage(periodErrorCode(error), 'No se pudo consultar la propuesta de adaptación.')
          );
        }
      });
  }

  labelText(year: number, month: number): string {
    return formatLabelOnly({ year, month });
  }

  periodText(period: ResolvedPeriod): string {
    return formatPeriodLabel(period, { alwaysRange: true });
  }

  rangeText(start: string | null | undefined, end: string | null | undefined): string {
    return start && end ? `${formatDayMonth(start)} – ${formatDayMonth(end)} (${start} → ${end})` : 'Sin información';
  }

  actionLabel(action: string | null | undefined): string {
    return (action && ACTION_LABELS[action]) || action || 'Sin información';
  }

  private isPending(entry: CycleConfigEntry): boolean {
    const pending = this.periodStore.pendingConfig();
    return Boolean(
      pending && pending.effectiveYear === entry.effectiveYear && pending.effectiveMonth === entry.effectiveMonth
    );
  }
}
