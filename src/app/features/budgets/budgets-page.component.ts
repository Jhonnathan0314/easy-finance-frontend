import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormArray, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {  take, finalize } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AuthStore } from '../../core/auth/auth.store';
import { BudgetPersistedFilters, BudgetsStore } from '../../core/budgets/budgets.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { AccountStore } from '../../core/state/account.store';
import {
  AccountMemberResponseDto,
  BudgetImpactResponseDto,
  BudgetResponseDto,
  BudgetStatus,
  CategoryResponseDto,
  CreateAnnualBudgetRequest,
  SubBudgetForwardAction,
  SubBudgetForwardApplyRequest,
  SubBudgetForwardApplyResponseDto,
  SubBudgetForwardMonthPlanResponse,
  SubBudgetForwardPlanResponseDto,
  SubBudgetForwardRequest,
  SubBudgetResponseDto
} from '../../shared/models';
import { enumLabel } from '../../shared/ui/enum-labels';
import { PERIOD_ERROR_MESSAGES } from '../../core/periods/period-errors';
import { PeriodStore } from '../../core/periods/period.store';
import { formatLabelOnly, formatPeriodLabel, nextLabel } from '../../core/periods/period-resolver';
import { MONTH_OPTIONS, monthName } from '../../core/periods/period-dates';
import { MonthlyBudgetConsolidatedComponent } from './monthly-budget-consolidated.component';

type BudgetPeriodSort = 'month,desc' | 'month,asc';

interface BudgetSubBudgetFilters {
  search: string;
  categoryId: number | null;
}

interface ParticipantFilterOption {
  key: string;
  label: string;
}
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { MoneyPipe } from '../../shared/format/format.pipes';
import { serverMessageOrGeneric } from '../../core/errors/error-text';
import { DialogService } from '../../shared/dialog/dialog.service';
import { COMMON_ERROR_TEXT } from '../../core/errors/common-messages';
import { confirmGuarded } from '../../shared/dialog/guarded-action';

