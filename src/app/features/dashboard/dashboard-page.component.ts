import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, merge, switchMap } from 'rxjs';

import { AnalyticsStore } from '../../core/analytics/analytics.store';
import { localIsoDate, monthDateRange, monthName, monthsBetweenIso, parseIsoDate } from '../../core/periods/period-dates';
import { PeriodStore } from '../../core/periods/period.store';
import { formatPeriodLabel, formatPeriodRange, resolveSelectionPeriod } from '../../core/periods/period-resolver';
import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { AccountStore } from '../../core/state/account.store';
import {
  AccountMemberResponseDto,
  AnalyticsDashboardFilters,
  BudgetVsExpensesByCategoryItemDto,
  CashflowGroupBy,
  CashflowItemDto,
  CategoryAmountItemDto,
  CategoryAggregationLevel,
  CashflowSummaryResponseDto,
  CategoryResponseDto,
  IncomeBasis,
  IncomeBridge,
  PaymentMethodAmountItemDto,
  PaymentMethodResponseDto,
  PaymentMethodTypeAmountItemDto,
  PeriodSelection,
  PeriodType,
  ReconciliationAnalyticsSummary,
  ResolvedPeriod
} from '../../shared/models';
import { enumLabel } from '../../shared/ui/enum-labels';
import { PeriodSelectorComponent } from '../../shared/ui/period-selector/period-selector.component';
import { HelpButtonComponent } from '../../shared/dialog/help-button.component';
import { MoneyPipe, PercentEsPipe } from '../../shared/format/format.pipes';
import { formatMoney } from '../../shared/format/format';
import { serverMessageOrGeneric } from '../../core/errors/error-text';
import { formatDate } from '../../shared/format/format';

type PeriodPreset =
  | 'this-month'
  | 'last-month'
  | 'this-year'
  | 'last-3-months'
  | 'this-cycle'
  | 'last-cycle'
  | 'last-3-cycles';
type PeriodMode = PeriodPreset | 'custom';
type AdvancedFilterKey =
  | 'participantId'
  | 'expenseCategoryId'
  | 'incomeCategoryId'
  | 'paymentMethodId'
  | 'expenseStatus'
  | 'expensePaymentState'
  | 'incomeStatus'
  | 'expenseType'
  | 'debtState'
  | 'groupBy';
type DashboardTab = 'summary' | 'expenses' | 'debts' | 'budget';
type AdvancedFilter =
  | 'participant'
  | 'expenseCategory'
  | 'incomeCategory'
  | 'paymentMethod'
  | 'expenseStatus'
  | 'expensePaymentState'
  | 'incomeStatus'
  | 'expenseType'
  | 'debtState'
  | 'groupBy';