@Component({
  selector: 'ef-budgets-page',
  standalone: true,
  imports: [ScrollIntoViewDirective, MoneyPipe, ReactiveFormsModule, RouterLink, MonthlyBudgetConsolidatedComponent],
  styleUrl: './budgets-page.component.scss',
  template: `
    <section class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Presupuestos</h1>
          <p class="page-subtitle">Presupuestos mensuales de la cuenta {{ accountId() }}.</p>
        </div>
        @if (canWrite()) {
          <div class="header-actions">
            <button class="button btn-success" type="button" (click)="startUpsertBudget()">Crear/actualizar presupuesto</button>
            <button class="button btn-success" type="button" [disabled]="!expenseCategories().length" (click)="startAnnualBudget()">
              Crear presupuesto anual
            </button>
          </div>
        } @else {
          <span class="permission-note">Solo lectura</span>
        }
      </div>

      @if (accountStore.selectedAccountArchived()) {
        <div class="panel warning-panel">La cuenta está archivada. Las acciones de escritura están bloqueadas.</div>
      }

      @if (!expenseCategories().length) {
        <div class="panel warning-panel">
          No hay categorías de gasto activas para subpresupuestos manuales.
          <a [routerLink]="['/app/accounts', accountId(), 'catalogs']">Ir a catálogos</a>
        </div>
      }

      @if (successMessage(); as message) {
        <div class="panel success-panel">{{ message }}</div>
      }

      @if (budgetsStore.error(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ friendlyError(error.code, error.message) }}</span>
        </div>
      }

      <section class="panel filters-panel" aria-label="Filtros de presupuestos">
        <form class="filters budget-list-filters" [formGroup]="listFilterForm" (ngSubmit)="loadBudgets()">
          <label>
            <span>Año</span>
            <input type="number" min="2000" max="2100" formControlName="year">
          </label>
          <label>
            <span>Estado</span>
            <select formControlName="status">
              <option value="">Todos</option>
              @for (status of budgetStatuses; track status) {
                <option [value]="status">{{ enumLabel(status) }}</option>
              }
            </select>
          </label>
          <div class="sort-field" aria-label="Orden de presupuestos por período">
            <span>Orden por período</span>
            <div class="sort-actions">
              @for (option of periodSortOptions; track option.value) {
                <button
                  type="button"
                  [class.active]="currentPeriodSort() === option.value"
                  [attr.aria-pressed]="currentPeriodSort() === option.value"
                  (click)="changePeriodSort(option.value)">
                  {{ option.label }}
                </button>
              }
            </div>
          </div>
          <div class="filter-actions">
            <button type="submit">Filtrar</button>
            <button type="button" (click)="clearFilters()">Limpiar filtros</button>
          </div>
        </form>

        @if (viewMode() === 'monthlyDetail') {
          <form class="filters compact-period-filters" [formGroup]="periodForm" (ngSubmit)="loadSelectedBudgetDetail()">
            <label>
              <span>Mes detalle</span>
              <select formControlName="month">
                @for (month of months; track month.value) {
                  <option [ngValue]="month.value">{{ month.label }}</option>
                }
              </select>
            </label>
            <div class="filter-actions">
              <button type="submit">Ver detalle</button>
            </div>
          </form>
        }
      </section>

      @if (showBudgetForm()) {
        <form class="panel form-grid budget-form" [efScrollIntoView]="editingBudgetId()" [formGroup]="budgetForm" (ngSubmit)="saveBudget()">
          <h2>Presupuesto mensual</h2>
          <label class="field">
            <span>Año</span>
            <input type="number" min="2000" max="2100" formControlName="year">
          </label>
          <label class="field">
            <span>Mes</span>
            <select formControlName="month">
              @for (month of months; track month.value) {
                <option [ngValue]="month.value">{{ month.label }}</option>
              }
            </select>
          </label>
          @if (labelRangeHint(budgetForm.controls.year.value, budgetForm.controls.month.value); as hint) {
            <p class="form-note period-hint">Período: {{ hint }}</p>
          }
          <label class="field">
            <span>Nombre</span>
            <input type="text" formControlName="name">
          </label>
          <label class="field">
            <span>Estado</span>
            <select formControlName="status">
              @for (status of budgetStatuses; track status) {
                <option [value]="status">{{ enumLabel(status) }}</option>
              }
            </select>
          </label>
          <div class="form-actions">
            <button class="button btn-success" type="submit" [disabled]="budgetForm.invalid || budgetsStore.isSaving()">Guardar</button>
            <button class="btn-danger" type="button" (click)="cancelBudgetForm()">Cancelar</button>
          </div>
        </form>
      }

      @if (showAnnualBudgetForm()) {
        <form class="panel form-grid annual-form" efScrollIntoView [formGroup]="annualBudgetForm" (ngSubmit)="saveAnnualBudget()">
          <h2>Presupuesto anual</h2>
          @if (annualBudgetError(); as error) {
            <p class="form-error">{{ error }}</p>
          }
          <label class="field">
            <span>Año</span>
            <input type="number" min="2000" max="2100" formControlName="year">
          </label>
          <label class="field">
            <span>Nombre base</span>
            <input type="text" formControlName="name">
          </label>
          <label class="field">
            <span>Estado</span>
            <select formControlName="status">
              @for (status of budgetStatuses; track status) {
                <option [value]="status">{{ enumLabel(status) }}</option>
              }
            </select>
          </label>
          <div class="annual-subbudget-grid">
            <div class="section-heading">
              <h3>Subpresupuestos base</h3>
              <button class="button btn-success" type="button" (click)="addAnnualSubBudget()">Agregar base</button>
            </div>
            <div class="annual-subbudget-list" formArrayName="subBudgets">
              @for (group of annualSubBudgets.controls; track $index) {
                <div class="annual-subbudget-row" [formGroupName]="$index">
                  <label class="field">
                    <span>Nombre</span>
                    <input type="text" formControlName="name">
                  </label>
                  <label class="field">
                    <span>Categoría</span>
                    <select formControlName="categoryId">
                      <option value="">Sin categoría</option>
                      @for (category of expenseCategories(); track category.id) {
                        <option [ngValue]="category.id">{{ category.path || category.name }}</option>
                      }
                    </select>
                  </label>
                  <label class="field">
                    <span>Presupuestado</span>
                    <input type="number" min="0.01" step="0.01" formControlName="plannedAmount">
                  </label>
                  <label class="field">
                    <span>Participante</span>
                    <select formControlName="participantId">
                      <option value="">Global</option>
                      @for (member of assignableParticipants(); track member.participantId) {
                        <option [value]="member.participantId">{{ participantLabel(member) }}</option>
                      }
                    </select>
                  </label>
                  <div class="annual-subbudget-actions">
                    <button class="btn-danger" type="button" (click)="removeAnnualSubBudget($index)" [disabled]="annualSubBudgets.length <= 1">
                      Quitar
                    </button>
                  </div>
                </div>
              }
            </div>
          </div>
          <div class="form-actions">
            <button class="button btn-success" type="submit" [disabled]="annualBudgetForm.invalid || budgetsStore.isSaving()">Crear anual</button>
            <button class="btn-danger" type="button" (click)="cancelAnnualBudgetForm()">Cancelar</button>
          </div>
        </form>
      }

      @if (viewMode() === 'annualList') {
        <section class="budget-list-panel panel">
          <div class="section-heading">
            <h2>Presupuestos del año</h2>
            <span>{{ budgetsStore.pagination().totalElements }} registros</span>
          </div>

          @if (budgetsStore.isLoading() && !budgetsStore.budgets().length) {
            <div class="panel">Cargando presupuestos...</div>
          } @else if (!budgetsStore.budgets().length) {
            <div class="panel empty-state">
              <h2>No hay presupuestos para este año</h2>
              @if (canWrite()) {
                <button class="button btn-success" type="button" (click)="startUpsertBudget()">Crear presupuesto mensual</button>
              }
            </div>
          } @else {
            <div class="budget-list annual-budget-list">
              @for (budget of budgetsStore.budgets(); track budget.id) {
                <article
                  class="budget-card annual-budget-row"
                  [class.selected]="budgetsStore.selectedBudgetDetail()?.budget?.id === budget.id || editingBudgetId() === budget.id"
                >
                  <div>
                    <h3>{{ budget.name || monthLabel(budget.month) }}</h3>
                    <p>{{ budgetPeriodText(budget) }}</p>
                    <span class="period-badge" [class.cycle]="budget.periodType === 'FINANCIAL_CYCLE'">{{ budgetTypeLabel(budget) }}</span>
                    @if (budget.transition) { <span class="period-badge transition">Transición</span> }
                  </div>
                  <div class="actions">
                    <button type="button" (click)="openBudgetDetail(budget)">Ver detalle</button>
                    @if (canWrite()) {
                      <button class="btn-info" type="button" (click)="startUpsertBudget(budget)">Editar</button>
                    }
                  </div>
                </article>
              }
            </div>
          }
        </section>
      } @else {
        <section class="detail-column">
          @if (budgetsStore.selectedBudgetDetail(); as detail) {
            <div class="panel detail-panel">
              <div class="detail-heading">
                <div>
                  <h2>{{ detail.budget.name || monthLabel(detail.budget.month) }}</h2>
                  <p>{{ budgetPeriodText(detail.budget) }}</p>
                  <span class="period-badge" [class.cycle]="detail.budget.periodType === 'FINANCIAL_CYCLE'">{{ budgetTypeLabel(detail.budget) }}</span>
                  @if (detail.budget.transition) { <span class="period-badge transition">Ciclo de transición</span> }
                </div>
                <div class="detail-actions">
                  <button class="secondary-button" type="button" (click)="backToAnnualList()">Volver al listado</button>
                  @if (canWrite()) {
                    <button class="button btn-success" type="button" (click)="startDuplicateBudget()">Duplicar presupuesto</button>
                  }
                </div>
              </div>

              <dl class="summary-grid">
                <div>
                  <dt>Esperado</dt>
                  <dd>{{ impactTotals().expected | money }}</dd>
                </div>
                <div>
                  <dt>Pagado</dt>
                  <dd>{{ impactTotals().paid | money }}</dd>
                </div>
                <div>
                  <dt>Pendiente</dt>
                  <dd [class.form-error]="impactTotals().pending < 0">
                    {{ impactTotals().pending | money }}
                  </dd>
                </div>
                <div>
                  <dt>Avance total</dt>
                  <dd>{{ impactProgress() }}%</dd>
                </div>
              </dl>

              <div class="progress">
                <div class="progress-label">
                  <span>Pagado / total esperado</span>
                  <span>{{ impactProgress() }}%</span>
                </div>
                <div class="progress-track"><span [style.width.%]="impactProgress()"></span></div>
              </div>
            </div>

            <section class="panel participant-filter-panel" aria-label="Filtro por persona">
              <div class="section-heading">
                <h2>Filtrar por persona</h2>
                <button type="button" (click)="clearParticipantFilter()">Todos</button>
              </div>
              <div class="participant-filter-options">
                @for (option of participantFilterOptions(); track option.key) {
                  <label class="participant-filter-option">
                    <input
                      type="checkbox"
                      [checked]="isParticipantSelected(option.key)"
                      (change)="toggleParticipantFilter(option.key)"
                    >
                    <span>{{ option.label }}</span>
                  </label>
                }
              </div>
            </section>

            @if (showMonthlyConsolidated()) {
              <ef-monthly-budget-consolidated
                [year]="detail.budget.year"
                [month]="detail.budget.month"
                (close)="closeMonthlyConsolidated()"
              />
            }

              <section class="panel subbudget-section">
                <div class="section-heading">
                  <h2>Subpresupuestos</h2>
                  <div class="actions">
                    <button type="button" (click)="openMonthlyConsolidated()">Consolidado mensual</button>
                    @if (canWrite()) {
                      <button class="button btn-success" type="button" (click)="startCreateSubBudget()" [disabled]="!expenseCategories().length">
                        Nuevo subpresupuesto
                      </button>
                    }
                  </div>
                </div>

                <div class="subbudget-filters">
                  <label>
                    <span>Buscar</span>
                    <input
                      type="text"
                      [value]="subBudgetFilters().search"
                      placeholder="Nombre del subpresupuesto"
                      (input)="setSubBudgetSearch($any($event.target).value)"
                    >
                  </label>
                  <label>
                    <span>Categoría</span>
                    <select
                      [value]="subBudgetFilters().categoryId ?? ''"
                      (change)="setSubBudgetCategory($any($event.target).value)"
                    >
                      <option value="">Todas</option>
                      @for (category of subBudgetCategories(); track category.id) {
                        <option [value]="category.id">{{ category.path || category.name }}</option>
                      }
                    </select>
                  </label>
                  <button type="button" (click)="clearSubBudgetFilters()">Limpiar</button>
                </div>

            @if (showDuplicateBudgetForm()) {
              <form class="panel form-grid duplicate-form" efScrollIntoView [formGroup]="duplicateBudgetForm" (ngSubmit)="saveDuplicateBudget()">
                <h2>Duplicar presupuesto</h2>
                <p class="form-note">
                  Origen: {{ monthLabel(detail.budget.month) }} {{ detail.budget.year }}. Se copiarán solo los subpresupuestos manuales activos.
                </p>
                @if (duplicateBudgetError(); as error) {
                  <p class="form-error">{{ error }}</p>
                }
                <label class="field">
                  <span>Año destino</span>
                  <input type="number" min="2000" max="2100" formControlName="targetYear">
                </label>
                <label class="field">
                  <span>Mes destino</span>
                  <select formControlName="targetMonth">
                    @for (month of months; track month.value) {
                      <option [ngValue]="month.value">{{ month.label }}</option>
                    }
                  </select>
                </label>
                @if (labelRangeHint(duplicateBudgetForm.controls.targetYear.value, duplicateBudgetForm.controls.targetMonth.value); as hint) {
                  <p class="form-note period-hint">Período destino: {{ hint }}</p>
                }
                <label class="field">
                  <span>Nombre</span>
                  <input type="text" formControlName="name">
                </label>
                <div class="form-actions">
                  <button class="button btn-success" type="submit" [disabled]="duplicateBudgetForm.invalid || budgetsStore.isSaving()">
                    Duplicar
                  </button>
                  <button class="btn-danger" type="button" (click)="cancelDuplicateBudgetForm()">Cancelar</button>
                </div>
              </form>
            }

                @if (showSubBudgetForm()) {
                  <form class="form-grid subbudget-form" [efScrollIntoView]="editingSubBudget()" [formGroup]="subBudgetForm" (ngSubmit)="saveSubBudget()">
                    <h3>{{ editingSubBudget() ? 'Editar subpresupuesto' : 'Crear subpresupuesto' }}</h3>
                    <label class="field">
                      <span>Categoría</span>
                      <select formControlName="categoryId">
                        <option value="">Sin categoría</option>
                        @for (category of expenseCategories(); track category.id) {
                          <option [ngValue]="category.id">{{ category.path || category.name }}</option>
                        }
                      </select>
                    </label>
                    <label class="field">
                      <span>Alcance de categoría</span>
                      <select formControlName="categoryScope">
                        <option value="EXACT">Solo esta categoría</option>
                        <option value="DESCENDANTS">Categoría y descendientes</option>
                      </select>
                    </label>
                    <label class="field">
                      <span>Nombre</span>
                      <input type="text" formControlName="name">
                    </label>
                    <label class="field">
                      <span>Planeado</span>
                      <input type="number" min="0" step="0.01" formControlName="plannedAmount">
                    </label>
                    <label class="field">
                      <span>Participante</span>
                      <select formControlName="participantId">
                        @if (canAssignGlobalSubBudget()) {
                          <option value="">Global</option>
                        }
                        @for (member of assignableParticipants(); track member.participantId) {
                          <option [value]="member.participantId">{{ participantLabel(member) }}</option>
                        }
                      </select>
                    </label>
                    <label class="checkbox-field wide">
                      <input type="checkbox" formControlName="applyForward">
                      <span>Aplicar desde {{ monthLabel(detail.budget.month) }} hasta diciembre {{ detail.budget.year }}</span>
                    </label>
                    <div class="form-actions">
                      <button class="button btn-success" type="submit" [disabled]="subBudgetForm.invalid || budgetsStore.isSaving()">Guardar</button>
                      <button class="btn-danger" type="button" (click)="cancelSubBudgetForm()">Cancelar</button>
                    </div>
                  </form>
                }

                @if (forwardPlan(); as plan) {
                  <section class="panel forward-plan-panel">
                    <h3>Confirmar aplicacion hacia adelante</h3>
                    <table class="forward-plan-table">
                      <thead>
                        <tr>
                          <th>Mes</th>
                          <th>Actual</th>
                          <th>Propuesto</th>
                          <th>Aplicar</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (item of plan.months; track item.month; let isFirst = $first) {
                          <tr [class.diverges]="item.status === 'DIVERGES'">
                            <td>
                              {{ monthLabel(item.month) }} {{ item.year }}
                              @if (isFirst) { <em>(este mes)</em> }
                            </td>
                            <td>
                              @if (item.currentPlannedAmount != null) {
                                {{ item.currentName }} · {{ item.currentPlannedAmount | money }}
                              } @else {
                                —
                              }
                            </td>
                            <td>
                              @if (item.proposedPlannedAmount != null) {
                                {{ item.proposedName }} · {{ item.proposedPlannedAmount | money }}
                              } @else if (forwardAction() === 'DELETE') {
                                Desactivar
                              } @else {
                                —
                              }
                            </td>
                            <td>
                              @if (isFirst) {
                                <span>Siempre</span>
                              } @else if (forwardIsSkippable(item.status)) {
                                <span>{{ forwardStatusLabel(item.status) }}</span>
                              } @else {
                                <label class="checkbox-field">
                                  <input
                                    type="checkbox"
                                    [checked]="forwardSelectedMonths().has(item.month)"
                                    (change)="toggleForwardMonth(item.month)"
                                  >
                                  <span>{{ forwardStatusLabel(item.status) }}</span>
                                </label>
                              }
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                    <div class="form-actions">
                      <button class="button btn-success" type="button" [disabled]="forwardBusy()" (click)="confirmForwardApply()">Confirmar</button>
                      <button class="btn-danger" type="button" (click)="cancelForwardPreview()">Cancelar</button>
                    </div>
                  </section>
                }

                @if (!filteredSubBudgets().length) {
                  <p class="muted">No hay subpresupuestos para este mes.</p>
                } @else {
                  <div class="subbudget-list compact-grid">
                    @for (subBudget of filteredSubBudgets(); track subBudget.id) {
                      <article
                        class="subbudget-card compact-row"
                        [class.selected]="editingSubBudget()?.id === subBudget.id">
                        <div>
                          <h3>{{ subBudget.name }}</h3>
                          <p>{{ categoryName(subBudget.categoryId) }}</p>
                          <p>{{ subBudgetParticipantLabel(subBudget.participantId) }}</p>
                        </div>
                        <div class="amount-block">
                          <span>Presupuestado</span>
                          <strong>{{ subBudget.plannedAmount | money }}</strong>
                        </div>
                        @if (canMutateSubBudget(subBudget)) {
                          <div class="actions">
                            <button class="btn-info" type="button" (click)="startEditSubBudget(subBudget)">Editar</button>
                            <button class="btn-warning" type="button" (click)="deactivateSubBudget(subBudget)">Desactivar</button>
                            <button class="btn-danger" type="button" (click)="startDeleteForward(subBudget)">Eliminar desde este mes</button>
                          </div>
                        }
                      </article>
                    }
                  </div>
                }
              </section>

              <section class="panel impacts-section">
                <div class="section-heading">
                  <h2>Impactos presupuestarios</h2>
                  <span>{{ detail.impacts.length }} registros</span>
                </div>
                <p class="muted">Estos impacts corresponden a cuotas/deudas asociadas al presupuesto mensual.</p>

                @if (!detail.impacts.length) {
                  <p class="muted">No hay impacts generados desde gastos en cuotas/deudas para este mes.</p>
                } @else {
                  <div class="impact-list">
                    @for (impact of detail.impacts; track impact.id) {
                      <article class="impact-row">
                        <div>
                          <strong>{{ impact.periodYear }}-{{ twoDigits(impact.periodMonth) }}</strong>
                          <span>Deuda {{ impact.debtId }} @if (impact.expenseId) { - Gasto {{ impact.expenseId }} }</span>
                        </div>
                        <div>
                          <span>Esperado</span>
                          <strong>{{ impact.expectedAmount | money }}</strong>
                        </div>
                        <div>
                          <span>Pagado</span>
                          <strong>{{ impact.paidAmount | money }}</strong>
                        </div>
                        <div>
                          <span>Pendiente</span>
                          <strong>{{ impactPending(impact) | money }}</strong>
                        </div>
                        <div class="badges">
                          <span>{{ enumLabel(impact.status) }}</span>
                          <span>{{ enumLabel(impact.sourceType) }}</span>
                        </div>
                      </article>
                    }
                  </div>
                }
              </section>
          } @else {
            <div class="detail-empty-state">
              <div class="section-heading detail-empty-heading">
                <h2>Detalle mensual</h2>
              </div>
              <div class="panel empty-state">
                <h2>No hay presupuesto para este mes</h2>
                <p>Selecciona otro período o crea el presupuesto mensual para comenzar.</p>
                <button class="secondary-button" type="button" (click)="backToAnnualList()">Volver al listado</button>
                @if (canWrite()) {
                  <button class="button btn-success" type="button" (click)="startUpsertBudget()">Crear presupuesto mensual</button>
                }
              </div>
            </div>
          }
        </section>
      }
    </section>
  `
})
export class BudgetsPageComponent implements OnInit {
  private readonly inFlight = new Set<string>();
  private readonly dialog = inject(DialogService);
  protected readonly budgetsStore = inject(BudgetsStore);
  protected readonly accountStore = inject(AccountStore);
  protected readonly enumLabel = enumLabel;
  private readonly accountsApi = inject(AccountsApiService);
  private readonly authStore = inject(AuthStore);
  private readonly catalogsApi = inject(CatalogsApiService);
  private readonly fb = inject(NonNullableFormBuilder);