@Component({
  selector: 'ef-dashboard-page',
  standalone: true,
  imports: [PercentEsPipe, MoneyPipe, HelpButtonComponent, ReactiveFormsModule, RouterLink, PeriodSelectorComponent],
  styleUrl: './dashboard-page.component.scss',
  template: `
    <section class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Resumen general</h1>
          <p class="page-subtitle">Exploración financiera de la cuenta {{ accountId() }}.</p>
          <p class="page-subtitle" data-testid="financial-flows-note">
            Nota: el «consumo conceptual» (legado) de este dashboard no es igual al consumo económico.
            <a [routerLink]="['/app/accounts', accountId(), 'financial-flows']" data-testid="financial-flows-link">Ver Flujos financieros</a>
          </p>
          <p class="page-subtitle"><a [routerLink]="['/app/accounts', accountId(), 'forecasts']" data-testid="forecasts-link">Ver proyecciones financieras</a></p>
        </div>
        @if (accountStore.selectedAccountArchived()) {
          <span class="permission-note">Cuenta archivada: lectura habilitada</span>
        }
      </div>

      <form class="panel filters-panel" [formGroup]="filtersForm" (ngSubmit)="loadDashboard()">
        <div class="period-bar">
          <div class="period-chips" role="group" aria-label="Período">
            @for (preset of periodPresets; track preset.id) {
              <button
                type="button"
                class="chip"
                [class.active]="periodMode() === preset.id"
                [attr.aria-pressed]="periodMode() === preset.id"
                (click)="selectPeriod(preset.id)"
              >
                {{ preset.label }}
              </button>
            }
            <button
              type="button"
              class="chip"
              [class.active]="periodMode() === 'custom'"
              [attr.aria-pressed]="periodMode() === 'custom'"
              (click)="selectPeriod('custom')"
            >
              Personalizado
            </button>
          </div>
          <div class="period-actions">
            <span class="period-summary">{{ periodSummary() }}</span>
            <button
              type="button"
              class="icon-button"
              title="Recargar datos"
              aria-label="Recargar datos"
              [disabled]="analyticsStore.loading()"
              (click)="loadDashboard()"
            >
              &#x21bb;
            </button>
            <button
              type="button"
              class="secondary-button"
              [attr.aria-expanded]="advancedOpen()"
              (click)="advancedOpen.update(toggle)"
            >
              Filtros@if (activeFilterChips().length) { ({{ activeFilterChips().length }}) }
            </button>
          </div>
        </div>

        @if (periodMode() === 'custom') {
          <div class="filters custom-period" aria-label="Período personalizado">
            <ef-period-selector
              class="custom-period-selector"
              [nullable]="true"
              ariaLabel="Período específico"
              [selection]="customSelection()"
              (selectionChange)="onCustomSelection($event)"
            />
            <label>
              <span>Desde</span>
              <input type="date" formControlName="from">
            </label>
            <label>
              <span>Hasta</span>
              <input type="date" formControlName="to">
            </label>
          </div>
        }

        @if (activeFilterChips().length) {
          <div class="active-filters" aria-label="Filtros activos">
            @for (chip of activeFilterChips(); track chip.key) {
              <span class="filter-chip">
                {{ chip.label }}
                <button type="button" [attr.aria-label]="'Quitar filtro ' + chip.label" (click)="removeFilter(chip.key)">&#x2715;</button>
              </span>
            }
            <button type="button" class="link-button" (click)="clearAdvancedFilters()">Limpiar filtros</button>
          </div>
        }

        @if (advancedOpen()) {
          <div class="advanced-filters">
            @if (advancedFilterVisible('participant')) { <label>
              <span>Participante</span>
              <select formControlName="participantId">
                <option value="">Todos</option>
                @for (member of members(); track member.participantId) {
                  <option [value]="member.participantId">{{ member.displayName }}</option>
                }
              </select>
            </label> }
            @if (advancedFilterVisible('expenseCategory')) { <label>
              <span>Categoría gasto</span>
              <select formControlName="expenseCategoryId">
                <option value="">Todas</option>
                @for (category of expenseCategories(); track category.id) {
                  <option [value]="category.id">{{ category.name }}</option>
                }
              </select>
            </label> }
            @if (advancedFilterVisible('incomeCategory')) { <label>
              <span>Categoría ingreso</span>
              <select formControlName="incomeCategoryId">
                <option value="">Todas</option>
                @for (category of incomeCategories(); track category.id) {
                  <option [value]="category.id">{{ category.name }}</option>
                }
              </select>
            </label> }
            @if (advancedFilterVisible('paymentMethod')) { <label>
              <span>Medio de pago</span>
              <select formControlName="paymentMethodId">
                <option value="">Todos</option>
                @for (method of paymentMethods(); track method.id) {
                  <option [value]="method.id">{{ method.name }}</option>
                }
              </select>
            </label> }
            @if (advancedFilterVisible('expenseStatus')) { <label>
              <span>Estado del gasto</span>
              <select formControlName="expenseStatus">
                <option value="">Todos</option>
                <option value="ACTIVE">{{ enumLabel('ACTIVE') }}</option>
                <option value="CANCELLED">{{ enumLabel('CANCELLED') }}</option>
              </select>
            </label> }
            @if (advancedFilterVisible('expensePaymentState')) { <label>
              <span>Estado pago gasto</span>
              <select formControlName="expensePaymentState">
                <option value="">Todos</option>
                <option value="PENDING">{{ enumLabel('PENDING') }}</option>
                <option value="PARTIAL">{{ enumLabel('PARTIAL') }}</option>
                <option value="IN_POCKET">{{ enumLabel('IN_POCKET') }}</option>
                <option value="PAID">{{ enumLabel('PAID') }}</option>
              </select>
            </label> }
            @if (advancedFilterVisible('incomeStatus')) { <label>
              <span>Estado del ingreso</span>
              <select formControlName="incomeStatus">
                <option value="">Todos</option>
                <option value="ACTIVE">{{ enumLabel('ACTIVE') }}</option>
                <option value="CANCELLED">{{ enumLabel('CANCELLED') }}</option>
              </select>
            </label> }
            @if (advancedFilterVisible('expenseType')) { <label>
              <span>Tipo gasto</span>
              <select formControlName="expenseType">
                <option value="">Todos</option>
                <option value="SIMPLE">{{ enumLabel('SIMPLE') }}</option>
                <option value="INSTALLMENT">{{ enumLabel('INSTALLMENT') }}</option>
              </select>
            </label> }
            @if (advancedFilterVisible('debtState')) { <label><span>Estado de deuda</span><select formControlName="debtState"><option value="ACTIVE">Activas</option><option value="PAID">Pagadas</option><option value="CANCELLED">Canceladas</option><option value="ALL">Todas</option></select></label> }
            @if (advancedFilterVisible('groupBy')) { <label>
              <span>Agrupar por período</span>
              <select formControlName="groupBy">
                @for (group of groupByOptions; track group) {
                  <option [value]="group">{{ enumLabel(group) }}</option>
                }
              </select>
            </label> }
            <label>
              <span>Agregacion por categoría</span>
              <select formControlName="categoryAggregationLevel">
                <option value="LEAF">Hojas</option>
                <option value="ROOT">Raices</option>
                <option value="TREE">Arbol</option>
              </select>
            </label>
          </div>
        }
      </form>

      @if (localError(); as error) {
        <div class="panel error-panel" role="alert">{{ error }}</div>
      }

      @if (analyticsStore.error(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ friendlyError(error.code, error.message) }}</span>
          <button type="button" (click)="loadDashboard()">Reintentar</button>
        </div>
      }

      @if (analyticsStore.loading()) {
        <div class="skeleton-grid" aria-label="Cargando dashboard">
          @for (item of skeletonItems; track item) {
            <span class="skeleton-card"></span>
          }
        </div>
      }

      @if (analyticsStore.isEmpty() && !analyticsStore.loading()) {
        <div class="panel empty-state">
          <h2>Sin movimientos para este rango</h2>
          <p>Cuando existan ingresos, pagos, gastos o compras en cuotas, el resumen general los mostrará aquí.</p>
        </div>
      }

      <nav class="dashboard-tabs" role="tablist" aria-label="Secciones del dashboard">
        @for (tab of dashboardTabs; track tab.id) {
          <button
            type="button"
            role="tab"
            [class.active]="activeDashboardTab() === tab.id"
            [attr.aria-selected]="activeDashboardTab() === tab.id"
            (click)="activeDashboardTab.set(tab.id)"
          >
            {{ tab.label }}
          </button>
        }
      </nav>

      @switch (activeDashboardTab()) {
        @case ('summary') {
          @if (analyticsStore.cashflowSummary(); as cashflow) {
            <section class="dashboard-section" [attr.aria-label]="cashflowTitle(cashflow)">
              <div class="section-heading">
                <div>
                  <h2>{{ cashflowTitle(cashflow) }}</h2>
                  <span>{{ periodRangeText(cashflow.from, cashflow.to) }}</span>
                </div>
                <span class="badge">{{ assignedBasis(cashflow) ? 'Ingresos por período financiero asignado' : 'Caja real: fecha de recepción' }}</span>
              </div>
              @if (!assignedBasis(cashflow) && bridgeNote(cashflow.incomeBridge); as legacyNote) {
                <p class="basis-note" role="note">{{ legacyNote }}</p>
              }
              <div class="kpi-grid">
                <article class="metric-card">
                  <span>{{ assignedBasis(cashflow) ? 'Ingresos del período (asignados)' : 'Ingresos recibidos' }}</span>
                  <strong>{{ cashflow.totalIncome | money }}</strong>
                </article>
                <article class="metric-card">
                  <span>Gastos pagados</span>
                  <strong>{{ cashflow.totalSimpleExpenseOutflow | money }}</strong>
                </article>
                <article class="metric-card">
                  <span>Pagos de deuda</span>
                  <strong>{{ cashflow.totalDebtPaymentOutflow | money }}</strong>
                </article>
                <article class="metric-card">
                  <span>Pagos de deuda ya descontados del ingreso</span>
                  <strong>{{ cashflow.totalDebtPaymentAlreadyWithheld | money }}</strong>
                  <small>Reducen la deuda pero no se restan de nuevo del neto.</small>
                </article>
                <article class="metric-card">
                  <span>Salida total</span>
                  <strong>{{ cashflow.totalOutflow | money }}</strong>
                </article>
                <article class="metric-card" [class.positive]="cashflow.netCashflow >= 0" [class.negative]="cashflow.netCashflow < 0">
                  <span>{{ assignedBasis(cashflow) ? 'Neto del período' : 'Neto de caja' }}</span>
                  <strong>{{ cashflow.netCashflow | money }}</strong>
                </article>
              </div>
              @if (assignedBasis(cashflow) && cashflow.receivedIncome !== null && cashflow.receivedIncome !== undefined) {
                <div class="secondary-cash" data-testid="real-cash">
                  <h3>Caja real (fecha de recepción)</h3>
                  <div class="kpi-grid">
                    <article class="metric-card">
                      <span>Ingresos recibidos en el rango</span>
                      <strong>{{ cashflow.receivedIncome | money }}</strong>
                    </article>
                    <article class="metric-card" [class.positive]="receivedNet(cashflow) >= 0" [class.negative]="receivedNet(cashflow) < 0">
                      <span>Neto de caja</span>
                      <strong>{{ receivedNet(cashflow) | money }}</strong>
                    </article>
                  </div>
                  @if (bridgeNote(cashflow.incomeBridge); as note) {
                    <p class="basis-note" role="note">{{ note }}</p>
                  }
                </div>
              }
              @if (hasReconciliation(cashflow.reconciliation); as reconciliation) {
                <p class="reconciliation-help" data-testid="reconciliation-help">
                  <span>Conciliaciones con pagos de deuda</span>
                  <ef-help-button title="Conciliaciones gasto ↔ pago de deuda" [message]="reconciliationHelp(reconciliation)" />
                </p>
              }
            </section>
          }

          @if (analyticsStore.expenseSummary(); as expenses) {
            <section class="dashboard-section" aria-label="Gastos conceptuales">
              <div class="section-heading">
                <div>
                  <h2>Compras y gastos conceptuales</h2>
                  <span>{{ expenses.from }} a {{ expenses.to }}</span>
                </div>
                <span class="badge muted-badge">Incluye cuotas</span>
              </div>
              <div class="kpi-grid">
                <article class="metric-card">
                  <span>Gastos simples</span>
                  <strong>{{ expenses.totalSimpleExpenses | money }}</strong>
                </article>
                <article class="metric-card">
                  <span>Compras cuotas (importe original)</span>
                  <strong>{{ expenses.totalInstallmentPurchases | money }}</strong>
                  <small class="hint">Es el importe original de las compras a cuotas, no el capital pendiente.</small>
                </article>
                <article class="metric-card">
                  <span>Total conceptual</span>
                  <strong>{{ expenses.totalExpensesConceptual | money }}</strong>
                </article>
                <article class="metric-card">
                  <span>Cantidad gastos</span>
                  <strong>{{ expenses.expensesCount }}</strong>
                </article>
              </div>
            </section>
          }
        }

        @case ('expenses') {
          <div class="dashboard-grid">
            <section class="panel breakdown-panel">
              <div class="section-heading">
                <h2>Gastos por categoría</h2>
                @if (analyticsStore.expensesByCategory(); as breakdown) {
                  <span>{{ breakdown.from }} a {{ breakdown.to }}</span>
                }
              </div>
              @if (analyticsStore.expensesByCategory()?.items?.length) {
                <div class="breakdown-list">
                  @for (item of analyticsStore.expensesByCategory()?.items ?? []; track item.categoryId) {
                    <article class="breakdown-row">
                      <div class="row-heading">
                        <strong>{{ item.categoryName }}</strong>
                        <span>{{ item.count }} registros</span>
                      </div>
                      <div class="bar-track">
                        <span [style.width.%]="categoryPercent(item, analyticsStore.expensesByCategory()?.items ?? [])"></span>
                      </div>
                      <strong>{{ item.amount | money }}</strong>
                    </article>
                  }
                </div>
              } @else {
                <p class="muted">No hay gastos por categoría para este rango.</p>
              }
            </section>

            <section class="panel breakdown-panel">
              <div class="section-heading">
                <h2>Gastos por medio de pago</h2>
                @if (analyticsStore.expensesByPaymentMethod(); as breakdown) {
                  <span>{{ breakdown.from }} a {{ breakdown.to }}</span>
                }
              </div>
              @if (analyticsStore.expensesByPaymentMethod()?.items?.length) {
                <div class="breakdown-list">
                  @for (item of analyticsStore.expensesByPaymentMethod()?.items ?? []; track item.paymentMethodId ?? item.paymentMethodName) {
                    <article class="breakdown-row payment">
                      <div class="row-heading">
                        <strong>{{ item.paymentMethodName }}</strong>
                        <span>{{ item.count }} registros</span>
                      </div>
                      <div class="bar-track">
                        <span [style.width.%]="paymentMethodPercent(item, analyticsStore.expensesByPaymentMethod()?.items ?? [])"></span>
                      </div>
                      <strong>{{ item.amount | money }}</strong>
                    </article>
                  }
                </div>
              } @else {
                <p class="muted">No hay gastos por medio de pago para este rango.</p>
              }
            </section>

            <section class="panel breakdown-panel">
              <div class="section-heading">
                <h2>Gastos por tipo de medio de pago</h2>
                @if (analyticsStore.expensesByPaymentMethodType(); as breakdown) {
                  <span>{{ breakdown.from }} a {{ breakdown.to }}</span>
                }
              </div>
              @if (analyticsStore.expensesByPaymentMethodType()?.items?.length) {
                <div class="breakdown-list">
                  @for (item of analyticsStore.expensesByPaymentMethodType()?.items ?? []; track item.paymentMethodType) {
                    <article class="breakdown-row payment-type">
                      <div class="row-heading">
                        <strong>{{ enumLabel(item.paymentMethodType) }}</strong>
                        <span>{{ item.count }} registros</span>
                      </div>
                      <div class="bar-track">
                        <span [style.width.%]="paymentMethodTypePercent(item, analyticsStore.expensesByPaymentMethodType()?.items ?? [])"></span>
                      </div>
                      <strong>{{ item.amount | money }}</strong>
                    </article>
                  }
                </div>
              } @else {
                <p class="muted">No hay gastos por tipo de medio de pago para este rango.</p>
              }
            </section>

            <section class="panel breakdown-panel">
              <div class="section-heading">
                <h2>Ingresos por categoría</h2>
                @if (analyticsStore.incomesByCategory(); as breakdown) {
                  <span>{{ breakdown.from }} a {{ breakdown.to }}</span>
                }
              </div>
              <label class="basis-select">
                <span>Ver por</span>
                <select [formControl]="filtersForm.controls.incomeBasis" aria-label="Base de los ingresos por categoría">
                  <option value="ASSIGNED">Período asignado</option>
                  <option value="RECEIVED">Fecha de recepción</option>
                </select>
              </label>
              @if (filtersForm.controls.incomeBasis.value === 'ASSIGNED') {
                <span class="basis-help" data-testid="income-basis-rule">
                  <ef-help-button title="Ingresos por período asignado" message="Con «Período asignado», un ingreso con período asignado cuenta en la fecha de inicio de ese período. Si el rango no abarca períodos completos, puede no aparecer aunque se solape con su período." />
                </span>
              }
              @if (bridgeNote(analyticsStore.incomesByCategory()?.incomeBridge); as note) {
                <p class="basis-note" role="note">{{ note }}</p>
              }
              @if (analyticsStore.incomesByCategory()?.items?.length) {
                <div class="breakdown-list">
                  @for (item of analyticsStore.incomesByCategory()?.items ?? []; track item.categoryId) {
                    <article class="breakdown-row income">
                      <div class="row-heading">
                        <strong>{{ item.categoryName }}</strong>
                        <span>{{ item.count }} registros</span>
                      </div>
                      <div class="bar-track">
                        <span [style.width.%]="categoryPercent(item, analyticsStore.incomesByCategory()?.items ?? [])"></span>
                      </div>
                      <strong>{{ item.amount | money }}</strong>
                    </article>
                  }
                </div>
              } @else {
                <p class="muted">No hay ingresos por categoría para este rango.</p>
              }
            </section>
          </div>
        }

        @case ('debts') {
          @if (analyticsStore.debtAnalytics(); as debtData) {
            <section class="dashboard-section" aria-label="Análisis de deudas">
              <div class="section-heading"><div><h2>Análisis de deudas</h2><span>{{ debtData.from }} a {{ debtData.to }}</span></div><span class="badge">{{ debtData.state }}</span></div>
              <div class="kpi-grid">
                <article class="metric-card"><span>Valor original</span><strong>{{ debtData.summary.originalAmount | money }}</strong></article>
                <article class="metric-card"><span>Saldo pendiente actual</span><strong>{{ debtData.summary.remainingAmount | money }}</strong><small class="current-note">A hoy; no es el saldo al cierre del período consultado.</small></article>
                <article class="metric-card"><span>Capital pagado</span><strong>{{ debtData.summary.capitalPaid | money }}</strong></article>
                <article class="metric-card"><span>Intereses pagados</span><strong>{{ debtData.summary.interestPaid | money }}</strong></article>
                <article class="metric-card"><span>Total pagado</span><strong>{{ debtData.summary.totalPaid | money }}</strong></article>
                <article class="metric-card"><span>Deudas</span><strong>{{ debtData.summary.debtsCount }}</strong><small>Estado actual: activas {{ debtData.summary.activeDebtsCount }} · pagadas {{ debtData.summary.paidDebtsCount }} · canceladas {{ debtData.summary.cancelledDebtsCount }}</small></article>
              </div>
            </section>
            <div class="dashboard-grid">
              <section class="panel breakdown-panel"><div class="section-heading"><h2>Pagos por período</h2><span>{{ debtData.groupBy }}</span></div>
                @if (debtData.periods.length) { @for (period of debtData.periods; track period.period) { <article class="timeline-row"><div class="row-heading"><strong>{{ period.period }}</strong><span>{{ period.totalPaid | money }}</span></div><div class="timeline-detail"><span>Capital {{ period.capitalPaid | money }}</span><span>Intereses {{ period.interestPaid | money }}</span></div><div class="bar-track"><span [style.width.%]="debtPercent(period.totalPaid, debtData.periods)"></span></div></article> } } @else { <p class="muted">No hay pagos reales para graficar en este rango.</p> }
              </section>
              <section class="panel breakdown-panel"><div class="section-heading"><h2>Detalle por deuda</h2><span>{{ debtData.debts.length }} registros</span></div>
                @if (debtData.debts.length) { @for (debt of debtData.debts; track debt.debtId) { <article class="breakdown-row"><div class="row-heading"><strong>{{ debt.name }}</strong><span>{{ debt.state }} · {{ debt.paymentsCount }} pagos</span></div><div class="timeline-detail"><span>Original {{ debt.originalAmount | money }}</span><span>Saldo actual {{ debt.remainingAmount | money }}</span></div><div class="timeline-detail"><span>Capital {{ debt.capitalPaid | money }}</span><span>Intereses {{ debt.interestPaid | money }}</span><span>{{ debt.paidPercentage | percentEs }}</span></div></article> } } @else { <p class="muted">No hay deudas para este filtro y rango.</p> }
              </section>
            </div>
          } @else { <section class="panel empty-state"><p class="muted">No hay datos de deudas.</p></section> }
        }

        @case ('budget') {
          <section class="panel budget-comparison-panel" aria-label="Presupuesto vs gastos por categoría">
            @if (monthlyBudgetComparisonPeriod(); as period) {
              <div class="section-heading">
                <div>
                  <h2>Presupuesto vs gastos por categoría</h2>
                  <span>{{ budgetPeriodDetail(period) }}</span>
                </div>
                <span class="badge">{{ budgetPeriodBadge(period) }}</span>
              </div>
              @if (budgetMismatchNotice(period); as notice) {
                <p class="panel warning-panel budget-mismatch" role="alert">{{ notice }}</p>
              }

              @if (analyticsStore.loading()) {
                <p class="muted">Cargando comparacion de presupuesto...</p>
              } @else if (analyticsStore.budgetVsExpensesByCategory(); as comparison) {
                @if (comparison.length) {
                  <p class="scroll-hint">Desliza para ver toda la tabla &#8594;</p>
                  <div class="comparison-table" role="table" aria-label="Comparacion de presupuesto y gasto conceptual">
                    <div class="comparison-row comparison-head" role="row">
                      <span role="columnheader">Categoría</span>
                      <span role="columnheader">Presupuestado</span>
                      <span role="columnheader">Gastado</span>
                      <span role="columnheader">Restante</span>
                      <span role="columnheader">Ejecucion</span>
                    </div>
                    @for (item of comparison; track item.categoryId) {
                      <div class="comparison-row" [class.overrun]="item.remainingAmount < 0" role="row">
                        <strong role="cell">{{ item.categoryName }}</strong>
                        <span role="cell">{{ item.budgetedAmount | money }}</span>
                        <span role="cell">{{ item.spentAmount | money }}</span>
                        <span role="cell" [class.negative-text]="item.remainingAmount < 0">
                          {{ item.remainingAmount | money }}
                          @if (item.remainingAmount < 0) {
                            <em class="negative-text">Sobre-ejecucion</em>
                          }
                        </span>
                        <span role="cell">
                          @if (item.executionPercentage === null || item.executionPercentage === undefined) {
                            <span class="muted">Sin presupuesto</span>
                          } @else {
                            {{ item.executionPercentage | percentEs }}
                            <span class="bar-track comparison-progress" aria-hidden="true">
                              <span [style.width.%]="executionBarPercent(item)"></span>
                            </span>
                          }
                        </span>
                      </div>
                    }
                  </div>
                } @else {
                  <p class="muted">No hay presupuesto ni gastos por categoría para este mes.</p>
                }
              } @else {
                <p class="muted">No hay datos de comparacion para este mes.</p>
              }
            } @else {
              <div class="section-heading">
                <div>
                  <h2>Presupuesto vs gastos por categoría</h2>
                  <span>Comparacion mensual</span>
                </div>
                <span class="badge muted-badge">Mes especifico</span>
              </div>
              <p class="muted">La comparacion contra presupuesto esta disponible para un mes especifico.</p>
            }
          </section>
        }
      }
    </section>
  `
})
export class DashboardPageComponent implements OnInit {
  /** Explicación breve (con los cinco importes) que se muestra en la ayuda de conciliaciones. */
  protected reconciliationHelp(r: ReconciliationAnalyticsSummary): string {
    const m = (v: number) => formatMoney(v, { fractionDigits: 'auto' });
    return [
      'Si un gasto registrado corresponde a un pago de deuda, se concilian para no contar el mismo dinero dos veces en la caja.',
      '',
      `• Gastos originales conciliados: ${m(r.reconciledExpensesAmount)}`,
      `• Duplicidad de caja eliminada: ${m(r.cashDuplicateRemovedAmount)}`,
      `• Excedente realmente pagado (sigue en caja): ${m(r.excessPaidAmount)}`,
      `• Diferencia de registro descartada (gasto mayor que el pago): ${m(r.recordDifferenceAmount)}`,
      `• Pago mayor que el gasto (queda en caja y deuda): ${m(r.paymentAboveExpenseAmount)}`,
      '',
      'Son importes informativos e independientes: no se suman entre sí. El neto puede subir al quitar duplicados; no equivale al saldo bancario.'
    ].join('\n');
  }