  private readonly periodStore = inject(PeriodStore);
  readonly currentDate = new Date();
  /** Etiqueta (mes de cierre) del período actual de la cuenta: ciclo operativo o mes calendario. */
  readonly currentLabel = this.periodStore.labelForToday();
  readonly expenseCategories = signal<CategoryResponseDto[]>([]);
  readonly accountMembers = signal<AccountMemberResponseDto[]>([]);
  readonly showBudgetForm = signal(false);
  readonly showAnnualBudgetForm = signal(false);
  readonly showDuplicateBudgetForm = signal(false);
  readonly showSubBudgetForm = signal(false);
  readonly editingSubBudget = signal<SubBudgetResponseDto | null>(null);
  readonly editingBudgetId = signal<number | null>(null);
  readonly viewMode = signal<'annualList' | 'monthlyDetail'>('annualList');
  readonly showMonthlyConsolidated = signal(false);
  readonly subBudgetFilters = signal<BudgetSubBudgetFilters>({ search: '', categoryId: null });
  // null = filter not initialized (every participant and GLOBAL selected). An empty Set is an explicit empty selection.
  readonly participantFilter = signal<Set<string> | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly duplicateBudgetError = signal<string | null>(null);
  readonly annualBudgetError = signal<string | null>(null);
  readonly forwardAction = signal<SubBudgetForwardAction | null>(null);
  readonly forwardPlan = signal<SubBudgetForwardPlanResponseDto | null>(null);
  readonly forwardSelectedMonths = signal<Set<number>>(new Set());
  readonly forwardBusy = signal(false);
  private pendingForwardRequest: SubBudgetForwardRequest | null = null;
  private pendingForwardBudgetId: number | null = null;
  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly canWrite = computed(
    () => this.accountStore.selectedAccount()?.currentUserRole === 'ACCOUNT_ADMIN' && !this.accountStore.selectedAccountArchived()
  );
  readonly canAssignGlobalSubBudget = computed(() => this.accountStore.selectedAccount()?.currentUserRole === 'ACCOUNT_ADMIN');
  readonly assignableParticipants = computed(() => {
    const activeMembers = this.accountMembers().filter((member) => member.status === 'ACTIVE');
    const account = this.accountStore.selectedAccount();
    const currentParticipantId = this.authStore.user()?.participantId;

    if (account?.currentUserRole === 'ACCOUNT_ADMIN') {
      return activeMembers;
    }

    return activeMembers.filter((member) => member.participantId === currentParticipantId);
  });
  readonly impactTotals = computed(() => {
    const summary = this.budgetsStore.budgetSummary();

    if (summary) {
      return {
        expected: summary.expectedAmount,
        paid: summary.paidAmount,
        pending: summary.pendingAmount
      };
    }

    const impacts = this.budgetsStore.selectedBudgetDetail()?.impacts ?? [];
    const expected = impacts.reduce((total, impact) => total + impact.expectedAmount, 0);
    const paid = impacts.reduce((total, impact) => total + impact.paidAmount, 0);

    return {
      expected,
      paid,
      pending: expected - paid
    };
  });
  readonly impactProgress = computed(() => {
    const totals = this.impactTotals();

    return totals.expected > 0 ? Math.min(100, Math.round((totals.paid / totals.expected) * 100)) : 0;
  });
  readonly participantFilterOptions = computed<ParticipantFilterOption[]>(() => {
    const members = this.accountMembers()
      .filter((member) => member.status === 'ACTIVE')
      .map((member) => ({ key: String(member.participantId), label: this.participantLabel(member) }))
      .sort((a, b) => a.label.localeCompare(b.label));

    return [{ key: 'GLOBAL', label: 'Global' }, ...members];
  });
  readonly subBudgetCategories = computed(() => {
    const categories = new Map<number, CategoryResponseDto>();

    for (const subBudget of this.budgetsStore.selectedBudgetDetail()?.subBudgets ?? []) {
      if (subBudget.categoryId == null || subBudget.status !== 'ACTIVE') {
        continue;
      }

      const category = this.expenseCategories().find((item) => item.id === subBudget.categoryId);
      if (category) {
        categories.set(category.id, category);
      }
    }

    return Array.from(categories.values()).sort((a, b) => a.name.localeCompare(b.name));
  });
  readonly filteredSubBudgets = computed(() => {
    const { search, categoryId } = this.subBudgetFilters();
    const normalizedSearch = search.trim().toLowerCase();

    return (this.budgetsStore.selectedBudgetDetail()?.subBudgets ?? []).filter((subBudget) => {
      const matchesSearch = !normalizedSearch || subBudget.name.toLowerCase().includes(normalizedSearch);
      const matchesCategory = categoryId == null || subBudget.categoryId === categoryId;
      const matchesParticipant = this.matchesParticipantFilter(subBudget.participantId);

      return subBudget.status === 'ACTIVE' && matchesSearch && matchesCategory && matchesParticipant;
    });
  });
  readonly currentPeriodSort = computed<BudgetPeriodSort>(() =>
    this.budgetsStore.filters().sort === 'month,asc' ? 'month,asc' : 'month,desc'
  );

  readonly budgetStatuses: BudgetStatus[] = ['ACTIVE', 'CLOSED', 'ARCHIVED'];
  readonly periodSortOptions: Array<{ value: BudgetPeriodSort; label: string }> = [
    { value: 'month,desc', label: 'Más recientes primero' },
    { value: 'month,asc', label: 'Más antiguos primero' }
  ];
  readonly months = MONTH_OPTIONS;

  readonly listFilterForm = this.fb.group({
    year: [this.currentLabel.year, [Validators.required, Validators.min(2000), Validators.max(2100)]],
    status: ['ACTIVE' as BudgetStatus | '']
  });
  readonly periodForm = this.fb.group({
    year: [this.currentLabel.year, [Validators.required, Validators.min(2000), Validators.max(2100)]],
    month: [this.currentLabel.month, [Validators.required, Validators.min(1), Validators.max(12)]]
  });
  readonly budgetForm = this.fb.group({
    year: [this.currentLabel.year, [Validators.required, Validators.min(2000), Validators.max(2100)]],
    month: [this.currentLabel.month, [Validators.required, Validators.min(1), Validators.max(12)]],
    name: ['', [Validators.maxLength(120)]],
    status: ['ACTIVE' as BudgetStatus, [Validators.required]]
  });
  readonly duplicateBudgetForm = this.fb.group({
    targetYear: [this.currentLabel.year, [Validators.required, Validators.min(2000), Validators.max(2100)]],
    targetMonth: [this.currentLabel.month, [Validators.required, Validators.min(1), Validators.max(12)]],
    name: ['', [Validators.maxLength(120)]]
  });
  readonly subBudgetForm = this.fb.group({
    categoryId: [null as number | null],
    name: ['', [Validators.required, Validators.maxLength(150)]],
    plannedAmount: [0, [Validators.required, Validators.min(0)]],
    participantId: [''],
    categoryScope: ['EXACT' as 'EXACT' | 'DESCENDANTS'],
    applyForward: [false]
  });
  readonly annualBudgetForm = this.fb.group({
    year: [this.currentLabel.year, [Validators.required, Validators.min(2000), Validators.max(2100)]],
    name: ['', [Validators.maxLength(120)]],
    status: ['ACTIVE' as BudgetStatus, [Validators.required]],
    subBudgets: this.fb.array([this.createAnnualSubBudgetGroup()])
  });