  /** Returns the reconciliation summary only when at least one amount is greater than zero (otherwise nothing is shown). */
  protected hasReconciliation(summary: ReconciliationAnalyticsSummary | null | undefined): ReconciliationAnalyticsSummary | null {
    if (!summary) {
      return null;
    }

    const values = [
      summary.reconciledExpensesAmount,
      summary.cashDuplicateRemovedAmount,
      summary.excessPaidAmount,
      summary.recordDifferenceAmount,
      summary.paymentAboveExpenseAmount
    ];

    return values.some((value) => Number(value) > 0) ? summary : null;
  }

  protected readonly analyticsStore = inject(AnalyticsStore);
  protected readonly accountStore = inject(AccountStore);
  protected readonly enumLabel = enumLabel;
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly catalogsApi = inject(CatalogsApiService);
  private readonly periodStore = inject(PeriodStore);
  private readonly loadRequests = new Subject<{ filters: AnalyticsDashboardFilters; persist: boolean }>();

  private readonly calendarPresets: { id: PeriodPreset; label: string }[] = [
    { id: 'this-month', label: 'Este mes' },
    { id: 'last-month', label: 'Mes anterior' },
    { id: 'last-3-months', label: 'Últimos 3 meses' },
    { id: 'this-year', label: 'Este año' }
  ];
  private readonly cyclePresets: { id: PeriodPreset; label: string }[] = [
    { id: 'this-cycle', label: 'Ciclo actual' },
    { id: 'last-cycle', label: 'Ciclo anterior' },
    { id: 'last-3-cycles', label: 'Últimos 3 ciclos' },
    { id: 'this-year', label: 'Este año' }
  ];