  get annualSubBudgets(): FormArray {
    return this.annualBudgetForm.controls.subBudgets;
  }

  ngOnInit(): void {
    this.loadCategories();
    this.loadMembers();
    this.patchFilters(this.budgetsStore.loadPersistedFilters(this.accountId()));
    this.loadBudgets();
  }

  loadBudgets(): void {
    if (this.listFilterForm.invalid) {
      this.listFilterForm.markAllAsTouched();
      return;
    }

    const raw = this.listFilterForm.getRawValue();
    this.budgetsStore
      .loadBudgets(this.accountId(), {
        year: raw.year,
        status: raw.status ? (raw.status as BudgetStatus) : null,
        page: 0
      },
      { persist: true })
      .pipe(take(1))
      .subscribe({ error: () => undefined });
  }

  changePeriodSort(sort: BudgetPeriodSort): void {
    if (this.currentPeriodSort() === sort) {
      return;
    }

    this.budgetsStore
      .loadBudgets(this.accountId(), { sort, page: 0 }, { persist: true })
      .pipe(take(1))
      .subscribe({ error: () => undefined });
  }

  loadSelectedBudgetDetail(): void {
    if (this.periodForm.invalid) {
      this.periodForm.markAllAsTouched();
      return;
    }

    const raw = this.periodForm.getRawValue();
    this.budgetsStore
      .getBudgetDetail(this.accountId(), raw.year, raw.month, { persist: true })
      .pipe(take(1))
      .subscribe({
        next: () => this.viewMode.set('monthlyDetail'),
        error: () => undefined
      });
  }

  openBudgetDetail(budget: BudgetResponseDto): void {
    this.periodForm.patchValue({ year: budget.year, month: budget.month });
    this.budgetsStore
      .getBudgetDetail(this.accountId(), budget.year, budget.month, { persist: true })
      .pipe(take(1))
      .subscribe({
        next: () => this.viewMode.set('monthlyDetail'),
        error: () => undefined
      });
  }

  backToAnnualList(): void {
    this.viewMode.set('annualList');
  }

  openMonthlyConsolidated(): void {
    this.showMonthlyConsolidated.set(true);
  }

  closeMonthlyConsolidated(): void {
    this.showMonthlyConsolidated.set(false);
  }

  clearFilters(): void {
    this.patchFilters(this.budgetsStore.clearPersistedFilters(this.accountId()));
    this.viewMode.set('annualList');
    this.budgetsStore.selectedBudgetDetail.set(null);
    const raw = this.listFilterForm.getRawValue();
    this.budgetsStore
      .loadBudgets(
        this.accountId(),
        {
          year: raw.year,
          status: raw.status ? (raw.status as BudgetStatus) : null,
          page: 0
        },
        { persist: true }
      )
      .pipe(take(1))
      .subscribe({ error: () => undefined });
  }

  startUpsertBudget(budget?: BudgetResponseDto): void {
    if (!this.canWrite()) {
      return;
    }

    const detailBudget = this.budgetsStore.selectedBudgetDetail()?.budget;
    const source = budget ?? detailBudget;
    const period = this.periodForm.getRawValue();

    this.budgetForm.reset({
      year: source?.year ?? period.year,
      month: source?.month ?? period.month,
      name: source?.name ?? '',
      status: source?.status ?? 'ACTIVE'
    });
    this.editingBudgetId.set(source?.id ?? null);
    this.showBudgetForm.set(true);
    this.showAnnualBudgetForm.set(false);
  }

  cancelBudgetForm(): void {
    this.showBudgetForm.set(false);
    this.editingBudgetId.set(null);
  }

  startAnnualBudget(): void {
    if (!this.canWrite() || !this.expenseCategories().length) {
      return;
    }

    this.successMessage.set(null);
    this.annualBudgetError.set(null);
    this.showBudgetForm.set(false);
    this.editingBudgetId.set(null);
    this.showAnnualBudgetForm.set(true);
    this.resetAnnualBudgetForm();
  }

  startDuplicateBudget(): void {
    const source = this.budgetsStore.selectedBudgetDetail()?.budget;

    if (!source || !this.canWrite()) {
      return;
    }

    const target = this.nextPeriod(source.year, source.month);

    this.duplicateBudgetError.set(null);
    this.duplicateBudgetForm.reset({
      targetYear: target.year,
      targetMonth: target.month,
      name: source.name ?? ''
    });
    this.showDuplicateBudgetForm.set(true);
  }

  saveDuplicateBudget(): void {
    const source = this.budgetsStore.selectedBudgetDetail()?.budget;

    if (!source || this.duplicateBudgetForm.invalid || !this.canWrite()) {
      this.duplicateBudgetForm.markAllAsTouched();
      return;
    }

    const raw = this.duplicateBudgetForm.getRawValue();

    if (raw.targetYear === source.year && raw.targetMonth === source.month) {
      this.duplicateBudgetError.set('El mes destino debe ser diferente al presupuesto origen.');
      return;
    }

    const accountId = this.accountId();
    const inFlightKey = `duplicateBudget:${source.id}`;

    void confirmGuarded(
      this.inFlight,
      inFlightKey,
      () => this.dialog.confirm({ title: '¿Duplicar este presupuesto?', message: 'Se copiarán solo los subpresupuestos manuales activos. No se copiarán impactos ni ejecución.', confirmLabel: 'Duplicar presupuesto' }),
      () => this.accountId() === accountId && this.canWrite() && this.budgetsStore.selectedBudgetDetail()?.budget.id === source.id
    ).then((proceed) => {
      if (!proceed) {
        return;
      }

      this.successMessage.set(null);
      this.duplicateBudgetError.set(null);

      this.budgetsStore
        .duplicateBudget(accountId, source.year, source.month, {
          targetYear: raw.targetYear,
          targetMonth: raw.targetMonth,
          name: raw.name || null
        })
        .pipe(take(1), finalize(() => this.inFlight.delete(inFlightKey)))
        .subscribe({
          next: () => {
            this.periodForm.patchValue({ year: raw.targetYear, month: raw.targetMonth });
            this.listFilterForm.patchValue({ year: raw.targetYear });
            this.successMessage.set('Presupuesto duplicado correctamente.');
            this.cancelDuplicateBudgetForm();
          },
          error: () => undefined
        });
    });
  }

  cancelDuplicateBudgetForm(): void {
    this.showDuplicateBudgetForm.set(false);
    this.duplicateBudgetError.set(null);
  }

  saveAnnualBudget(): void {
    if (this.annualBudgetForm.invalid || !this.canWrite()) {
      this.annualBudgetForm.markAllAsTouched();
      return;
    }

    this.successMessage.set(null);
    this.annualBudgetError.set(null);
    const raw = this.annualBudgetForm.getRawValue();
    const request: CreateAnnualBudgetRequest = {
      year: raw.year,
      name: raw.name || null,
      status: raw.status,
      subBudgets: raw.subBudgets.map((item) => ({
        name: item.name,
        categoryId: item.categoryId || null,
        plannedAmount: item.plannedAmount,
        participantId: item.participantId ? Number(item.participantId) : null
      }))
    };

    this.budgetsStore
      .createAnnualBudget(this.accountId(), request)
      .pipe(take(1))
      .subscribe({
        next: (response) => {
          const monthToShow = raw.year === this.currentLabel.year ? this.currentLabel.month : 1;
          this.periodForm.patchValue({ year: raw.year, month: monthToShow });
          this.listFilterForm.patchValue({ year: raw.year });
          this.viewMode.set('annualList');
          const fallback = `Planificación anual lista: ${response.createdMonthCount ?? response.createdBudgets?.length ?? 0} meses creados y ${response.reusedMonthCount ?? 0} reutilizados.`;
          this.successMessage.set(response.message?.trim() || fallback);
          this.cancelAnnualBudgetForm();
        },
        error: () => undefined
      });
  }

  addAnnualSubBudget(): void {
    this.annualSubBudgets.push(this.createAnnualSubBudgetGroup());
  }

  removeAnnualSubBudget(index: number): void {
    if (this.annualSubBudgets.length <= 1) {
      return;
    }

    this.annualSubBudgets.removeAt(index);
  }

  cancelAnnualBudgetForm(): void {
    this.showAnnualBudgetForm.set(false);
    this.annualBudgetError.set(null);
  }