  /** Cuentas con ciclo financiero ven presets de ciclo; en modo calendario nada cambia. */
  get periodPresets(): { id: PeriodPreset; label: string }[] {
    return this.periodStore.usesCycles() ? this.cyclePresets : this.calendarPresets;
  }
  readonly periodMode = signal<PeriodMode>('this-month');
  readonly members = signal<AccountMemberResponseDto[]>([]);
  readonly expenseCategories = signal<CategoryResponseDto[]>([]);
  readonly incomeCategories = signal<CategoryResponseDto[]>([]);
  readonly paymentMethods = signal<PaymentMethodResponseDto[]>([]);
  private readonly baseGroupByOptions: CashflowGroupBy[] = ['DAY', 'WEEK', 'MONTH'];

  get groupByOptions(): CashflowGroupBy[] {
    return this.periodStore.usesCycles() ? [...this.baseGroupByOptions, 'CYCLE'] : this.baseGroupByOptions;
  }
  readonly dashboardTabs: { id: DashboardTab; label: string }[] = [
    { id: 'summary', label: 'Resumen' },
    { id: 'expenses', label: 'Gastos' },
    { id: 'debts', label: 'Deudas' },
    { id: 'budget', label: 'Presupuesto' }
  ];
  readonly skeletonItems = Array.from({ length: 6 }, (_, index) => index);
  /** Selección del selector de período del bloque «Personalizado» (calendario / ciclo / retrospectivo). */
  readonly customSelection = signal<PeriodSelection>({
    periodType: 'CALENDAR_MONTH',
    year: null,
    month: null,
    cycleStartDay: 15
  });
  readonly advancedOpen = signal(false);
  readonly activeDashboardTab = signal<DashboardTab>('summary');
  readonly localError = signal<string | null>(null);
  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly toggle = (value: boolean) => !value;
  readonly filtersForm = this.fb.group({
    from: ['', [Validators.required]],
    to: ['', [Validators.required]],
    specificYear: [''],
    specificMonth: [''],
    participantId: [''],
    expenseCategoryId: [''],
    incomeCategoryId: [''],
    paymentMethodId: [''],
    expenseStatus: [''],
    expensePaymentState: [''],
    incomeStatus: [''],
    expenseType: [''],
    groupBy: ['MONTH' as CashflowGroupBy, [Validators.required]],
    categoryAggregationLevel: ['LEAF' as CategoryAggregationLevel, [Validators.required]],
    debtState: ['ACTIVE'],
    incomeBasis: ['ASSIGNED' as IncomeBasis]
  });