  saveBudget(): void {
    if (this.budgetForm.invalid || !this.canWrite()) {
      this.budgetForm.markAllAsTouched();
      return;
    }

    this.successMessage.set(null);
    const raw = this.budgetForm.getRawValue();

    this.budgetsStore
      .upsertBudget(this.accountId(), raw.year, raw.month, {
        name: raw.name || null,
        status: raw.status
      })
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.periodForm.patchValue({ year: raw.year, month: raw.month });
          this.listFilterForm.patchValue({ year: raw.year });
          this.viewMode.set('annualList');
          this.budgetsStore.selectedBudgetDetail.set(null);
          this.editingBudgetId.set(null);
          this.successMessage.set('Presupuesto mensual guardado.');
          this.showBudgetForm.set(false);
        },
        error: () => undefined
      });
  }

  startCreateSubBudget(): void {
    if (!this.canWrite() || !this.budgetsStore.selectedBudgetDetail()) {
      return;
    }

    this.editingSubBudget.set(null);
    this.subBudgetForm.reset({
      categoryId: null,
      name: '',
      plannedAmount: 0,
      participantId: this.canAssignGlobalSubBudget() ? '' : this.currentParticipantIdValue(),
      applyForward: false
    });
    this.showSubBudgetForm.set(true);
  }

  isParticipantSelected(key: string): boolean {
    const selected = this.participantFilter();

    return selected === null || selected.has(key);
  }

  toggleParticipantFilter(key: string): void {
    const allKeys = this.participantFilterOptions().map((option) => option.key);

    this.participantFilter.update((current) => {
      const next = current === null ? new Set(allKeys) : new Set(current);

      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }

      return next;
    });
  }

  clearParticipantFilter(): void {
    this.participantFilter.set(null);
  }

  matchesParticipantFilter(participantId?: number | null): boolean {
    const selected = this.participantFilter();

    if (selected === null) {
      return true;
    }

    const key = participantId == null ? 'GLOBAL' : String(participantId);

    return selected.has(key);
  }

  setSubBudgetSearch(search: string): void {
    this.subBudgetFilters.update((current) => ({ ...current, search }));
  }

  setSubBudgetCategory(rawCategoryId: string): void {
    const categoryId = rawCategoryId ? Number(rawCategoryId) : null;
    this.subBudgetFilters.update((current) => ({ ...current, categoryId }));
  }

  clearSubBudgetFilters(): void {
    this.subBudgetFilters.set({ search: '', categoryId: null });
  }

  startEditSubBudget(subBudget: SubBudgetResponseDto): void {
    if (!this.canMutateSubBudget(subBudget)) {
      return;
    }

    this.editingSubBudget.set(subBudget);
    this.subBudgetForm.reset({
      categoryId: subBudget.categoryId ?? null,
      name: subBudget.name,
      plannedAmount: subBudget.plannedAmount,
      participantId: subBudget.participantId?.toString() ?? '',
      categoryScope: subBudget.categoryScope ?? 'EXACT',
      applyForward: false
    });
    this.showSubBudgetForm.set(true);
  }

  saveSubBudget(): void {
    const detail = this.budgetsStore.selectedBudgetDetail();

    if (!detail || this.subBudgetForm.invalid || !this.canWrite()) {
      this.subBudgetForm.markAllAsTouched();
      return;
    }

    this.successMessage.set(null);
    const raw = this.subBudgetForm.getRawValue();
    const editing = this.editingSubBudget();
    const request = {
      categoryId: raw.categoryId || null,
      name: raw.name,
      plannedAmount: raw.plannedAmount,
      participantId: this.selectedParticipantId(raw.participantId),
      categoryScope: raw.categoryScope
    };

    if (raw.applyForward) {
      this.startForwardPreview(detail.budget.id, editing ? 'UPDATE' : 'CREATE', editing?.id ?? null, request);
      return;
    }

    const request$ = editing
      ? this.budgetsStore.updateSubBudget(this.accountId(), detail.budget.id, editing.id, request)
      : this.budgetsStore.createSubBudget(this.accountId(), detail.budget.id, request);

    request$.pipe(take(1)).subscribe({
      next: () => {
        this.successMessage.set(editing ? 'Subpresupuesto actualizado.' : 'Subpresupuesto creado.');
        this.cancelSubBudgetForm();
      },
      error: () => undefined
    });
  }

  deactivateSubBudget(subBudget: SubBudgetResponseDto): void {
    const detail = this.budgetsStore.selectedBudgetDetail();

    if (!detail || !this.canMutateSubBudget(subBudget)) {
      return;
    }

    const accountId = this.accountId();
    const inFlightKey = `deactivateSubBudget:${subBudget.id}`;

    void confirmGuarded(this.inFlight, inFlightKey, () => this.dialog.confirm({ title: '¿Desactivar este subpresupuesto?', message: subBudget.name, confirmLabel: 'Desactivar', destructive: true }), () => this.accountId() === accountId && this.budgetsStore.selectedBudgetDetail()?.budget.id === detail.budget.id && this.canMutateSubBudget(subBudget)).then((proceed) => {
      if (!proceed) {
        return;
      }

      this.budgetsStore
        .deactivateSubBudget(accountId, detail.budget.id, subBudget.id)
        .pipe(take(1), finalize(() => this.inFlight.delete(inFlightKey)))
        .subscribe({
          next: () => this.successMessage.set('Subpresupuesto desactivado.'),
          error: () => undefined
        });
    });
  }

  startDeleteForward(subBudget: SubBudgetResponseDto): void {
    const detail = this.budgetsStore.selectedBudgetDetail();

    if (!detail || !this.canMutateSubBudget(subBudget)) {
      return;
    }

    this.successMessage.set(null);
    this.startForwardPreview(detail.budget.id, 'DELETE', subBudget.id, null);
  }

  cancelSubBudgetForm(): void {
    this.showSubBudgetForm.set(false);
    this.editingSubBudget.set(null);
  }

  toggleForwardMonth(month: number): void {
    this.forwardSelectedMonths.update((current) => {
      const next = new Set(current);

      if (next.has(month)) {
        next.delete(month);
      } else {
        next.add(month);
      }

      return next;
    });
  }

  forwardIsSkippable(status: SubBudgetForwardMonthPlanResponse['status']): boolean {
    return status === 'SKIPPED_CLOSED' || status === 'SKIPPED_NO_BUDGET' || status === 'NO_CHANGE';
  }

  forwardStatusLabel(status: SubBudgetForwardMonthPlanResponse['status']): string {
    const labels: Record<SubBudgetForwardMonthPlanResponse['status'], string> = {
      WILL_CREATE: 'Se creara',
      WILL_UPDATE: 'Se actualizara',
      WILL_DEACTIVATE: 'Se desactivara',
      DIVERGES: 'Difiere del valor propuesto',
      NO_CHANGE: 'Sin cambios',
      SKIPPED_CLOSED: 'Omitido (mes cerrado)',
      SKIPPED_NO_BUDGET: 'Omitido (sin presupuesto)'
    };

    return labels[status];
  }

  confirmForwardApply(): void {
    const request = this.pendingForwardRequest;
    const budgetId = this.pendingForwardBudgetId;

    if (!request || budgetId == null) {
      return;
    }

    this.forwardBusy.set(true);
    const applyRequest: SubBudgetForwardApplyRequest = {
      ...request,
      months: Array.from(this.forwardSelectedMonths())
    };

    this.budgetsStore
      .applySubBudgetForward(this.accountId(), budgetId, applyRequest)
      .pipe(take(1))
      .subscribe({
        next: (response) => {
          this.forwardBusy.set(false);
          this.successMessage.set(this.forwardSummaryMessage(response));
          this.cancelForwardPreview();
          this.cancelSubBudgetForm();
        },
        error: () => this.forwardBusy.set(false)
      });
  }

  cancelForwardPreview(): void {
    this.forwardPlan.set(null);
    this.forwardAction.set(null);
    this.forwardSelectedMonths.set(new Set());
    this.pendingForwardRequest = null;
    this.pendingForwardBudgetId = null;
  }

  private startForwardPreview(
    budgetId: number,
    action: SubBudgetForwardAction,
    subBudgetId: number | null,
    request: { categoryId: number | null; name: string; plannedAmount: number; participantId: number | null } | null
  ): void {
    const forwardRequest: SubBudgetForwardRequest = {
      action,
      subBudgetId,
      categoryId: request?.categoryId ?? null,
      participantId: request?.participantId ?? null,
      name: request?.name ?? null,
      plannedAmount: request?.plannedAmount ?? null
    };

    this.budgetsStore
      .previewSubBudgetForward(this.accountId(), budgetId, forwardRequest)
      .pipe(take(1))
      .subscribe({
        next: (plan) => {
          this.pendingForwardRequest = forwardRequest;
          this.pendingForwardBudgetId = budgetId;
          this.forwardAction.set(action);
          this.forwardPlan.set(plan);
          this.forwardSelectedMonths.set(new Set(
            plan.months
              .slice(1)
              .filter((month) => !this.forwardIsSkippable(month.status))
              .map((month) => month.month)
          ));
        },
        error: () => undefined
      });
  }

  private forwardSummaryMessage(response: SubBudgetForwardApplyResponseDto): string {
    const applied = response.months.filter((month) => month.outcome === 'APPLIED').length;
    const skipped = response.months.length - applied;

    return skipped > 0 ? `Aplicado a ${applied} meses. ${skipped} meses omitidos.` : `Aplicado a ${applied} meses.`;
  }

  canMutateSubBudget(subBudget: SubBudgetResponseDto): boolean {
    return this.canWrite() && subBudget.sourceType === 'MANUAL';
  }

  subBudgetProgress(subBudget: SubBudgetResponseDto): number {
    if (subBudget.plannedAmount <= 0) {
      return subBudget.spentAmount > 0 ? 100 : 0;
    }

    return Math.max(0, Math.min(100, Math.round((subBudget.spentAmount / subBudget.plannedAmount) * 100)));
  }

  subBudgetPending(subBudget: SubBudgetResponseDto): number {
    return subBudget.plannedAmount - subBudget.spentAmount;
  }

  impactPending(impact: BudgetImpactResponseDto): number {
    return Math.max(0, impact.expectedAmount - impact.paidAmount);
  }

  monthLabel(month: number): string {
    return monthName(month);
  }

  categoryName(categoryId?: number | null): string {
    if (!categoryId) {
      return 'Sin categoría';
    }

    const category = this.expenseCategories().find((item) => item.id === categoryId);
    return category?.path || category?.name || `Categoría ${categoryId}`;
  }

  participantLabel(member: AccountMemberResponseDto): string {
    return member.displayName ? `${member.displayName} (${member.email})` : member.email;
  }

  subBudgetParticipantLabel(participantId?: number | null): string {
    if (!participantId) {
      return 'Global';
    }

    const member = this.accountMembers().find((item) => item.participantId === participantId);

    return member ? this.participantLabel(member) : `Participante ${participantId}`;
  }

  twoDigits(value: number): string {
    return value.toString().padStart(2, '0');
  }

  nextPeriod(year: number, month: number): { year: number; month: number } {
    return nextLabel({ year, month });
  }

  /** Etiqueta con rango: usa el snapshot del presupuesto si el backend lo devuelve; si no, calendario. */
  budgetPeriodText(budget: BudgetResponseDto): string {
    if (budget.periodStart && budget.periodEnd) {
      return formatPeriodLabel(
        {
          year: budget.year,
          month: budget.month,
          start: budget.periodStart,
          end: budget.periodEnd,
          days: 0,
          periodType: budget.periodType ?? 'CALENDAR_MONTH',
          transition: Boolean(budget.transition)
        },
        { alwaysRange: budget.periodType === 'FINANCIAL_CYCLE' }
      );
    }

    return `${this.monthLabel(budget.month)} ${budget.year}`;
  }

  budgetTypeLabel(budget: BudgetResponseDto): string {
    return budget.periodType === 'FINANCIAL_CYCLE' ? 'Ciclo financiero' : 'Calendario';
  }

  /** Vista previa del rango que tendría la etiqueta elegida (el backend resuelve el valor definitivo). */
  labelRangeHint(year: number | null | undefined, month: number | null | undefined): string {
    if (!year || !month || month < 1 || month > 12) {
      return '';
    }

    const period = this.periodStore.resolveDefault({ year, month });
    return this.periodStore.usesCycles()
      ? `${formatPeriodLabel(period, { alwaysRange: true })}${period.transition ? ' · transición' : ''}`
      : formatLabelOnly({ year, month });
  }

  friendlyError(code: string, fallback: string): string {
    const messages: Record<string, string> = {
      BUDGET_TARGET_ALREADY_EXISTS: 'Ya existe un presupuesto para el mes destino.',
      BUDGET_NOT_FOUND: 'No se encontró el presupuesto origen.',
      ACCOUNT_NOT_ACTIVE: 'La cuenta no permite modificar presupuestos.',
      BUDGET_ALREADY_ARCHIVED: 'El presupuesto está archivado.',
      ANNUAL_BUDGET_MONTH_ALREADY_EXISTS: COMMON_ERROR_TEXT.ANNUAL_BUDGET_MONTH_ALREADY_EXISTS,
      SUB_BUDGET_NOT_FOUND: 'El subpresupuesto no existe.',
      BUDGET_SUB_BUDGET_DUPLICATE: 'Ya existe un concepto con esa categoría, participante y nombre en este período.',
      BUDGET_CATEGORY_SCOPE_OVERLAP: 'La categoría se solapa con otra categoría padre o descendiente para este participante.',
      SUB_BUDGET_DERIVED_NOT_EDITABLE: 'Los subpresupuestos derivados no se editan manualmente.',
      SUB_BUDGET_SOURCE_NOT_EDITABLE: 'Los subpresupuestos derivados no se editan manualmente.',
      BUDGET_NOT_ACTIVE: 'El presupuesto de ese mes no está activo.',
      ACCOUNT_ADMIN_REQUIRED: 'Necesitas rol administrador para esta acción.',
      BUDGET_PERIOD_TYPE_CONFLICT: PERIOD_ERROR_MESSAGES['BUDGET_PERIOD_TYPE_CONFLICT'],
      BUDGET_PERIOD_OVERLAP: PERIOD_ERROR_MESSAGES['BUDGET_PERIOD_OVERLAP'],
      VALIDATION_ERROR: COMMON_ERROR_TEXT.VALIDATION_ERROR_FORM
    };

    return messages[code] ?? serverMessageOrGeneric(code, fallback);
  }

  private loadCategories(): void {
    this.catalogsApi
      .listCategories(this.accountId(), { type: 'EXPENSE', status: 'ACTIVE', size: 100, sort: 'name,asc' })
      .pipe(take(1))
      .subscribe({
        next: (page) => this.expenseCategories.set(page.content),
        error: () => this.expenseCategories.set([])
      });
  }

  private loadMembers(): void {
    this.accountsApi
      .listMembers(this.accountId())
      .pipe(take(1))
      .subscribe({
        next: (members) => this.accountMembers.set(members),
        error: () => this.accountMembers.set([])
      });
  }

  private patchFilters(filters: BudgetPersistedFilters): void {
    this.listFilterForm.patchValue({
      year: filters.year ?? filters.selectedYear,
      status: filters.status ?? 'ACTIVE'
    });
    this.periodForm.patchValue({
      year: filters.selectedYear,
      month: filters.selectedMonth
    });
  }

  private createAnnualSubBudgetGroup() {
    return this.fb.group({
      categoryId: [null as number | null],
      name: ['', [Validators.required, Validators.maxLength(150)]],
      plannedAmount: [0, [Validators.required, Validators.min(0.01)]],
      participantId: ['']
    });
  }

  private resetAnnualBudgetForm(): void {
    this.annualBudgetForm.patchValue({
      year: this.currentLabel.year,
      name: '',
      status: 'ACTIVE'
    });
    this.annualSubBudgets.clear();
    this.annualSubBudgets.push(this.createAnnualSubBudgetGroup());
  }

  private selectedParticipantId(value: string): number | null {
    const selectedParticipantId = value ? Number(value) : null;

    if (!selectedParticipantId) {
      return this.canAssignGlobalSubBudget() ? null : this.currentParticipantId();
    }

    const canAssign = this.assignableParticipants().some((member) => member.participantId === selectedParticipantId);

    return canAssign ? selectedParticipantId : this.currentParticipantId();
  }

  private currentParticipantIdValue(): string {
    return this.currentParticipantId()?.toString() ?? '';
  }

  private currentParticipantId(): number | null {
    return this.authStore.user()?.participantId ?? null;
  }
}