  constructor() {
    this.loadRequests
      .pipe(
        switchMap(({ filters, persist }) =>
          (persist
            ? this.analyticsStore.applyFilters(this.accountId(), filters)
            : this.analyticsStore.applyFilters(this.accountId(), filters, { persist: false })
          ).pipe(catchError(() => EMPTY))
        ),
        takeUntilDestroyed()
      )
      .subscribe();

    const controls = this.filtersForm.controls;
    merge(
      controls.from.valueChanges,
      controls.to.valueChanges,
      controls.participantId.valueChanges,
      controls.expenseCategoryId.valueChanges,
      controls.incomeCategoryId.valueChanges,
      controls.paymentMethodId.valueChanges,
      controls.expenseStatus.valueChanges,
      controls.expensePaymentState.valueChanges,
      controls.incomeStatus.valueChanges,
      controls.expenseType.valueChanges,
      controls.groupBy.valueChanges,
      controls.debtState.valueChanges,
      controls.incomeBasis.valueChanges
    )
      .pipe(debounceTime(400), takeUntilDestroyed())
      .subscribe(() => this.autoApply());

    merge(controls.from.valueChanges, controls.to.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.syncSpecificMonthFromRange());

    merge(controls.specificYear.valueChanges, controls.specificMonth.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.filtersForm.getRawValue().specificYear) {
          this.applySpecificPeriod();
        }
      });
  }

  ngOnInit(): void {
    this.patchFiltersForm(this.analyticsStore.loadPersistedFilters(this.accountId()));
    this.loadFilterOptions();
    this.loadDashboard();
  }

  selectPeriod(mode: PeriodMode): void {
    if (mode === 'custom') {
      this.periodMode.set('custom');
      return;
    }

    const range = this.presetRange(mode);
    this.filtersForm.patchValue(range, { emitEvent: false });
    this.syncSpecificMonthFromRange();
    this.periodMode.set(mode);
    this.localError.set(null);
    this.loadDashboard();
  }

  periodSummary(): string {
    const raw = this.filtersForm.getRawValue();
    return raw.from && raw.to ? `${formatDate(raw.from)} → ${formatDate(raw.to)}` : '';
  }

  activeFilterChips(): { key: AdvancedFilterKey; label: string }[] {
    const raw = this.filtersForm.getRawValue();
    const chips: { key: AdvancedFilterKey; label: string }[] = [];
    const add = (key: AdvancedFilterKey, label: string) => chips.push({ key, label });

    if (raw.participantId) {
      add('participantId', `Participante: ${this.members().find((item) => String(item.participantId) === raw.participantId)?.displayName ?? `#${raw.participantId}`}`);
    }
    if (raw.expenseCategoryId) {
      add('expenseCategoryId', `Categoría gasto: ${this.expenseCategories().find((item) => String(item.id) === raw.expenseCategoryId)?.name ?? `#${raw.expenseCategoryId}`}`);
    }
    if (raw.incomeCategoryId) {
      add('incomeCategoryId', `Categoría ingreso: ${this.incomeCategories().find((item) => String(item.id) === raw.incomeCategoryId)?.name ?? `#${raw.incomeCategoryId}`}`);
    }
    if (raw.paymentMethodId) {
      add('paymentMethodId', `Medio de pago: ${this.paymentMethods().find((item) => String(item.id) === raw.paymentMethodId)?.name ?? `#${raw.paymentMethodId}`}`);
    }
    if (raw.expenseStatus) {
      add('expenseStatus', `Status gasto: ${enumLabel(raw.expenseStatus)}`);
    }
    if (raw.expensePaymentState) {
      add('expensePaymentState', `Pago gasto: ${enumLabel(raw.expensePaymentState)}`);
    }
    if (raw.incomeStatus) {
      add('incomeStatus', `Status ingreso: ${enumLabel(raw.incomeStatus)}`);
    }
    if (raw.expenseType) {
      add('expenseType', `Tipo gasto: ${enumLabel(raw.expenseType)}`);
    }
    if (raw.debtState && raw.debtState !== 'ACTIVE') {
      const debtStates: Record<string, string> = { PAID: 'Pagadas', CANCELLED: 'Canceladas', ALL: 'Todas' };
      add('debtState', `Deudas: ${debtStates[raw.debtState] ?? raw.debtState}`);
    }
    if (raw.groupBy && raw.groupBy !== 'MONTH') {
      add('groupBy', `Agrupar: ${enumLabel(raw.groupBy)}`);
    }

    return chips;
  }

  removeFilter(key: AdvancedFilterKey): void {
    this.filtersForm.patchValue({ [key]: key === 'debtState' ? 'ACTIVE' : key === 'groupBy' ? 'MONTH' : '' });
  }

  clearAdvancedFilters(): void {
    this.filtersForm.patchValue({
      participantId: '',
      expenseCategoryId: '',
      incomeCategoryId: '',
      paymentMethodId: '',
      expenseStatus: '',
      expensePaymentState: '',
      incomeStatus: '',
      expenseType: '',
      groupBy: 'MONTH',
      debtState: 'ACTIVE'
    }, { emitEvent: false });
    this.loadDashboard();
  }

  onCustomSelection(selection: PeriodSelection): void {
    this.customSelection.set(selection);
    this.filtersForm.patchValue({
      specificYear: selection.year ? String(selection.year) : '',
      specificMonth: selection.month ? String(selection.month) : ''
    });
    // Cambiar solo el tipo/día (sin año) no dispara la valueChanges de año/mes: se aplica explícitamente.
    if (selection.year) {
      this.applySpecificPeriod();
    }
  }

  applySpecificPeriod(): void {
    const raw = this.filtersForm.getRawValue();
    const year = nullableNumber(raw.specificYear);
    const month = nullableNumber(raw.specificMonth);

    if (!year || year < 2000 || year > 2100 || (month !== null && (month < 1 || month > 12))) {
      this.localError.set('Selecciona un año válido. El mes es opcional.');
      return;
    }

    const selection = { ...this.customSelection(), year, month };
    const range = this.specificRange(selection);
    this.filtersForm.patchValue({ from: range.from, to: range.to }, { emitEvent: false });
    this.localError.set(null);
    this.loadDashboard();
  }

  private specificRange(selection: PeriodSelection): { from: string; to: string } {
    const { year, month, periodType } = selection;

    if (!year) {
      return { from: '', to: '' };
    }

    if (periodType === 'CALENDAR_MONTH') {
      return month ? monthDateRange(year, month) : { from: `${year}-01-01`, to: `${year}-12-31` };
    }

    const entries = this.periodStore.entries();
    const resolve = (label: number) =>
      resolveSelectionPeriod({ ...selection, year, month: label }, entries) as ResolvedPeriod;

    if (month) {
      const period = resolve(month);
      return { from: period.start, to: period.end };
    }

    // Año completo de ciclos: del inicio del primer ciclo al fin del último.
    return { from: resolve(1).start, to: resolve(12).end };
  }

  applySpecificMonth(): void {
    this.applySpecificPeriod();
  }

  loadDashboard(): void {
    const validationError = this.validateFilters();

    if (validationError) {
      this.localError.set(validationError);
      return;
    }

    this.localError.set(null);
    this.loadRequests.next({ filters: this.currentFilters(), persist: true });
  }

  clearFilters(): void {
    this.localError.set(null);
    this.patchFiltersForm(this.analyticsStore.clearPersistedFilters(this.accountId()));
    this.loadDashboardWithoutPersisting();
  }

  currentFilters(): AnalyticsDashboardFilters {
    const raw = this.filtersForm.getRawValue();

    return {
      from: raw.from,
      to: raw.to,
      participantId: nullableNumber(raw.participantId),
      expenseCategoryId: nullableNumber(raw.expenseCategoryId),
      incomeCategoryId: nullableNumber(raw.incomeCategoryId),
      paymentMethodId: nullableNumber(raw.paymentMethodId),
      expenseStatus: raw.expenseStatus || null,
      expensePaymentState: raw.expensePaymentState || null,
      incomeStatus: raw.incomeStatus || null,
      expenseType: raw.expenseType || null,
      groupBy: raw.groupBy as CashflowGroupBy,
      categoryAggregationLevel: raw.categoryAggregationLevel as CategoryAggregationLevel,
      debtState: raw.debtState as 'ACTIVE' | 'PAID' | 'CANCELLED' | 'ALL',
      incomeBasis: raw.incomeBasis as IncomeBasis
    };
  }

  /** CICLOS-01 F4: cuando la lectura por período asignado difiere de la caja real, lo dice con palabras (no solo con un número). */
  bridgeNote(bridge: IncomeBridge | null | undefined): string | null {
    if (!bridge || Number(bridge.difference) === 0) {
      return null;
    }

    const money = (value: number) => formatMoney(value);
    return `Por fecha de recepción: ${money(bridge.received)} · Por período asignado: ${money(bridge.assigned)} (diferencia ${money(bridge.difference)}). Un ingreso asignado a otro período cuenta en ese período, no en el de su fecha; la caja real solo mira cuándo entró el dinero.`;
  }

  /** Backends antiguos no envían `incomeBasis`: sus totales son por fecha de recepción. */
  assignedBasis(cashflow: CashflowSummaryResponseDto): boolean {
    return (cashflow.incomeBasis ?? (cashflow.assignedIncome != null ? 'ASSIGNED' : 'RECEIVED')) === 'ASSIGNED';
  }

  cashflowTitle(cashflow: CashflowSummaryResponseDto): string {
    return this.assignedBasis(cashflow) ? 'Resultado del período financiero' : 'Flujo de caja real';
  }

  /** Rango consultado y, si coincide con un período resuelto, su nombre («Enero 2027 (15 dic – 14 ene)»). */
  periodRangeText(from: string, to: string): string {
    const period = this.periodStore.periodForRange(from, to);
    const range = `${from} a ${to}`;

    return period ? `${formatPeriodLabel(period, { alwaysRange: true })} · ${range}` : range;
  }

  receivedNet(cashflow: CashflowSummaryResponseDto): number {
    return cashflow.netReceivedCashflow ?? (cashflow.receivedIncome ?? 0) - cashflow.totalOutflow;
  }

  advancedFilterVisible(filter: AdvancedFilter): boolean {
    const visibleByTab: Record<DashboardTab, AdvancedFilter[]> = {
      summary: ['participant', 'expenseCategory', 'incomeCategory', 'paymentMethod', 'expenseStatus', 'expensePaymentState', 'expenseType'],
      expenses: ['participant', 'expenseCategory', 'paymentMethod', 'expenseStatus', 'expensePaymentState', 'expenseType'],
      debts: ['participant', 'expenseCategory', 'paymentMethod', 'debtState', 'groupBy'],
      budget: []
    };

    return visibleByTab[this.activeDashboardTab()].includes(filter);
  }

  private loadDashboardWithoutPersisting(): void {
    const validationError = this.validateFilters();

    if (validationError) {
      this.localError.set(validationError);
      return;
    }

    this.loadRequests.next({ filters: this.currentFilters(), persist: false });
  }

  private autoApply(): void {
    const raw = this.filtersForm.getRawValue();

    if (raw.from && raw.to) {
      this.loadDashboard();
    }
  }

  private loadFilterOptions(): void {
    const accountId = this.accountId();
    const page = { size: 100, sort: 'name,asc' };

    this.accountsApi.listMembers(accountId).subscribe({
      next: (members) => this.members.set(members),
      error: () => this.members.set([])
    });
    this.catalogsApi.listCategories(accountId, { type: 'EXPENSE', ...page }).subscribe({
      next: (result) => this.expenseCategories.set(result.content),
      error: () => this.expenseCategories.set([])
    });
    this.catalogsApi.listCategories(accountId, { type: 'INCOME', ...page }).subscribe({
      next: (result) => this.incomeCategories.set(result.content),
      error: () => this.incomeCategories.set([])
    });
    this.catalogsApi.listPaymentMethods(accountId, page).subscribe({
      next: (result) => this.paymentMethods.set(result.content),
      error: () => this.paymentMethods.set([])
    });
  }

  private detectPeriodMode(): PeriodMode {
    const raw = this.filtersForm.getRawValue();
    const presets: PeriodPreset[] = this.periodPresets.map((preset) => preset.id);

    return presets.find((preset) => {
      const range = this.presetRange(preset);
      return range.from === raw.from && range.to === raw.to;
    }) ?? 'custom';
  }

  private patchFiltersForm(filters: AnalyticsDashboardFilters): void {
    this.filtersForm.patchValue({
      from: filters.from,
      to: filters.to,
      participantId: filters.participantId ? String(filters.participantId) : '',
      expenseCategoryId: filters.expenseCategoryId ? String(filters.expenseCategoryId) : '',
      incomeCategoryId: filters.incomeCategoryId ? String(filters.incomeCategoryId) : '',
      paymentMethodId: filters.paymentMethodId ? String(filters.paymentMethodId) : '',
      expenseStatus: filters.expenseStatus ?? '',
      expensePaymentState: filters.expensePaymentState ?? '',
      incomeStatus: filters.incomeStatus ?? '',
      expenseType: filters.expenseType ?? '',
      debtState: filters.debtState ?? 'ACTIVE',
      groupBy: filters.groupBy,
      categoryAggregationLevel: filters.categoryAggregationLevel ?? 'LEAF',
      incomeBasis: filters.incomeBasis ?? 'ASSIGNED'
    }, { emitEvent: false });
    this.syncSpecificMonthFromRange();
    this.periodMode.set(this.detectPeriodMode());
  }

  syncSpecificMonthFromRange(): void {
    const raw = this.filtersForm.getRawValue();
    const period = this.periodStore.periodForRange(raw.from, raw.to);
    const current = this.customSelection();
    // Un ciclo de cuenta solo se reconoce como tal si es FINANCIAL_CYCLE; el resto equivale a mes calendario.
    const type: PeriodType = period
      ? period.periodType === 'FINANCIAL_CYCLE' ? 'FINANCIAL_CYCLE' : 'CALENDAR_MONTH'
      : current.periodType;

    this.filtersForm.patchValue(
      {
        specificYear: period ? String(period.year) : '',
        specificMonth: period ? String(period.month) : ''
      },
      { emitEvent: false }
    );
    this.customSelection.set({
      ...current,
      periodType: type,
      year: period ? period.year : null,
      month: period ? period.month : null
    });
  }

  validateFilters(): string | null {
    if (this.filtersForm.invalid) {
      this.filtersForm.markAllAsTouched();
      return 'Selecciona un rango de fechas valido.';
    }

    const raw = this.filtersForm.getRawValue();
    if (!parseIsoDate(raw.from) || !parseIsoDate(raw.to)) {
      return 'Selecciona un rango de fechas valido.';
    }

    if (raw.from > raw.to) {
      return 'La fecha inicial no puede ser mayor que la fecha final.';
    }

    if (monthsBetweenIso(raw.from, raw.to) > 24) {
      return 'El rango máximo permitido es de 24 meses.';
    }

    return null;
  }

  categoryPercent(item: CategoryAmountItemDto, items: CategoryAmountItemDto[]): number {
    return amountPercent(item.amount, items.map((entry) => entry.amount));
  }

  paymentMethodPercent(item: PaymentMethodAmountItemDto, items: PaymentMethodAmountItemDto[]): number {
    return amountPercent(item.amount, items.map((entry) => entry.amount));
  }

  paymentMethodTypePercent(item: PaymentMethodTypeAmountItemDto, items: PaymentMethodTypeAmountItemDto[]): number {
    return amountPercent(item.amount, items.map((entry) => entry.amount));
  }

  /** El panel se habilita si el rango coincide con un período resuelto (mes calendario o ciclo operativo). */
  monthlyBudgetComparisonPeriod(): ResolvedPeriod | null {
    const raw = this.filtersForm.getRawValue();
    return this.periodStore.periodForRange(raw.from, raw.to);
  }

  periodLabel(year: number, month: number): string {
    return `${monthName(month)} ${year}`;
  }

  /** Período devuelto por el backend (snapshot del presupuesto); null si la respuesta no trae los campos. */
  private budgetActual(): { type: PeriodType; start: string; end: string } | null {
    const meta = this.analyticsStore.budgetVsExpensesMeta?.();
    return meta ? { type: meta.periodType ?? 'CALENDAR_MONTH', start: meta.periodStart, end: meta.periodEnd } : null;
  }

  budgetPeriodDetail(period: ResolvedPeriod): string {
    const actual = this.budgetActual();

    if (actual) {
      return formatPeriodLabel(
        { ...period, start: actual.start, end: actual.end, periodType: actual.type },
        { alwaysRange: actual.type !== 'CALENDAR_MONTH' }
      );
    }

    return period.periodType === 'FINANCIAL_CYCLE'
      ? formatPeriodLabel(period, { alwaysRange: true })
      : this.periodLabel(period.year, period.month);
  }

  budgetPeriodBadge(period: ResolvedPeriod): string {
    const type = this.budgetActual()?.type ?? period.periodType;
    return type === 'CALENDAR_MONTH' ? 'Mensual' : type === 'RETROSPECTIVE_CYCLE' ? 'Retrospectivo' : 'Ciclo';
  }

  budgetMismatchNotice(period: ResolvedPeriod): string | null {
    const actual = this.budgetActual();
    const raw = this.filtersForm.getRawValue();

    if (!actual || (actual.start === raw.from && actual.end === raw.to)) {
      return null;
    }

    const typeName = actual.type === 'FINANCIAL_CYCLE' ? 'Ciclo financiero' : actual.type === 'RETROSPECTIVE_CYCLE' ? 'Retrospectivo' : 'Calendario';
    const range = (start: string, end: string) => formatPeriodRange({ start, end });

    return `El presupuesto de esta etiqueta es de tipo ${typeName} (${range(actual.start, actual.end)}) y no coincide con el período seleccionado (${range(raw.from, raw.to)}); los importes corresponden al rango del presupuesto.`;
  }

  /** Rango de un preset; en cuentas con ciclos todos (incluido «Este año») usan el resolver de períodos de la cuenta. */
  private presetRange(preset: PeriodPreset): { from: string; to: string } {
    const [yearText, monthText] = localIsoDate(new Date()).split('-');
    const year = Number(yearText);
    const month = Number(monthText) - 1;

    switch (preset) {
      case 'this-cycle':
        return this.periodStore.lastPeriodsRange(1);
      case 'last-cycle': {
        const period = this.periodStore.previousPeriod();
        return { from: period.start, to: period.end };
      }
      case 'last-3-cycles':
        return this.periodStore.lastPeriodsRange(3);
      case 'last-month': {
        const start = new Date(year, month - 1, 1);
        return monthDateRange(start.getFullYear(), start.getMonth() + 1);
      }
      case 'last-3-months': {
        const start = new Date(year, month - 2, 1);
        return {
          from: monthDateRange(start.getFullYear(), start.getMonth() + 1).from,
          to: monthDateRange(year, month + 1).to
        };
      }
      case 'this-year': {
        if (this.periodStore.usesCycles()) {
          // Año financiero: períodos Ene..Dic del año de la etiqueta vigente (p. ej. 15 dic (X-1) a 14 dic X).
          const labelYear = this.periodStore.labelForToday().year;
          return {
            from: this.periodStore.resolveDefault({ year: labelYear, month: 1 }).start,
            to: this.periodStore.resolveDefault({ year: labelYear, month: 12 }).end
          };
        }
        return { from: `${year}-01-01`, to: `${year}-12-31` };
      }
      default:
        return monthDateRange(year, month + 1);
    }
  }

  executionBarPercent(item: BudgetVsExpensesByCategoryItemDto): number {
    if (item.executionPercentage === null || item.executionPercentage === undefined) {
      return 0;
    }

    return Math.max(0, Math.min(100, Math.round(item.executionPercentage)));
  }

  debtPercent(amount: number, periods: { totalPaid: number }[]): number {
    const max = Math.max(...periods.map((item) => item.totalPaid), 0);
    return max ? Math.round((amount / max) * 100) : 0;
  }

  friendlyError(code: string, fallback: string): string {
    const messages: Record<string, string> = {
      ANALYTICS_PERIOD_INVALID: 'El período seleccionado no es valido.',
      ANALYTICS_DATE_RANGE_INVALID: 'El rango de fechas no es valido.',
      ANALYTICS_DATE_RANGE_TOO_LARGE: 'El rango máximo permitido es de 24 meses.'
    };

    return messages[code] ?? serverMessageOrGeneric(code, fallback);
  }
}

function nullableNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function amountPercent(amount: number, amounts: number[]): number {
  const maxAmount = Math.max(...amounts, 0);

  if (maxAmount <= 0) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round((amount / maxAmount) * 100)));
}
