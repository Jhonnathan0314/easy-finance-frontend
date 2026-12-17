import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {  catchError, debounceTime, merge, of, switchMap, take, finalize } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { DebtFilters, DebtsPersistedFilters, DebtsStore, PaymentFilters } from '../../core/debts/debts.store';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { AccountStore } from '../../core/state/account.store';
import {
  AccountMemberResponseDto,
  CategoryResponseDto,
  CreateManualDebtRequest,
  DebtPaymentCashflowTreatment,
  DebtPaymentResponseDto,
  DebtPaymentStatus,
  DebtPaymentType,
  DebtResponseDto,
  DebtSourceType,
  DebtState,
  DatePrecision,
  RepaymentMode,
  DebtPaymentReconciliation,
  DuplicatePaymentMatch,
  PaymentMethodResponseDto,
  ProposedPayment,
  ReconcileExpenseRequest,
  RegisterDebtPaymentRequest
} from '../../shared/models';
import { enumLabel } from '../../shared/ui/enum-labels';
import { rememberFocus, restoreFocus } from '../../shared/ui/focus.utils';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { CapitalMovementsComponent } from './interest-only/capital-movements.component';
import { InterestSimulatorComponent } from './interest-only/interest-simulator.component';
import { formatPercent, isInterestOnly, movementDateText, paymentKindText, percentToFraction } from './interest-only/interest-only.utils';
import { GENERAL_DEBT_MESSAGES, GENERIC_ERROR_MESSAGE, interestOnlyMessage } from './interest-only/interest-only-errors';
import { ReconcileExpenseDialogComponent } from './reconciliation/reconcile-expense-dialog.component';
import { ReconciliationDetailDialogComponent } from './reconciliation/reconciliation-detail-dialog.component';
import { reconciliationMessage, trapTabKey, treatmentShortLabel } from './reconciliation/reconciliation-messages';
import { DateEsPipe, MoneyPipe } from '../../shared/format/format.pipes';
import { serverMessageOrGeneric } from '../../core/errors/error-text';
import { DialogService } from '../../shared/dialog/dialog.service';
import { confirmGuarded } from '../../shared/dialog/guarded-action';

@Component({
  selector: 'ef-debts-page',
  standalone: true,
  imports: [DateEsPipe, ScrollIntoViewDirective, MoneyPipe, ReactiveFormsModule, ReconcileExpenseDialogComponent, ReconciliationDetailDialogComponent, CapitalMovementsComponent, InterestSimulatorComponent],
  styleUrl: './debts-page.component.scss',
  template: `
    <section class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Deudas</h1>
          <p class="page-subtitle">Deudas manuales, derivadas y pagos de la cuenta {{ accountId() }}.</p>
        </div>
        @if (canCreateDebt()) {
          <button id="create-debt-trigger" class="button btn-success" type="button" (click)="startCreateDebt()">Crear deuda manual</button>
        }
      </div>

      @if (accountStore.selectedAccountArchived()) {
        <div class="panel warning-panel">La cuenta está archivada. Las acciones de escritura están bloqueadas.</div>
      }

      @if (successMessage(); as message) {
        <div class="panel success-panel" role="status" aria-live="polite">{{ message }}</div>
      }

      @if (paymentFormError(); as message) {
        <div class="panel error-panel" role="alert">{{ message }}</div>
      }

      @if (debtsStore.error(); as error) {
        <div class="panel error-panel" role="alert">
          <span class="error-text">{{ friendlyError(error.code, genericError) }}</span>
          <small class="error-code">Código de referencia: {{ error.code }}</small>
        </div>
      }

      <form class="filters" [formGroup]="debtFilterForm" (ngSubmit)="applyDebtFilters()">
        <label>
          <span>Estado</span>
          <select formControlName="state">
            @for (state of debtStates; track state) {
              <option [value]="state">{{ enumLabel(state) }}</option>
            }
          </select>
        </label>
        <label>
          <span>Origen</span>
          <select formControlName="sourceType">
            <option value="">Todos</option>
            @for (sourceType of sourceTypes; track sourceType) {
              <option [value]="sourceType">{{ enumLabel(sourceType) }}</option>
            }
          </select>
        </label>
        <label>
          <span>Desde</span>
          <input type="date" formControlName="from">
        </label>
        <label>
          <span>Hasta</span>
          <input type="date" formControlName="to">
        </label>
        <button type="submit">Filtrar</button>
        <button type="button" (click)="clearFilters()">Limpiar filtros</button>
      </form>

      @if (showDebtForm()) {
        <form class="panel form-grid debt-form" efScrollIntoView [formGroup]="manualDebtForm" aria-labelledby="debt-form-title" [attr.aria-busy]="debtsStore.isSaving()" (ngSubmit)="saveManualDebt()" (keydown.escape)="cancelDebtForm()">
          <h2 id="debt-form-title">Crear deuda manual</h2>
          <label class="field wide">
            <span>Modalidad de pago</span>
            <select formControlName="repaymentMode" aria-describedby="repayment-mode-hint">
              <option value="STANDARD">{{ enumLabel('STANDARD') }}</option>
              <option value="INTEREST_ONLY">{{ enumLabel('INTEREST_ONLY') }}</option>
            </select>
            <small id="repayment-mode-hint" class="hint">{{ interestOnlyMode() ? 'Sin plazo fijo: pagas intereses periódicos y abonas a capital cuando quieras.' : 'Con o sin cuotas programadas, como hasta ahora.' }}</small>
          </label>
          <label class="field">
            <span>Nombre</span>
            <input type="text" formControlName="name">
          </label>
          <label class="field">
            <span>{{ interestOnlyMode() ? 'Capital inicial prestado' : 'Capital original' }}</span>
            <input type="number" min="0.01" step="0.01" formControlName="totalAmount">
          </label>
          <label class="field">
            <span>{{ interestOnlyMode() ? 'Inicio del historial en el sistema' : 'Fecha inicio' }}</span>
            <input type="date" formControlName="startDate">
            @if (interestOnlyMode()) {
              <small class="hint">Fecha operativa desde la que se sigue la deuda; no es la fecha del desembolso.</small>
            }
          </label>
          <label class="field">
            <span>{{ interestOnlyMode() ? 'Vencimiento (opcional)' : 'Fecha vencimiento' }}</span>
            <input type="date" formControlName="dueDate">
            @if (interestOnlyMode()) {
              <small class="hint">Sin plazo fijo si lo dejas vacío.</small>
            }
          </label>
          <label class="field">
            <span>Participante</span>
            <select formControlName="participantId">
              <option value="">Yo mismo</option>
              @for (member of assignableParticipants(); track member.participantId) {
                <option [value]="member.participantId">{{ participantLabel(member) }}</option>
              }
            </select>
          </label>
          @if (interestOnlyMode()) {
            <label class="field">
              <span>Tasa mensual (%)</span>
              <input type="number" min="0.0001" max="100" step="0.0001" inputmode="decimal" formControlName="periodicInterestRatePercent" placeholder="Ej.: 1">
              <small class="hint">Escribe el porcentaje: 1 equivale a 1 % mensual.</small>
            </label>
            <label class="field">
              <span>Fecha original del préstamo (opcional)</span>
              <input type="date" formControlName="originatedOn">
            </label>
            <label class="field">
              <span>Fecha del desembolso inicial</span>
              <select formControlName="initialPrincipalDatePrecision">
                <option value="EXACT">Exacta</option>
                <option value="APPROXIMATE">Aproximada</option>
                <option value="UNKNOWN">Desconocida</option>
              </select>
            </label>
            @if (manualDebtForm.controls.initialPrincipalDatePrecision.value !== 'UNKNOWN') {
              <label class="field">
                <span>Fecha del desembolso inicial {{ manualDebtForm.controls.initialPrincipalDatePrecision.value === 'APPROXIMATE' ? '(aproximada, opcional)' : '' }}</span>
                <input type="date" formControlName="initialPrincipalDate">
                @if (manualDebtForm.controls.initialPrincipalDatePrecision.value === 'APPROXIMATE') {
                  <small class="sub">Aproximada: se mostrará solo el mes y el año.</small>
                }
              </label>
            }
            <p class="hint wide"><strong>Sin plazo fijo.</strong> Solo pagas intereses periódicos y abonas a capital cuando quieras. El interés mensual estimado es informativo: no genera gastos ni movimientos.</p>
          } @else {
            <label class="field">
              <span>Número de cuotas</span>
              <input type="number" min="1" step="1" formControlName="installmentCount">
            </label>
            <label class="field">
              <span>Valor cuota</span>
              <input type="number" min="0.01" step="0.01" formControlName="installmentAmount">
            </label>
          }
          <label class="field wide">
            <span>Descripción</span>
            <textarea rows="3" formControlName="description"></textarea>
          </label>
          <label class="field wide">
            <span>Notas</span>
            <textarea rows="3" formControlName="notes"></textarea>
          </label>
          <label class="field wide checkbox-field">
            <input type="checkbox" formControlName="includeInBudget">
            <span>Incluir cuotas en el presupuesto</span>
            <small class="hint">Independiente de si el pago sale de caja o ya fue descontado de nómina.</small>
          </label>
          @if (manualDebtForm.controls.includeInBudget.value) {
            <label class="field wide">
              <span>Categoría presupuestaria</span>
              <select formControlName="budgetCategoryId">
                <option [ngValue]="0">Selecciona una categoría</option>
                @for (category of expenseCategories(); track category.id) {
                  <option [ngValue]="category.id">{{ category.name }}</option>
                }
              </select>
            </label>
          }
          @if (!interestOnlyMode()) {
            <p class="hint wide">Si registras número de cuotas, también debes indicar valor de cuota. El total programado puede incluir intereses o costos.</p>
            @if (manualDebtForm.hasError('installmentsPairRequired')) {
              <p class="form-error">Número de cuotas y valor cuota deben completarse juntos.</p>
            }
          } @else if (manualDebtForm.touched) {
            @if (manualDebtForm.hasError('interestRateRequired')) {
              <p class="form-error">Indica la tasa mensual (%): es obligatoria en esta modalidad.</p>
            }
            @if (manualDebtForm.hasError('interestRateRange')) {
              <p class="form-error">La tasa mensual debe ser mayor que 0 y no superar 100 %.</p>
            }
            @if (manualDebtForm.hasError('initialPrincipalDateRequired')) {
              <p class="form-error">Si la fecha del desembolso inicial es exacta, indica cuál es.</p>
            }
          }
          <div class="form-actions">
            <button class="button btn-success" type="submit" [disabled]="manualDebtForm.invalid || debtsStore.isSaving()" [attr.aria-busy]="debtsStore.isSaving() ? 'true' : null">{{ debtsStore.isSaving() ? 'Guardando…' : 'Guardar' }}</button>
            <button class="btn-danger" type="button" [disabled]="debtsStore.isSaving()" (click)="cancelDebtForm()">Cancelar</button>
          </div>
        </form>
      }

      <div class="content-grid" [class.has-detail]="!!selectedDebt()">
        <section>
          @if (debtsStore.isLoadingDebts()) {
            <div class="panel" role="status" aria-live="polite">Cargando deudas...</div>
          } @else if (!debtsStore.debts().length) {
            <div class="panel empty-state">
              <h2>Aún no tienes deudas</h2>
              <p>También se crean deudas al registrar gastos en cuotas.</p>
              @if (canCreateDebt()) {
                <button class="button btn-success" type="button" (click)="startCreateDebt()">Crear deuda manual</button>
              }
            </div>
          } @else {
            <div class="debt-list">
              @for (debt of debtsStore.debts(); track debt.id) {
                <article class="debt-card" [class.selected]="selectedDebt()?.id === debt.id">
                  <div>
                    <h3>{{ debt.name }}</h3>
                    @if (isInterestOnly(debt)) {
                      <p>Historial desde {{ debt.startDate | dateEs }} · {{ debt.endDate ? 'Vence ' + (debt.endDate | dateEs) : 'Sin plazo fijo' }}</p>
                    } @else {
                      <p>{{ debt.startDate | dateEs }} @if (debt.endDate) { <span>hasta {{ debt.endDate | dateEs }}</span> }</p>
                    }
                    <p>
                      {{ debt.sourceType === 'INSTALLMENT_EXPENSE' ? 'Participante heredado' : 'Participante' }}
                      {{ participantName(debt.participantId) }}
                    </p>
                  </div>
                  <div class="debt-card-amount">
                    <span>Capital pendiente</span>
                    <strong>{{ debt.remainingAmount | money }}</strong>
                  </div>
                  <div class="progress">
                    @if (isInterestOnly(debt)) {
                      <div class="progress-label">
                        <span>Capital amortizado {{ capitalAmortized(debt) | money }} ({{ paidPercent(debt) }}%)</span>
                        <span>Capital total desembolsado {{ totalDisbursed(debt) | money }}</span>
                      </div>
                      <div class="progress-track">
                        <span [style.width.%]="paidPercent(debt)"></span>
                      </div>
                      <div class="io-facts">
                        <span>Tasa mensual {{ ratePercentText(debt) }}</span>
                        <span>Interés mensual estimado {{ expectedInterest(debt) | money }} <small>(informativo; no genera movimientos)</small></span>
                        <span>Intereses pagados {{ interestPaid(debt) | money }}</span>
                      </div>
                    } @else {
                      <div class="progress-label">
                        <span>Capital pagado {{ paidPercent(debt) }}%</span>
                        <span>Capital original {{ debt.totalAmount | money }}</span>
                      </div>
                      <div class="progress-label">
                        <span>Total programado {{ scheduledTotal(debt) | money }}</span>
                        @if (financingCost(debt) > 0) {
                          <span>Intereses/costos estimados {{ financingCost(debt) | money }}</span>
                        }
                      </div>
                      <div class="progress-track">
                        <span [style.width.%]="paidPercent(debt)"></span>
                      </div>
                    }
                  </div>
                  <div class="badges">
                    <span>{{ enumLabel(debt.state) }}</span>
                    <span>{{ enumLabel(debt.sourceType) }}</span>
                    @if (isInterestOnly(debt)) {
                      <span>{{ enumLabel('INTEREST_ONLY') }}</span>
                    }
                    @if (debt.sourceType === 'INSTALLMENT_EXPENSE') {
                      <span>Desde gasto en cuotas</span>
                    }
                  </div>
                  <div class="actions">
                    <button type="button" (click)="selectDebt(debt)">Detalle</button>
                    @if (canRegisterPayment(debt)) {
                      <button class="btn-success" type="button" (click)="startPayment(debt)">Registrar pago</button>
                    }
                    @if (canCancelDebt(debt)) {
                      <button class="btn-danger" type="button" (click)="cancelDebt(debt)">Cancelar</button>
                    }
                  </div>
                  @if (cancelBlockedByPayments(debt)) {
                    <p class="hint cancel-blocked">Para cancelar esta deuda primero anula sus pagos activos desde el historial de pagos.</p>
                  }
                </article>
              }
            </div>
          }
        </section>

        @if (selectedDebt(); as debt) {
          <aside class="panel detail-panel">
            <div class="detail-heading">
              <div>
                <h2>{{ debt.name }}</h2>
                <p>{{ debt.description || 'Sin descripción' }}</p>
              </div>
              <button type="button" (click)="closeDetail()">Cerrar</button>
            </div>

            @if (debt.sourceType === 'INSTALLMENT_EXPENSE') {
              <p class="hint">Creada desde gasto en cuotas. El participante se hereda del gasto origen y no se edita desde Deudas.</p>
            }

            <form class="panel form-grid" [formGroup]="budgetPlanForm" (ngSubmit)="saveBudgetPlan(debt)">
              <h3>Planificación presupuestaria</h3>
              <label class="field checkbox-field">
                <input type="checkbox" formControlName="includeInBudget">
                <span>Incluir cuotas en el presupuesto</span>
              </label>
              @if (budgetPlanForm.controls.includeInBudget.value) {
                <label class="field">
                  <span>Categoría</span>
                  <select formControlName="budgetCategoryId">
                    <option [ngValue]="0">Selecciona una categoría</option>
                    @for (category of expenseCategories(); track category.id) {
                      <option [ngValue]="category.id">{{ category.name }}</option>
                    }
                  </select>
                </label>
              }
              <button type="submit" [disabled]="debtsStore.isSaving()">Guardar planificación</button>
            </form>

            <nav class="detail-tabs" role="tablist" aria-label="Secciones del detalle de deuda">
              <button type="button" role="tab" [class.active]="detailTab() === 'summary'" [attr.aria-selected]="detailTab() === 'summary'" (click)="detailTab.set('summary')">
                Resumen y pago
              </button>
              <button type="button" role="tab" [class.active]="detailTab() === 'history'" [attr.aria-selected]="detailTab() === 'history'" (click)="detailTab.set('history')">
                Historial de pagos@if (debtsStore.payments().length) { ({{ debtsStore.payments().length }}) }
              </button>
            </nav>

            @if (detailTab() === 'summary') {
            @if (isInterestOnly(debt)) {
              <dl class="summary-grid">
                <div>
                  <dt>Modalidad de pago</dt>
                  <dd>{{ enumLabel('INTEREST_ONLY') }}</dd>
                </div>
                <div>
                  <dt>Capital pendiente</dt>
                  <dd>{{ debt.remainingAmount | money }}</dd>
                </div>
                <div>
                  <dt>Capital total desembolsado</dt>
                  <dd>{{ totalDisbursed(debt) | money }}</dd>
                  <small class="sub">Inicial {{ initialPrincipal(debt) | money }} + ampliaciones {{ additionalDisbursements(debt) | money }}</small>
                </div>
                <div>
                  <dt>Capital amortizado</dt>
                  <dd>{{ capitalAmortized(debt) | money }}</dd>
                </div>
                <div>
                  <dt>Tasa mensual</dt>
                  <dd>{{ ratePercentText(debt) }}</dd>
                </div>
                <div>
                  <dt>Interés mensual estimado</dt>
                  <dd>{{ expectedInterest(debt) | money }}</dd>
                  <small class="sub">Informativo; no genera movimientos.</small>
                </div>
                @if (debt.interest) {
                  <div>
                    <dt>Tasa nominal anual</dt>
                    <dd>{{ percentText(debt.interest.nominalAnnualRate) }}</dd>
                    <small class="sub">Tasa mensual × 12.</small>
                  </div>
                  <div>
                    <dt>Tasa efectiva anual</dt>
                    <dd>{{ percentText(debt.interest.effectiveAnnualRate) }}</dd>
                    <small class="sub">Con capitalización mensual.</small>
                  </div>
                }
                <div>
                  <dt>Intereses pagados</dt>
                  <dd>{{ interestPaid(debt) | money }}</dd>
                  @if (debt.interest?.interestPaymentsCount) {
                    <small class="sub">{{ debt.interest?.interestPaymentsCount }} pagos@if (debt.interest?.lastInterestPaymentDate) { · último {{ debt.interest?.lastInterestPaymentDate | dateEs }} }</small>
                  }
                </div>
                <div>
                  <dt>Plazo</dt>
                  <dd>{{ debt.endDate ? 'Vence ' + (debt.endDate | dateEs) : 'Sin plazo fijo' }}</dd>
                </div>
                <div>
                  <dt>Inicio del historial en el sistema</dt>
                  <dd>{{ debt.startDate | dateEs }}</dd>
                  <small class="sub">Fecha operativa; no es la fecha del desembolso.</small>
                </div>
                @if (debt.originatedOn) {
                  <div>
                    <dt>Fecha original del préstamo</dt>
                    <dd>{{ originalLoanDateText(debt) }}</dd>
                  </div>
                }
                <div>
                  <dt>Estado</dt>
                  <dd>{{ enumLabel(debt.state) }}</dd>
                </div>
                <div>
                  <dt>Origen</dt>
                  <dd>{{ enumLabel(debt.sourceType) }}</dd>
                </div>
                <div>
                  <dt>Participante</dt>
                  <dd>{{ participantName(debt.participantId) }}</dd>
                </div>
              </dl>
              @if (debt.capital && !debt.capital.consistent) {
                <p class="hint review-note" role="note">Conviene revisar esta deuda: el capital desembolsado, el amortizado y el pendiente no cuadran entre sí. Las cifras mostradas son informativas.</p>
              }
            } @else {
              <dl class="summary-grid">
                <div>
                  <dt>Capital original</dt>
                  <dd>{{ debt.totalAmount | money }}</dd>
                </div>
                <div>
                  <dt>Capital pendiente</dt>
                  <dd>{{ debt.remainingAmount | money }}</dd>
                </div>
                <div>
                  <dt>Total programado</dt>
                  <dd>{{ scheduledTotal(debt) | money }}</dd>
                </div>
                @if (financingCost(debt) > 0) {
                  <div>
                    <dt>Intereses/costos estimados</dt>
                    <dd>{{ financingCost(debt) | money }}</dd>
                  </div>
                }
                <div>
                  <dt>Estado</dt>
                  <dd>{{ enumLabel(debt.state) }}</dd>
                </div>
                <div>
                  <dt>Origen</dt>
                  <dd>{{ enumLabel(debt.sourceType) }}</dd>
                </div>
                <div>
                  <dt>{{ debt.sourceType === 'INSTALLMENT_EXPENSE' ? 'Participante heredado' : 'Participante' }}</dt>
                  <dd>{{ participantName(debt.participantId) }}</dd>
                </div>
              </dl>
            }

            @if (isInterestOnly(debt) && debt.state === 'ACTIVE') {
              <ef-interest-simulator [accountId]="accountId()" [debt]="debt" />
            }

            @if (showPaymentForm()) {
              <form class="payment-form" [efScrollIntoView]="editingPayment()" [formGroup]="paymentForm" aria-labelledby="payment-form-title" [attr.aria-busy]="debtsStore.isSaving()" (ngSubmit)="savePayment()" (keydown.escape)="closePaymentForm()">
                <h3 id="payment-form-title">{{ editingPayment() ? 'Editar pago' : 'Registrar pago' }}</h3>
                <label class="field">
                  <span>Tipo</span>
                  <select formControlName="paymentType">
                    @for (type of paymentTypes; track type) {
                      <option [value]="type">{{ paymentTypeLabel(type, debt) }}</option>
                    }
                  </select>
                </label>
                <label class="field">
                  <span>Capital</span>
                  <input type="number" min="0" step="0.01" formControlName="capitalAmount">
                </label>
                @if (paymentForm.controls.paymentType.value === 'INSTALLMENT') {
                  <label class="field">
                    <span>Interes (opcional)</span>
                    <input type="number" min="0" step="0.01" formControlName="interestAmount">
                  </label>
                }
                @if (paymentForm.hasError('paymentAmountRequired') && paymentForm.touched) {
                  <p class="form-error wide">Registra un valor mayor a cero en capital o en interes.</p>
                }
                <label class="field">
                  <span>Fecha pago</span>
                  <input type="date" formControlName="paymentDate">
                </label>
                @if (editingPayment() && (editingPayment()?.reconciledExpenseId || editingPayment()?.hasAssociatedExpense)) {
                  <label class="field wide">
                    <span>Descripción del gasto asociado (opcional)</span>
                    <input type="text" formControlName="expenseDescription" maxlength="500">
                  </label>
                }
                <label class="field wide">
                  <span>Notas</span>
                  <textarea rows="3" formControlName="notes"></textarea>
                </label>
                @if (isInterestOnly(debt) && !editingPayment()) {
                  <p class="hint wide">
                    Sugerimos el interés mensual estimado ({{ expectedInterest(debt) | money }}) como valor del interés; es solo una sugerencia
                    y puedes cambiarlo por lo que realmente pagaste. Para un abono a capital elige «Abono a capital».
                    El capital se valida contra el saldo pendiente; el interés no afecta el capital pendiente.
                  </p>
                } @else {
                  <p class="hint wide">
                    El capital se valida contra el saldo pendiente y lo reduce al registrarse. El interes (solo para
                    pagos de cuota) se guarda unicamente para consulta y no afecta el capital pendiente.
                  </p>
                }
                @if (editingPayment()?.reconciledExpenseId) {
                  <p class="hint wide">Este pago está conciliado con el gasto #{{ editingPayment()?.reconciledExpenseId }}. Los cambios financieros se aplicarán de forma atómica al pago y al gasto asociado.</p>
                }
                @if (editingPayment()?.hasAssociatedExpense) {
                  <p class="hint wide">Este pago tiene un gasto asociado: su monto y fecha se actualizarán con los nuevos valores.</p>
                }
                @if (!editingPayment()) {
                <fieldset class="wide expense-mode" aria-label="Gasto asociado al pago">
                  <legend>¿Cómo quieres tratar el gasto de este pago?</legend>
                  <label class="mode-option" [class.selected]="expenseMode() === 'NONE'">
                    <input type="radio" name="expenseMode" value="NONE" [checked]="expenseMode() === 'NONE'" (change)="setExpenseMode('NONE')">
                    <span><strong>Solo registrar el pago</strong><small>Sin gasto asociado.</small></span>
                  </label>
                  <label class="mode-option" [class.selected]="expenseMode() === 'CREATE'" [class.unavailable]="paymentForm.controls.alreadyWithheld.value">
                    <input type="radio" name="expenseMode" value="CREATE" [checked]="expenseMode() === 'CREATE'" [disabled]="paymentForm.controls.alreadyWithheld.value" (change)="setExpenseMode('CREATE')">
                    <span>
                      <strong>Registrar el pago y crear un gasto asociado</strong>
                      <small>Se crea un gasto nuevo con el total pagado.</small>
                      @if (paymentForm.controls.alreadyWithheld.value) { <small class="unavailable-reason">No disponible porque el pago ya fue descontado de tus ingresos.</small> }
                    </span>
                  </label>
                  <label class="mode-option" [class.selected]="expenseMode() === 'LINK'" [class.unavailable]="paymentForm.controls.alreadyWithheld.value">
                    <input type="radio" name="expenseMode" value="LINK" [checked]="expenseMode() === 'LINK'" [disabled]="paymentForm.controls.alreadyWithheld.value" (change)="setExpenseMode('LINK')">
                    <span>
                      <strong>Registrar el pago y vincular un gasto que ya tengo</strong>
                      <small>Elige un gasto ya registrado para no contar dos veces la misma salida de dinero.</small>
                      @if (paymentForm.controls.alreadyWithheld.value) { <small class="unavailable-reason">No disponible porque el pago ya fue descontado de tus ingresos.</small> }
                    </span>
                  </label>
                </fieldset>
                <label class="checkbox-field wide">
                  <input type="checkbox" formControlName="alreadyWithheld">
                  <span>Este pago ya fue descontado de mis ingresos</span>
                </label>
                <p class="hint wide">Activa esta opción si el importe del pago fue descontado antes de recibir el ingreso que registraste en Easy Finance, como ocurre con una libranza descontada de nómina.</p>
                @if (paymentForm.controls.alreadyWithheld.value) {
                  <p class="hint wide">El pago actualizará la deuda, pero no se contabilizará nuevamente como salida de caja. Por eso no se puede crear ni vincular un gasto ni indicar un medio de pago.</p>
                  <p class="hint wide" data-testid="withheld-no-method">Un pago ya descontado de tus ingresos no mueve dinero: no tiene medio de pago.</p>
                } @else if (expenseMode() === 'NONE' || editingPayment()) {
                  <label class="field wide" data-testid="payment-method-field">
                    @if (editingPayment()) {
                      <span>Acción sobre el medio de pago</span>
                      <select formControlName="paymentMethodAction" data-testid="payment-method-action-select">
                        <option value="KEEP">Conservar actual</option>
                        <option value="CHANGE">Cambiar</option>
                        <option value="REMOVE">Retirar</option>
                      </select>
                    } @else {
                      <span>Medio de pago de este pago (opcional)</span>
                    }
                    @if (!editingPayment() || paymentForm.controls.paymentMethodAction.value === 'CHANGE') {
                    <select formControlName="cashPaymentMethodId" data-testid="payment-method-select">
                      <option [ngValue]="0">Sin medio de pago</option>
                      @for (method of paymentMethods(); track method.id) {
                        <option [ngValue]="method.id" [disabled]="isForeignMethod(method.id, paymentForm.controls.paymentDate.value)">{{ method.name }}{{ isForeignMethod(method.id, paymentForm.controls.paymentDate.value) ? ' (cuenta ajena: no disponible)' : '' }}</option>
                      }
                    </select>
                    }
                    @if (editingPayment() && paymentForm.controls.paymentMethodAction.value === 'REMOVE' && (editingPayment()?.reconciledExpenseId || editingPayment()?.hasAssociatedExpense)) {
                      <small class="hint">No se puede retirar el medio mientras exista un gasto asociado.</small>
                    }
                    @if (hasForeignMethods(paymentForm.controls.paymentDate.value)) {
                      <small class="hint" role="note" data-testid="foreign-method-note">Solo puedes mover cuentas financieras de las que eres titular: los medios vinculados a cuentas ajenas o sin titular no están disponibles. Un medio sin cuenta vinculada sí se puede usar.</small>
                    }
                    <small class="hint">Si lo indicas, la salida de dinero se descuenta de la cuenta financiera vinculada a ese medio en Cuentas financieras y Flujos financieros. Sin medio, el pago no mueve ninguna cuenta.</small>
                  </label>
                }
                @if (selectionInvalidated()) {
                  <p class="hint wide" role="status">Cambiaste los datos del pago, así que el gasto elegido se descartó. Vuelve a elegirlo para ver cómo quedaría.</p>
                }
                @if (duplicateMatches().length && !selectedReconciliation()) {
                  <div class="hint wide duplicate-warning" role="note" aria-label="Posibles coincidencias">
                    <strong>Posibles coincidencias (solo informativo):</strong>
                    <span>Hay gastos existentes con fecha e importe parecidos. No se consideran duplicados ni impiden registrar el pago; si corresponden a la misma operación elige «vincular un gasto que ya tengo».</span>
                    <ul>
                      @for (match of duplicateMatches(); track match.expense.id) {
                        <li>#{{ match.expense.id }} · {{ match.expense.description }} · {{ match.expense.expenseDate | dateEs }} · {{ match.expense.amount | money }}</li>
                      }
                    </ul>
                  </div>
                }
                @if (expenseMode() === 'LINK') {
                  @if (selectedReconciliation(); as selection) {
                    <div class="hint wide selected-existing-expense">
                      <span>Se vinculará el gasto existente #{{ selection.expenseId }} al guardar el pago (no se crea otro gasto). {{ treatmentLabel2(selection) }}</span>
                      <span class="inline-actions">
                        <button class="button secondary" type="button" (click)="startSelectExistingExpense()">Cambiar gasto</button>
                        <button class="btn-danger" type="button" (click)="clearSelectedReconciliation()">Quitar</button>
                      </span>
                    </div>
                  } @else {
                    <div class="hint wide selected-existing-expense">
                      <span>Aún no elegiste el gasto. Completa capital y fecha del pago y busca el gasto que ya registraste.</span>
                      <button class="button btn-info" type="button" (click)="startSelectExistingExpense()">Elegir gasto existente</button>
                    </div>
                  }
                }
                }
                @if (!editingPayment() && paymentForm.controls.createExpense.value) {
                  <div class="associated-expense-fields wide">
                    <p class="hint">El gasto asociado usara el monto total pagado (capital + interes) y la misma fecha del pago.</p>
                    <label class="field">
                      <span>Categoría del gasto</span>
                      <select formControlName="categoryId">
                        <option [ngValue]="0">Selecciona</option>
                        @for (category of expenseCategories(); track category.id) {
                          <option [ngValue]="category.id">{{ category.name }}</option>
                        }
                      </select>
                    </label>
                    <label class="field">
                      <span>Medio de pago del gasto</span>
                      <select formControlName="paymentMethodId">
                        <option [ngValue]="0">Selecciona</option>
                        @for (method of paymentMethods(); track method.id) {
                          <option [ngValue]="method.id">{{ method.name }}</option>
                        }
                      </select>
                    </label>
                    <label class="field wide">
                      <span>Descripción del gasto</span>
                      <input type="text" formControlName="expenseDescription">
                    </label>
                    @if (paymentForm.hasError('associatedExpenseRequired') && paymentForm.touched) {
                      <p class="form-error">Categoría, medio de pago y descripción son requeridos para crear el gasto asociado.</p>
                    }
                    @if (!expenseCategories().length || !paymentMethods().length) {
                      <p class="form-error">Necesitas categorías de gasto activas y medios de pago activos para crear el gasto asociado.</p>
                    }
                  </div>
                }
                <div class="form-actions">
                  <button class="button btn-success" type="submit" [disabled]="paymentForm.invalid || debtsStore.isSaving()" [attr.aria-busy]="debtsStore.isSaving() ? 'true' : null">
                    {{ debtsStore.isSaving() ? 'Guardando…' : editingPayment() ? 'Guardar cambios' : 'Guardar pago' }}
                  </button>
                  <button class="btn-danger" type="button" [disabled]="debtsStore.isSaving()" (click)="closePaymentForm()">Cancelar</button>
                </div>
              </form>
            } @else if (canRegisterPayment(debt)) {
              <button id="detail-register-payment" class="button btn-success" type="button" (click)="startPayment(debt)">Registrar pago</button>
            }

            @if (isInterestOnly(debt) && debt.state === 'ACTIVE') {
              <ef-capital-movements [accountId]="accountId()" [debt]="debt" [canWrite]="accountStore.selectedAccount()?.status === 'ACTIVE'" [paymentMethods]="paymentMethods()" [members]="accountMembers()" />
            }
            } @else {
            <form class="filters compact" [formGroup]="paymentFilterForm" (ngSubmit)="applyPaymentFilters()">
              <label>
                <span>Desde</span>
                <input type="date" formControlName="from">
              </label>
              <label>
                <span>Hasta</span>
                <input type="date" formControlName="to">
              </label>
              <label>
                <span>Tipo</span>
                <select formControlName="paymentType">
                  <option value="">Todos</option>
                  @for (type of paymentTypes; track type) {
                    <option [value]="type">{{ enumLabel(type) }}</option>
                  }
                </select>
              </label>
              <label>
                <span>Estado</span>
                <select formControlName="status">
                  @for (status of paymentStatuses; track status) {
                    <option [value]="status">{{ enumLabel(status) }}</option>
                  }
                </select>
              </label>
              <button type="submit">Filtrar pagos</button>
              <button type="button" (click)="clearFilters()">Limpiar filtros</button>
            </form>

            @if (debtsStore.isLoadingPayments()) {
              <p class="muted">Cargando pagos...</p>
            } @else if (!debtsStore.payments().length) {
              <p class="muted">Sin pagos registrados para esta deuda.</p>
            } @else {
              <div class="payment-list">
                @for (payment of debtsStore.payments(); track payment.id) {
                  <article class="payment-row">
                    <div>
                      <strong>{{ payment.paymentDate | dateEs }}</strong>
                      <span>{{ enumLabel(payment.paymentType) }} - {{ enumLabel(payment.status) }}</span>
                      @if (isInterestOnly(debt) && payment.paymentKind) {
                        <span class="badge-kind">{{ paymentKindText(payment.paymentKind) }}</span>
                      }
                      @if (payment.interestAmount > 0) {
                        <span class="payment-breakdown">
                          Capital: {{ payment.capitalAmount | money }} ·
                          Interes: {{ payment.interestAmount | money }}
                        </span>
                      }
                    </div>
                    <div class="payment-row-side">
                      <strong>{{ payment.amount | money }}</strong>
                      @if (payment.cashflowTreatment === 'ALREADY_WITHHELD') {
                        <span class="payment-breakdown">Ya descontado de ingresos</span>
                      }
                      @if (payment.paymentMethodId) {
                        <span class="payment-breakdown" data-testid="payment-method-used">Medio de pago: {{ paymentMethodNames()[payment.paymentMethodId] || '#' + payment.paymentMethodId }}</span>
                      }
                      @if (payment.reconciledExpenseId) {
                        <span class="badge-reconciled">Conciliado con gasto #{{ payment.reconciledExpenseId }}</span>
                      }
                      @if (canAdjustPayment(debt, payment)) {
                        <div class="payment-row-actions">
                          @if (paymentForeign(payment)) {
                            <p class="hint" role="note" data-testid="payment-foreign-note">Este pago movió una cuenta financiera ajena: solo su titular puede editarlo, cambiar su tratamiento o eliminarlo.</p>
                          }
                          @if (payment.reconciledExpenseId) {
                            <button class="button secondary btn-sm" type="button" (click)="viewReconciliation(payment)">Ver conciliación</button>
                          } @else if (canLinkPayment(debt, payment)) {
                            <button class="button secondary btn-sm" type="button" [disabled]="debtsStore.isSaving()" (click)="startLinkExpense(payment)">Vincular gasto existente</button>
                          } @else if (linkBlockedReason(debt, payment); as blocked) {
                            <button class="button secondary btn-sm" type="button" disabled [attr.title]="blocked">Vincular gasto existente</button>
                          }
                          <button class="button secondary btn-sm" type="button" [disabled]="debtsStore.isSaving() || !!payment.reconciledExpenseId || paymentForeign(payment)" [attr.title]="payment.reconciledExpenseId ? 'Conciliado: desvincule primero' : null" (click)="startReclassify(payment)">Cambiar tratamiento de caja</button>
                          <button class="btn-info btn-sm" type="button" [disabled]="debtsStore.isSaving() || paymentForeign(payment)" (click)="startEditPayment(payment)">{{ payment.reconciledExpenseId ? 'Editar pago' : 'Editar' }}</button>
                          <button type="button" class="btn-danger btn-sm" [disabled]="debtsStore.isSaving() || !!payment.reconciledExpenseId || paymentForeign(payment)" [attr.title]="payment.reconciledExpenseId ? 'Conciliado: desvincule primero' : null" (click)="deletePayment(payment)">Eliminar</button>
                        </div>
                      }
                    </div>
                  </article>
                }
              </div>
            }
            }
          </aside>
        }
      </div>
      @if (reclassifyingPayment(); as payment) {
        <div class="modal-backdrop" (click)="closeReclassify()" (keydown.escape)="closeReclassify()">
          <div #reclassifyPanel class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="reclassify-title" tabindex="-1" (click)="$event.stopPropagation()" (keydown)="trapTab($event, reclassifyPanel)">
            <h2 id="reclassify-title">Cambiar tratamiento de caja</h2>
            <dl class="reclassify-summary">
              <div><dt>Fecha del pago</dt><dd>{{ payment.paymentDate | dateEs }}</dd></div>
              <div><dt>Importe total</dt><dd>{{ payment.amount | money }}</dd></div>
              <div><dt>Tratamiento actual</dt><dd>{{ treatmentLabel(payment.cashflowTreatment) }}</dd></div>
            </dl>
            <form [formGroup]="reclassifyForm" (ngSubmit)="confirmReclassify()">
              <label class="field">
                <span>Nuevo tratamiento</span>
                <select formControlName="cashflowTreatment">
                  <option value="CASH_OUTFLOW">{{ treatmentLabel('CASH_OUTFLOW') }}</option>
                  <option value="ALREADY_WITHHELD" [disabled]="payment.hasAssociatedExpense">{{ treatmentLabel('ALREADY_WITHHELD') }}</option>
                </select>
              </label>
              @if (payment.hasAssociatedExpense) {
                <p class="hint">No se puede marcar como "ya descontado" porque este pago tiene un gasto asociado activo: se contaría dos veces.</p>
              }
              <p class="hint">
                "Salida de caja" resta el pago del neto de caja. "Ya descontado de mis ingresos" no lo resta de nuevo (el ingreso registrado ya viene sin ese importe).
                Cambia solo los análisis de caja; los indicadores de deuda y el presupuesto no cambian.
              </p>
              <label class="field">
                <span>Motivo (5 a 500 caracteres)</span>
                <textarea rows="3" maxlength="500" formControlName="reason"></textarea>
              </label>
              @if (reclassifyForm.controls.reason.touched && reclassifyForm.controls.reason.invalid) {
                <p class="form-error">El motivo es obligatorio y debe tener entre 5 y 500 caracteres.</p>
              }
              <p class="hint"><strong>Esta operación no modifica el capital, los intereses ni el saldo pendiente.</strong></p>
              @if (reclassifyError(); as message) {
                <p class="form-error" role="alert">{{ message }}</p>
              }
              <div class="form-actions">
                <button class="button btn-success" type="submit" [disabled]="reclassifyForm.invalid || debtsStore.isSaving()" [attr.aria-busy]="debtsStore.isSaving() ? 'true' : null">{{ debtsStore.isSaving() ? 'Guardando…' : 'Confirmar cambio' }}</button>
                <button type="button" [disabled]="debtsStore.isSaving()" (click)="closeReclassify()">Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      }
      @if (linkingPayment(); as payment) {
        @if (selectedDebt(); as debt) {
          <ef-reconcile-expense-dialog
            [accountId]="accountId()"
            [debt]="debt"
            [payment]="payment"
            [categoryNames]="categoryNames()"
            [paymentMethodNames]="paymentMethodNames()"
            [participantNames]="participantNames()"
            (closed)="linkingPayment.set(null)"
            (reconciled)="onReconciled($event)" />
        }
      }
      @if (selectingExistingExpense()) {
        @if (selectedDebt(); as debt) {
          <ef-reconcile-expense-dialog
            [accountId]="accountId()"
            [debt]="debt"
            [proposedPayment]="proposedPayment()"
            [categoryNames]="categoryNames()"
            [paymentMethodNames]="paymentMethodNames()"
            [participantNames]="participantNames()"
            (closed)="selectingExistingExpense.set(false)"
            (selected)="onExistingExpenseSelected($event)" />
        }
      }
      @if (viewingReconciliationPayment(); as payment) {
        @if (selectedDebt(); as debt) {
          <ef-reconciliation-detail-dialog
            [accountId]="accountId()"
            [debt]="debt"
            [payment]="payment"
            [canWrite]="accountStore.selectedAccount()?.status === 'ACTIVE'"
            (closed)="viewingReconciliationPayment.set(null)"
            (unlinked)="onUnlinked()" />
        }
      }
    </section>
  `
})
export class DebtsPageComponent implements OnInit {
  private readonly inFlight = new Set<string>();
  private readonly dialog = inject(DialogService);
  protected readonly debtsStore = inject(DebtsStore);
  protected readonly accountStore = inject(AccountStore);
  protected readonly enumLabel = enumLabel;
  protected readonly isInterestOnly = isInterestOnly;
  protected readonly paymentKindText = paymentKindText;
  private readonly authStore = inject(AuthStore);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly catalogsApi = inject(CatalogsApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly selectedDebt = computed(() => this.debtsStore.selectedDebt());
  readonly canCreateDebt = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  readonly showDebtForm = signal(false);
  readonly showPaymentForm = signal(false);
  readonly detailTab = signal<'summary' | 'history'>('summary');
  readonly editingPayment = signal<DebtPaymentResponseDto | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly paymentFormError = signal<string | null>(null);
  readonly linkingPayment = signal<DebtPaymentResponseDto | null>(null);
  readonly viewingReconciliationPayment = signal<DebtPaymentResponseDto | null>(null);
  readonly selectingExistingExpense = signal(false);
  /** EF-03: third option of the expense choice ("vincular un gasto que ya tengo"). */
  readonly linkMode = signal(false);
  readonly selectionInvalidated = signal(false);
  readonly expenseMode = computed<'NONE' | 'CREATE' | 'LINK'>(() => (this.linkMode() ? 'LINK' : this.createExpenseValue() ? 'CREATE' : 'NONE'));
  private readonly createExpenseValue = signal(false);
  readonly proposedPayment = signal<ProposedPayment | null>(null);
  readonly selectedReconciliation = signal<ReconcileExpenseRequest | null>(null);
  readonly duplicateMatches = signal<DuplicatePaymentMatch[]>([]);
  readonly reclassifyingPayment = signal<DebtPaymentResponseDto | null>(null);
  readonly reclassifyError = signal<string | null>(null);
  readonly reclassifyForm = this.fb.group({
    cashflowTreatment: ['ALREADY_WITHHELD' as DebtPaymentCashflowTreatment, [Validators.required]],
    reason: ['', [Validators.required, reasonLengthValidator]]
  });
  readonly expenseCategories = signal<CategoryResponseDto[]>([]);
  readonly paymentMethods = signal<PaymentMethodResponseDto[]>([]);
  readonly accountMembers = signal<AccountMemberResponseDto[]>([]);
  readonly assignableParticipants = computed(() => {
    const activeMembers = this.accountMembers().filter((member) => member.status === 'ACTIVE');
    const account = this.accountStore.selectedAccount();
    const currentParticipantId = this.authStore.user()?.participantId;

    if (account?.currentUserRole === 'ACCOUNT_ADMIN') {
      return activeMembers;
    }

    return activeMembers.filter((member) => member.participantId === currentParticipantId);
  });

  readonly categoryNames = computed(() => Object.fromEntries(this.expenseCategories().map((category) => [category.id, category.name])));
  private readonly liquidityStore = inject(LiquidityStore);

  /** EF-09 (D4): MEMBER no puede mover cuentas financieras ajenas (el backend responde 403 `DEBT_FINANCIAL_ACCOUNT_NOT_ALLOWED`). */
  isForeignMethod(methodId: number | null | undefined, date?: string | null): boolean {
    return this.liquidityStore.isMethodForeign(methodId, date);
  }

  paymentForeign(payment: DebtPaymentResponseDto): boolean {
    return !!payment.paymentMethodId && this.liquidityStore.isMethodForeign(payment.paymentMethodId, payment.paymentDate);
  }

  hasForeignMethods(date?: string | null): boolean {
    return this.paymentMethods().some((method) => this.liquidityStore.isMethodForeign(method.id, date));
  }

  readonly paymentMethodNames = computed(() => Object.fromEntries(this.paymentMethods().map((method) => [method.id, method.name])));
  readonly participantNames = computed(() =>
    Object.fromEntries(this.accountMembers().map((member) => [member.participantId, this.participantLabel(member)]))
  );

  readonly debtStates: DebtState[] = ['ACTIVE', 'PAID', 'CANCELLED'];
  readonly sourceTypes: DebtSourceType[] = ['MANUAL', 'INSTALLMENT_EXPENSE'];
  readonly paymentTypes: DebtPaymentType[] = ['INSTALLMENT', 'CAPITAL_PAYMENT'];
  readonly paymentStatuses: DebtPaymentStatus[] = ['ACTIVE', 'CANCELLED'];

  readonly debtFilterForm = this.fb.group({
    state: ['ACTIVE' as DebtState],
    sourceType: [''],
    from: [''],
    to: ['']
  });

  readonly manualDebtForm = this.fb.group(
    {
      name: ['', [Validators.required, Validators.maxLength(150)]],
      description: ['', [Validators.maxLength(500)]],
      totalAmount: [0, [Validators.required, Validators.min(0.01)]],
      installmentCount: [null as number | null, [Validators.min(1)]],
      installmentAmount: [null as number | null, [Validators.min(0.01)]],
      startDate: [today(), [Validators.required]],
      dueDate: [''],
      notes: ['', [Validators.maxLength(1000)]],
      participantId: [''],
      repaymentMode: ['STANDARD' as RepaymentMode],
      periodicInterestRatePercent: [null as number | null],
      originatedOn: [''],
      initialPrincipalDate: [''],
      initialPrincipalDatePrecision: ['UNKNOWN' as DatePrecision],
      includeInBudget: [false]
      ,budgetCategoryId: [0]
    },
    { validators: [installmentPairValidator, interestOnlyValidator, budgetCategoryRequiredValidator] }
  );
  private readonly repaymentModeValue = signal<RepaymentMode>('STANDARD');
  readonly interestOnlyMode = computed(() => this.repaymentModeValue() === 'INTEREST_ONLY');

  readonly paymentFilterForm = this.fb.group({
    from: [''],
    to: [''],
    paymentType: [''],
    status: ['ACTIVE' as DebtPaymentStatus]
  });

  readonly paymentForm = this.fb.group(
    {
      paymentType: ['INSTALLMENT' as DebtPaymentType, [Validators.required]],
      capitalAmount: [0, [Validators.required, Validators.min(0)]],
      interestAmount: [0, [Validators.min(0)]],
      paymentDate: [today(), [Validators.required]],
      notes: ['', [Validators.maxLength(1000)]],
      createExpense: [false],
      alreadyWithheld: [false],
      categoryId: [0],
      paymentMethodId: [0],
      /** EF-09: medio de pago del pago sin gasto asociado (0 = ninguno). */
      cashPaymentMethodId: [0],
      expenseDescription: ['', [Validators.maxLength(500)]],
      paymentMethodAction: ['KEEP' as 'KEEP' | 'CHANGE' | 'REMOVE']
    },
    { validators: [associatedExpenseValidator, debtPaymentAmountValidator] }
  );

  ngOnInit(): void {
    this.manualDebtForm.controls.repaymentMode.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((mode) => {
      this.repaymentModeValue.set(mode);
      if (mode === 'INTEREST_ONLY') {
        this.manualDebtForm.patchValue({ installmentCount: null, installmentAmount: null }, { emitEvent: false });
      }
    });
    this.paymentForm.controls.alreadyWithheld.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((withheld) => {
      const createExpense = this.paymentForm.controls.createExpense;
      if (withheld) {
        // ALREADY_WITHHELD no admite medio de pago (422 DEBT_PAYMENT_METHOD_NOT_ALLOWED).
        this.paymentForm.controls.cashPaymentMethodId.setValue(0);
        createExpense.setValue(false);
        createExpense.disable();
        this.linkMode.set(false);
        this.selectedReconciliation.set(null);
      } else {
        createExpense.enable();
      }
    });
    this.paymentForm.controls.createExpense.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((create) => {
      this.createExpenseValue.set(!!create);
      if (create) {
        this.linkMode.set(false);
        this.selectedReconciliation.set(null);
      }
    });
    // A selected existing expense was previewed for specific payment data: any change to it invalidates the selection.
    merge(
      this.paymentForm.controls.paymentType.valueChanges,
      this.paymentForm.controls.capitalAmount.valueChanges,
      this.paymentForm.controls.interestAmount.valueChanges,
      this.paymentForm.controls.paymentDate.valueChanges
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.selectedReconciliation()) {
          this.selectionInvalidated.set(true);
        }
        this.selectedReconciliation.set(null);
      });
    // Informational duplicate warning: never blocks and never selects anything.
    merge(
      this.paymentForm.controls.capitalAmount.valueChanges,
      this.paymentForm.controls.interestAmount.valueChanges,
      this.paymentForm.controls.paymentDate.valueChanges
    )
      .pipe(
        debounceTime(400),
        switchMap(() => this.checkDuplicates()),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((matches) => this.duplicateMatches.set(matches));
    this.loadCatalogs();
    this.loadMembers();
    this.patchFilterForms(this.debtsStore.loadPersistedFilters(this.accountId()));
    this.debtsStore.loadDebts(this.accountId()).pipe(take(1)).subscribe({ error: () => undefined });
    this.openDebtFromQueryParam();
  }

  private openDebtFromQueryParam(): void {
    const openDebtId = Number(this.route.snapshot.queryParamMap.get('openDebtId'));
    const openPaymentId = Number(this.route.snapshot.queryParamMap.get('openPaymentId'));

    if (!openDebtId) {
      return;
    }

    this.paymentFormError.set(null);
    this.showPaymentForm.set(false);
    this.detailTab.set('summary');
    this.debtsStore.getDebt(this.accountId(), openDebtId).pipe(
      take(1),
      switchMap(() => openPaymentId
        ? this.debtsStore.getPayment(this.accountId(), openDebtId, openPaymentId)
        : this.debtsStore.loadPayments(this.accountId(), openDebtId))
    ).subscribe({
      next: (result) => {
        if (openPaymentId && !Array.isArray(result)) queueMicrotask(() => this.startEditPayment(result));
      },
      error: () => undefined
    });
  }

  applyDebtFilters(): void {
    const raw = this.debtFilterForm.getRawValue();

    this.debtsStore
      .loadDebts(this.accountId(), {
        state: raw.state,
        sourceType: raw.sourceType ? (raw.sourceType as DebtSourceType) : null,
        participantId: null,
        from: raw.from || null,
        to: raw.to || null
      },
      { persist: true })
      .pipe(take(1))
      .subscribe({ error: () => undefined });
  }

  clearFilters(): void {
    this.patchFilterForms(this.debtsStore.clearPersistedFilters(this.accountId()));
    this.debtsStore.loadDebts(this.accountId()).pipe(take(1)).subscribe({ error: () => undefined });

    const debt = this.selectedDebt();
    if (debt) {
      this.debtsStore.loadPayments(this.accountId(), debt.id).pipe(take(1)).subscribe({ error: () => undefined });
    }
  }

  startCreateDebt(): void {
    if (!this.canCreateDebt()) {
      return;
    }

    this.debtFormTrigger = rememberFocus();
    this.successMessage.set(null);
    this.manualDebtForm.reset({
      name: '',
      description: '',
      totalAmount: 0,
      installmentCount: null,
      installmentAmount: null,
      startDate: today(),
      dueDate: '',
      notes: '',
      participantId: '',
      repaymentMode: 'STANDARD',
      periodicInterestRatePercent: null,
      originatedOn: '',
      initialPrincipalDate: '',
      initialPrincipalDatePrecision: 'UNKNOWN',
      includeInBudget: false
      ,budgetCategoryId: 0
    });
    this.repaymentModeValue.set('STANDARD');
    this.showDebtForm.set(true);
  }

  saveManualDebt(): void {
    if (this.manualDebtForm.invalid || !this.canCreateDebt()) {
      this.manualDebtForm.markAllAsTouched();
      return;
    }

    const raw = this.manualDebtForm.getRawValue();
    const request: CreateManualDebtRequest =
      raw.repaymentMode === 'INTEREST_ONLY'
        ? {
            // EF-05: sin installmentCount/installmentAmount (el backend responde 422 si se envían).
            name: raw.name,
            description: raw.description || null,
            totalAmount: raw.totalAmount,
            startDate: raw.startDate,
            dueDate: raw.dueDate || null,
            notes: raw.notes || null,
            participantId: this.selectedParticipantId(raw.participantId),
            repaymentMode: 'INTEREST_ONLY',
            periodicInterestRate: percentToFraction(raw.periodicInterestRatePercent),
            interestPeriod: 'MONTHLY',
            originatedOn: raw.originatedOn || null,
            initialPrincipalDate: raw.initialPrincipalDatePrecision === 'UNKNOWN' ? null : raw.initialPrincipalDate || null,
            initialPrincipalDatePrecision: raw.initialPrincipalDatePrecision,
            includeInBudget: raw.includeInBudget
            ,budgetCategoryId: raw.budgetCategoryId || null
          }
        : {
            name: raw.name,
            description: raw.description || null,
            totalAmount: raw.totalAmount,
            repaymentMode: 'STANDARD',
            installmentCount: raw.installmentCount,
            installmentAmount: raw.installmentAmount,
            startDate: raw.startDate,
            dueDate: raw.dueDate || null,
            notes: raw.notes || null,
            participantId: this.selectedParticipantId(raw.participantId),
            includeInBudget: raw.includeInBudget
            ,budgetCategoryId: raw.budgetCategoryId || null
          };

    this.debtsStore
      .createManualDebt(this.accountId(), request)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.successMessage.set('Deuda manual creada.');
          this.showDebtForm.set(false);
          restoreFocus(this.debtFormTrigger, '#create-debt-trigger');
        },
        error: () => undefined
      });
  }

  cancelDebtForm(): void {
    if (this.debtsStore.isSaving()) {
      return;
    }

    this.showDebtForm.set(false);
    restoreFocus(this.debtFormTrigger, '#create-debt-trigger');
  }

  selectDebt(debt: DebtResponseDto): void {
    this.paymentFormError.set(null);
    this.showPaymentForm.set(false);
    this.debtsStore.getDebt(this.accountId(), debt.id).pipe(take(1)).subscribe({ error: () => undefined });
    this.debtsStore.loadPayments(this.accountId(), debt.id).pipe(take(1)).subscribe({ error: () => undefined });
    this.budgetPlanForm.patchValue({ includeInBudget: !!debt.includeInBudget, budgetCategoryId: debt.budgetCategoryId ?? 0 });
  }

  readonly budgetPlanForm = this.fb.group({ includeInBudget: [false], budgetCategoryId: [0] });

  saveBudgetPlan(debt: DebtResponseDto): void {
    const raw = this.budgetPlanForm.getRawValue();
    this.debtsStore.updateBudgetPlan(this.accountId(), debt.id, {
      includeInBudget: !!raw.includeInBudget,
      budgetCategoryId: raw.includeInBudget && raw.budgetCategoryId ? Number(raw.budgetCategoryId) : null
    }).pipe(take(1)).subscribe({
      next: () => this.successMessage.set('Planificación presupuestaria actualizada.'),
      error: () => undefined
    });
  }

  closeDetail(): void {
    this.debtsStore.selectedDebt.set(null);
    this.debtsStore.payments.set([]);
    this.showPaymentForm.set(false);
    this.detailTab.set('summary');
  }

  startPayment(debt: DebtResponseDto): void {
    if (!this.canRegisterPayment(debt)) {
      return;
    }

    if (this.selectedDebt()?.id !== debt.id) {
      this.selectDebt(debt);
    }

    this.paymentFormTrigger = rememberFocus();
    this.paymentFormError.set(null);
    this.editingPayment.set(null);
    this.selectedReconciliation.set(null);
    this.linkMode.set(false);
    this.createExpenseValue.set(false);
    this.selectionInvalidated.set(false);
    this.duplicateMatches.set([]);
    this.detailTab.set('summary');
    this.paymentForm.reset({
      paymentType: 'INSTALLMENT',
      capitalAmount: 0,
      // EF-05: sugerencia EDITABLE (nunca forzada ni validada contra el esperado) en deudas de interés periódico.
      interestAmount: isInterestOnly(debt) ? this.expectedInterest(debt) : 0,
      paymentDate: today(),
      notes: '',
      createExpense: false,
      alreadyWithheld: false,
      categoryId: 0,
      paymentMethodId: 0,
      cashPaymentMethodId: 0,
      expenseDescription: ''
    });
    this.paymentForm.controls.createExpense.enable();
    this.showPaymentForm.set(true);
  }

  // --- EF-03: conciliación ---

  canLinkPayment(debt: DebtResponseDto, payment: DebtPaymentResponseDto): boolean {
    return this.canAdjustPayment(debt, payment) && !payment.reconciledExpenseId && !this.linkBlockedReason(debt, payment);
  }

  /** Why the link action is not available (null when it is). Shown as the tooltip of the disabled button. */
  linkBlockedReason(debt: DebtResponseDto, payment: DebtPaymentResponseDto): string | null {
    if (payment.cashflowTreatment === 'ALREADY_WITHHELD') {
      return 'Un pago ya descontado de los ingresos no se puede conciliar con un gasto.';
    }

    if (debt.sourceType !== 'MANUAL' || debt.originExpenseId) {
      return 'Por ahora solo se concilian pagos de deudas manuales (las deudas derivadas de gastos en cuotas no se admiten).';
    }

    return null;
  }

  startLinkExpense(payment: DebtPaymentResponseDto): void {
    const debt = this.selectedDebt();

    if (!debt || !this.canLinkPayment(debt, payment)) {
      return;
    }

    this.successMessage.set(null);
    this.linkingPayment.set(payment);
  }

  viewReconciliation(payment: DebtPaymentResponseDto): void {
    this.viewingReconciliationPayment.set(payment);
  }

  onReconciled(reconciliation: DebtPaymentReconciliation): void {
    this.linkingPayment.set(null);
    this.successMessage.set(`Pago conciliado con el gasto #${reconciliation.expenseId}. No se eliminó ni modificó ningún registro.`);
  }

  onUnlinked(): void {
    this.viewingReconciliationPayment.set(null);
    this.successMessage.set('Conciliación desvinculada. Ambos registros recuperan su comportamiento anterior.');
  }

  startSelectExistingExpense(): void {
    const debt = this.selectedDebt();
    const raw = this.paymentForm.getRawValue();

    if (!debt || this.paymentForm.invalid || raw.alreadyWithheld || raw.createExpense) {
      this.paymentForm.markAllAsTouched();
      return;
    }

    this.proposedPayment.set({
      paymentType: raw.paymentType,
      capitalAmount: raw.capitalAmount,
      interestAmount: raw.paymentType === 'CAPITAL_PAYMENT' ? 0 : raw.interestAmount,
      paymentDate: raw.paymentDate,
      participantId: this.authStore.user()?.participantId ?? null
    });
    this.selectingExistingExpense.set(true);
  }

  setExpenseMode(mode: 'NONE' | 'CREATE' | 'LINK'): void {
    const control = this.paymentForm.controls.createExpense;

    if (this.paymentForm.controls.alreadyWithheld.value && mode !== 'NONE') {
      return;
    }

    this.selectionInvalidated.set(false);

    if (mode === 'LINK') {
      control.setValue(false);
      this.linkMode.set(true);

      if (!this.selectedReconciliation()) {
        this.startSelectExistingExpense();
      }

      return;
    }

    this.linkMode.set(false);
    this.selectedReconciliation.set(null);
    control.setValue(mode === 'CREATE');
  }

  onExistingExpenseSelected(request: ReconcileExpenseRequest): void {
    this.linkMode.set(true);
    this.selectionInvalidated.set(false);
    this.selectedReconciliation.set(request);
    this.selectingExistingExpense.set(false);
    this.paymentForm.controls.createExpense.setValue(false, { emitEvent: false });
    this.paymentForm.controls.alreadyWithheld.setValue(false, { emitEvent: false });
  }

  clearSelectedReconciliation(): void {
    this.selectedReconciliation.set(null);
    this.linkMode.set(false);
  }

  treatmentLabel2(selection: ReconcileExpenseRequest): string {
    return selection.differenceTreatment ? `Tratamiento de la diferencia: ${treatmentShortLabel(selection.differenceTreatment)}.` : '';
  }

  private checkDuplicates() {
    const debt = this.selectedDebt();
    const raw = this.paymentForm.getRawValue();
    const amount = Number(raw.capitalAmount || 0) + (raw.paymentType === 'CAPITAL_PAYMENT' ? 0 : Number(raw.interestAmount || 0));

    if (!debt || !this.showPaymentForm() || this.editingPayment() || !raw.paymentDate || amount <= 0) {
      return of([] as DuplicatePaymentMatch[]);
    }

    return this.debtsStore.checkPossibleDuplicatePayment(this.accountId(), debt.id, raw.paymentDate, amount).pipe(
      switchMap((response) => of(response.possibleMatches ?? [])),
      catchError(() => of([] as DuplicatePaymentMatch[]))
    );
  }

  treatmentLabel(treatment: DebtPaymentCashflowTreatment | undefined): string {
    return treatment === 'ALREADY_WITHHELD' ? 'Ya descontado de mis ingresos' : 'Salida de caja';
  }

  startReclassify(payment: DebtPaymentResponseDto): void {
    const debt = this.selectedDebt();

    if (!debt || !this.canAdjustPayment(debt, payment)) {
      return;
    }

    const current = payment.cashflowTreatment ?? 'CASH_OUTFLOW';
    this.reclassifyTrigger = rememberFocus();
    this.reclassifyError.set(null);
    this.reclassifyForm.reset({
      cashflowTreatment: current === 'ALREADY_WITHHELD' ? 'CASH_OUTFLOW' : payment.hasAssociatedExpense ? 'CASH_OUTFLOW' : 'ALREADY_WITHHELD',
      reason: ''
    });
    this.reclassifyingPayment.set(payment);
    setTimeout(() => document.querySelector<HTMLElement>('.modal-panel select, .modal-panel textarea')?.focus());
  }

  closeReclassify(): void {
    if (this.debtsStore.isSaving()) {
      return;
    }

    this.reclassifyingPayment.set(null);
    this.reclassifyError.set(null);
    restoreFocus(this.reclassifyTrigger);
  }

  confirmReclassify(): void {
    const debt = this.selectedDebt();
    const payment = this.reclassifyingPayment();

    if (!debt || !payment || this.reclassifyForm.invalid || !this.canAdjustPayment(debt, payment)) {
      this.reclassifyForm.markAllAsTouched();
      return;
    }

    const raw = this.reclassifyForm.getRawValue();

    if (raw.cashflowTreatment === 'ALREADY_WITHHELD' && payment.hasAssociatedExpense) {
      this.reclassifyError.set('Un pago con gasto asociado activo no puede marcarse como ya descontado.');
      return;
    }

    this.debtsStore
      .reclassifyPaymentCashflowTreatment(this.accountId(), debt.id, payment.id, {
        cashflowTreatment: raw.cashflowTreatment,
        reason: raw.reason.trim()
      })
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.successMessage.set('Tratamiento de caja actualizado.');
          this.reclassifyingPayment.set(null);
          restoreFocus(this.reclassifyTrigger);
          this.reclassifyError.set(null);
        },
        error: () => {
          const code = this.debtsStore.error()?.code;

          // El mensaje queda junto al formulario: se descarta del panel superior para que aparezca una sola vez.
          this.reclassifyError.set(code ? this.friendlyError(code, 'No se pudo cambiar el tratamiento de caja.') : 'No se pudo cambiar el tratamiento de caja.');
          this.debtsStore.clearError();
        }
      });
  }

  startEditPayment(payment: DebtPaymentResponseDto): void {
    const debt = this.selectedDebt();

    if (!debt || !this.canAdjustPayment(debt, payment)) {
      return;
    }

    this.paymentFormTrigger = rememberFocus();
    this.paymentFormError.set(null);
    this.editingPayment.set(payment);
    this.detailTab.set('summary');
    this.paymentForm.reset({
      paymentType: payment.paymentType,
      capitalAmount: payment.capitalAmount,
      interestAmount: payment.interestAmount,
      paymentDate: payment.paymentDate,
      notes: payment.notes ?? '',
      createExpense: false,
      alreadyWithheld: false,
      categoryId: 0,
      paymentMethodId: 0,
      cashPaymentMethodId: payment.paymentMethodId ?? 0,
      expenseDescription: payment.expenseDescription ?? '',
      paymentMethodAction: 'KEEP'
    });
    for (const control of [this.paymentForm.controls.paymentType, this.paymentForm.controls.capitalAmount, this.paymentForm.controls.interestAmount, this.paymentForm.controls.paymentDate]) {
      control.enable();
    }
    this.showPaymentForm.set(true);
  }

  closePaymentForm(): void {
    if (this.debtsStore.isSaving()) {
      return;
    }

    this.dismissPaymentForm();
    restoreFocus(this.paymentFormTrigger, '#detail-register-payment');
  }

  private dismissPaymentForm(): void {
    for (const control of [this.paymentForm.controls.paymentType, this.paymentForm.controls.capitalAmount, this.paymentForm.controls.interestAmount, this.paymentForm.controls.paymentDate]) {
      control.enable({ emitEvent: false });
    }
    this.showPaymentForm.set(false);
    this.editingPayment.set(null);
    this.paymentFormError.set(null);
    this.linkMode.set(false);
    this.selectionInvalidated.set(false);
  }

  deletePayment(payment: DebtPaymentResponseDto): void {
    const debt = this.selectedDebt();

    if (!debt || !this.canAdjustPayment(debt, payment)) {
      return;
    }

    const accountId = this.accountId();
    const inFlightKey = `deletePayment:${payment.id}`;

    void confirmGuarded(this.inFlight, inFlightKey, () => this.dialog.confirm({ title: '¿Eliminar este pago?', message: payment.hasAssociatedExpense ? 'El saldo de la deuda se restaurará y su gasto asociado se cancelará.' : 'El saldo de la deuda se restaurará.', confirmLabel: 'Eliminar pago', destructive: true }), () => this.accountId() === accountId && this.selectedDebt()?.id === debt.id && this.canAdjustPayment(debt, payment)).then((proceed) => {
      if (!proceed) {
        return;
      }

      this.debtsStore
        .cancelPayment(accountId, debt.id, payment.id)
        .pipe(take(1), finalize(() => this.inFlight.delete(inFlightKey)))
        .subscribe({
          next: () => {
            this.successMessage.set('Pago eliminado.');
            this.dismissPaymentForm();
          },
          error: () => undefined
        });
    });
  }

  canAdjustPayment(debt: DebtResponseDto, payment: DebtPaymentResponseDto): boolean {
    return (
      this.accountStore.selectedAccount()?.status === 'ACTIVE' &&
      debt.state !== 'CANCELLED' &&
      payment.status === 'ACTIVE'
    );
  }

  savePayment(): void {
    const debt = this.selectedDebt();
    const editing = this.editingPayment();

    if (editing) {
      this.saveEditedPayment(debt, editing);
      return;
    }

    if (!debt || this.paymentForm.invalid || !this.canRegisterPayment(debt)) {
      this.paymentForm.markAllAsTouched();
      return;
    }

    const raw = this.paymentForm.getRawValue();
    const interestAmount = raw.paymentType === 'CAPITAL_PAYMENT' ? 0 : raw.interestAmount;

    if (toCents(raw.capitalAmount) > toCents(debt.remainingAmount)) {
      this.paymentFormError.set('El pago no puede superar el saldo pendiente.');
      return;
    }

    if (this.linkMode() && !raw.alreadyWithheld && !raw.createExpense && !this.selectedReconciliation()) {
      this.paymentFormError.set('Elegiste vincular un gasto que ya tienes: selecciónalo o cambia la opción a «Solo registrar el pago».');
      return;
    }

    const request: RegisterDebtPaymentRequest = {
      paymentType: raw.paymentType,
      capitalAmount: raw.capitalAmount,
      interestAmount,
      paymentDate: raw.paymentDate,
      notes: raw.notes || null,
      createExpense: raw.alreadyWithheld ? false : raw.createExpense,
      cashflowTreatment: raw.alreadyWithheld ? 'ALREADY_WITHHELD' : 'CASH_OUTFLOW'
    };

    const reconcileExpense = this.selectedReconciliation();

    if (reconcileExpense && !raw.alreadyWithheld && !request.createExpense) {
      request.reconcileExpense = reconcileExpense;
    }

    if (!raw.alreadyWithheld && !request.createExpense && !request.reconcileExpense && raw.cashPaymentMethodId) {
      // EF-09: solo para pagos CASH_OUTFLOW sin gasto creado ni conciliado.
      request.paymentMethodId = raw.cashPaymentMethodId;
    }

    if (request.createExpense) {
      request.categoryId = raw.categoryId;
      request.paymentMethodId = raw.paymentMethodId;
      request.expenseDescription = raw.expenseDescription.trim();
    }

    this.debtsStore
      .registerPayment(this.accountId(), debt.id, request)
      .pipe(take(1))
      .subscribe({
        next: (response) => {
          this.successMessage.set(
            response.createdExpenseId
              ? 'Pago registrado y gasto asociado creado.'
              : request.reconcileExpense
                ? `Pago registrado y conciliado con el gasto #${request.reconcileExpense.expenseId}.`
                : 'Pago registrado.'
          );
          this.selectedReconciliation.set(null);
          this.duplicateMatches.set([]);
          this.paymentFormError.set(null);
          this.showPaymentForm.set(false);
          this.detailTab.set('history');
          restoreFocus(this.paymentFormTrigger, '#detail-register-payment');
        },
        error: () => {
          if (this.debtsStore.error()?.code === 'RECONCILIATION_PREVIEW_STALE') {
            this.selectedReconciliation.set(null);
            this.paymentFormError.set('Los datos cambiaron, revise nuevamente el gasto seleccionado antes de registrar el pago.');
            this.debtsStore.clearError();
          }
        }
      });
  }

  private saveEditedPayment(debt: DebtResponseDto | null, payment: DebtPaymentResponseDto): void {
    if (!debt || this.paymentForm.invalid || !this.canAdjustPayment(debt, payment)) {
      this.paymentForm.markAllAsTouched();
      return;
    }

    const raw = this.paymentForm.getRawValue();
    const interestAmount = raw.paymentType === 'CAPITAL_PAYMENT' ? 0 : raw.interestAmount;

    if (toCents(raw.capitalAmount) > toCents(debt.remainingAmount) + toCents(payment.capitalAmount)) {
      this.paymentFormError.set('El pago no puede superar el saldo pendiente.');
      return;
    }

    this.debtsStore
      .updatePayment(this.accountId(), debt.id, payment.id, {
        paymentType: raw.paymentType,
        capitalAmount: raw.capitalAmount,
        interestAmount,
        paymentDate: raw.paymentDate,
        notes: raw.notes || null,
        paymentMethodId: raw.paymentMethodAction === 'CHANGE' ? (raw.cashPaymentMethodId ? raw.cashPaymentMethodId : null) : null,
        paymentMethodAction: raw.paymentMethodAction,
        expenseDescription: raw.expenseDescription?.trim() || null
      })
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.successMessage.set('Pago actualizado.');
          this.dismissPaymentForm();
          restoreFocus(this.paymentFormTrigger, '#detail-register-payment');
          this.detailTab.set('history');
        },
        error: () => undefined
      });
  }

  applyPaymentFilters(): void {
    const debt = this.selectedDebt();

    if (!debt) {
      return;
    }

    const raw = this.paymentFilterForm.getRawValue();
    this.debtsStore
      .loadPayments(this.accountId(), debt.id, {
        from: raw.from || null,
        to: raw.to || null,
        paymentType: raw.paymentType ? (raw.paymentType as DebtPaymentType) : null,
        status: raw.status
      },
      { persist: true })
      .pipe(take(1))
      .subscribe({ error: () => undefined });
  }

  cancelDebt(debt: DebtResponseDto): void {
    if (!this.canCancelDebt(debt)) {
      return;
    }

    const accountId = this.accountId();
    const inFlightKey = `cancelDebt:${debt.id}`;

    void confirmGuarded(this.inFlight, inFlightKey, () => this.dialog.confirm({ title: '¿Cancelar esta deuda?', message: this.cancelDebtConfirmationMessage(debt), confirmLabel: 'Cancelar deuda', cancelLabel: 'Volver', destructive: true }), () => this.accountId() === accountId && this.canCancelDebt(debt)).then((proceed) => {
      if (!proceed) {
        return;
      }

      const shouldRefreshSelectedDebt = this.selectedDebt()?.id === debt.id;

      this.debtsStore
        .cancelDebt(accountId, debt.id)
        .pipe(take(1), finalize(() => this.inFlight.delete(inFlightKey)))
        .subscribe({
          next: () => {
            if (shouldRefreshSelectedDebt) {
              this.debtsStore.getDebt(accountId, debt.id).pipe(take(1)).subscribe({ error: () => undefined });
            }

            this.successMessage.set('Deuda cancelada.');
          },
          error: () => undefined
        });
    });
  }

  canRegisterPayment(debt: DebtResponseDto): boolean {
    return this.accountStore.selectedAccount()?.status === 'ACTIVE' && debt.state === 'ACTIVE';
  }

  /** EF-05: una deuda de interés periódico con pagos activos no se puede cancelar (el backend responde 422). */
  cancelBlockedByPayments(debt: DebtResponseDto): boolean {
    return (
      isInterestOnly(debt) &&
      debt.state === 'ACTIVE' &&
      ((debt.interest?.interestPaymentsCount ?? 0) > 0 || (debt.interest?.interestPaidTotal ?? 0) > 0 || (debt.capital?.capitalAmortized ?? 0) > 0)
    );
  }

  canCancelDebt(debt: DebtResponseDto): boolean {
    if (this.accountStore.selectedAccountArchived() || debt.state !== 'ACTIVE' || this.cancelBlockedByPayments(debt)) {
      return false;
    }

    const account = this.accountStore.selectedAccount();
    const participantId = this.authStore.user()?.participantId;

    return account?.currentUserRole === 'ACCOUNT_ADMIN' || debt.participantId === participantId;
  }

  paidPercent(debt: DebtResponseDto): number {
    if (debt.totalAmount <= 0) {
      return 0;
    }

    return Math.max(0, Math.min(100, Math.round(((debt.totalAmount - debt.remainingAmount) / debt.totalAmount) * 100)));
  }

  // --- EF-05: cifras de deudas de interés periódico (con respaldo si el bloque no viene) ---

  expectedInterest(debt: DebtResponseDto): number {
    return debt.interest?.expectedInterestPerPeriod ?? Math.round(debt.remainingAmount * (debt.periodicInterestRate ?? 0));
  }

  interestPaid(debt: DebtResponseDto): number {
    return debt.interest?.interestPaidTotal ?? 0;
  }

  initialPrincipal(debt: DebtResponseDto): number {
    return debt.capital?.initialPrincipal ?? debt.totalAmount;
  }

  additionalDisbursements(debt: DebtResponseDto): number {
    return debt.capital?.additionalDisbursementsTotal ?? Math.max(0, this.totalDisbursed(debt) - this.initialPrincipal(debt));
  }

  totalDisbursed(debt: DebtResponseDto): number {
    return debt.capital?.totalDisbursed ?? debt.totalAmount;
  }

  capitalAmortized(debt: DebtResponseDto): number {
    return debt.capital?.capitalAmortized ?? Math.max(0, debt.totalAmount - debt.remainingAmount);
  }

  ratePercentText(debt: DebtResponseDto): string {
    return formatPercent(debt.periodicInterestRate);
  }

  percentText(fraction: number | null | undefined): string {
    return fraction === null || fraction === undefined ? 'No disponible' : formatPercent(fraction);
  }

  paymentTypeLabel(type: DebtPaymentType, debt: DebtResponseDto): string {
    return isInterestOnly(debt) && type === 'INSTALLMENT' ? 'Cuota' : enumLabel(type);
  }

  scheduledTotal(debt: DebtResponseDto): number {
    return debt.scheduledTotalAmount ?? debt.totalAmount;
  }

  financingCost(debt: DebtResponseDto): number {
    return Math.max(0, this.scheduledTotal(debt) - debt.totalAmount);
  }

  participantLabel(member: AccountMemberResponseDto): string {
    return member.displayName ? `${member.displayName} (${member.email})` : member.email;
  }

  participantName(participantId: number): string {
    const member = this.accountMembers().find((item) => item.participantId === participantId);

    return member ? this.participantLabel(member) : `Participante ${participantId}`;
  }

  protected readonly genericError = GENERIC_ERROR_MESSAGE;
  protected readonly trapTab = (event: KeyboardEvent, panel: HTMLElement): void => trapTabKey(event, panel);
  private debtFormTrigger: HTMLElement | null = null;
  private paymentFormTrigger: HTMLElement | null = null;
  private reclassifyTrigger: HTMLElement | null = null;

  /**
   * Fecha original del préstamo: si el desembolso inicial se registró con fecha aproximada no se muestra como día
   * exacto, sino como mes y año (la precisión viene del movimiento INITIAL_PRINCIPAL ya cargado).
   */
  originalLoanDateText(debt: DebtResponseDto): string {
    const initial = this.debtsStore.capitalMovements().find((movement) => movement.debtId === debt.id && movement.movementType === 'INITIAL_PRINCIPAL');

    return initial?.datePrecision === 'APPROXIMATE' ? movementDateText(initial.movementDate ?? debt.originatedOn, 'APPROXIMATE') : (debt.originatedOn ?? '');
  }

  friendlyError(code: string, fallback: string): string {
    const reconciliation = reconciliationMessage(code) ?? interestOnlyMessage(code);

    if (reconciliation) {
      return reconciliation;
    }


    return GENERAL_DEBT_MESSAGES[code] ?? serverMessageOrGeneric(code, fallback);
  }

  private cancelDebtConfirmationMessage(debt: DebtResponseDto): string {
    if (debt.sourceType === 'INSTALLMENT_EXPENSE') {
      return 'Esta deuda viene de un gasto en cuotas. Al cancelarla también se cancelará el gasto origen y sus impactos de presupuesto. ¿Deseas continuar?';
    }

    return `Cancelar deuda "${debt.name}"?`;
  }

  private loadCatalogs(): void {
    this.catalogsApi
      .listCategories(this.accountId(), { type: 'EXPENSE', status: 'ACTIVE', size: 100, sort: 'name,asc' })
      .pipe(take(1))
      .subscribe({
        next: (page) => this.expenseCategories.set(page.content),
        error: () => this.expenseCategories.set([])
      });

    this.catalogsApi
      .listPaymentMethods(this.accountId(), { status: 'ACTIVE', size: 100, sort: 'name,asc' })
      .pipe(take(1))
      .subscribe({
        next: (page) => {
          this.paymentMethods.set(page.content);
          this.liquidityStore.loadMethodAccess(this.accountId(), page.content.map((method) => method.id));
        },
        error: () => this.paymentMethods.set([])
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

  private patchFilterForms(filters: DebtsPersistedFilters): void {
    this.patchDebtFilterForm(filters.debtFilters);
    this.patchPaymentFilterForm(filters.paymentFilters);
  }

  private patchDebtFilterForm(filters: Omit<DebtFilters, 'page' | 'size'>): void {
    this.debtFilterForm.patchValue({
      state: filters.state,
      sourceType: filters.sourceType ?? '',
      from: filters.from ?? '',
      to: filters.to ?? ''
    });
  }

  private patchPaymentFilterForm(filters: Omit<PaymentFilters, 'page' | 'size'>): void {
    this.paymentFilterForm.patchValue({
      from: filters.from ?? '',
      to: filters.to ?? '',
      paymentType: filters.paymentType ?? '',
      status: filters.status
    });
  }

  private selectedParticipantId(value: string): number | null {
    const selectedParticipantId = value ? Number(value) : null;
    const currentParticipantId = this.authStore.user()?.participantId ?? null;

    if (!selectedParticipantId) {
      return currentParticipantId;
    }

    const canAssign = this.assignableParticipants().some((member) => member.participantId === selectedParticipantId);

    return canAssign ? selectedParticipantId : currentParticipantId;
  }
}

export function installmentPairValidator(control: AbstractControl): ValidationErrors | null {
  if (control.get('repaymentMode')?.value === 'INTEREST_ONLY') {
    return null;
  }

  const installmentCount = control.get('installmentCount')?.value;
  const installmentAmount = control.get('installmentAmount')?.value;
  const hasCount = installmentCount !== null && installmentCount !== undefined && installmentCount !== '';
  const hasAmount = installmentAmount !== null && installmentAmount !== undefined && installmentAmount !== '';

  return hasCount === hasAmount ? null : { installmentsPairRequired: true };
}

/** EF-05: reglas de la modalidad de interés periódico (la tasa se captura como porcentaje). */
export function interestOnlyValidator(control: AbstractControl): ValidationErrors | null {
  if (control.get('repaymentMode')?.value !== 'INTEREST_ONLY') {
    return null;
  }

  const rawRate = control.get('periodicInterestRatePercent')?.value;
  const errors: ValidationErrors = {};

  if (rawRate === null || rawRate === undefined || rawRate === '') {
    errors['interestRateRequired'] = true;
  } else {
    const fraction = percentToFraction(rawRate);

    if (!(fraction > 0 && fraction <= 1)) {
      errors['interestRateRange'] = true;
    }
  }

  if (control.get('initialPrincipalDatePrecision')?.value === 'EXACT' && !control.get('initialPrincipalDate')?.value) {
    errors['initialPrincipalDateRequired'] = true;
  }

  return Object.keys(errors).length ? errors : null;
}

export function budgetCategoryRequiredValidator(control: AbstractControl): ValidationErrors | null {
  return control.get('includeInBudget')?.value && !control.get('budgetCategoryId')?.value ? { budgetCategoryRequired: true } : null;
}

export function debtPaymentAmountValidator(control: AbstractControl): ValidationErrors | null {
  const paymentType = control.get('paymentType')?.value;
  const capitalAmount = Number(control.get('capitalAmount')?.value) || 0;
  const interestAmount = paymentType === 'CAPITAL_PAYMENT' ? 0 : Number(control.get('interestAmount')?.value) || 0;

  return capitalAmount + interestAmount > 0 ? null : { paymentAmountRequired: true };
}

export function reasonLengthValidator(control: AbstractControl): ValidationErrors | null {
  const length = typeof control.value === 'string' ? control.value.trim().length : 0;

  return length >= 5 && length <= 500 ? null : { reasonLength: true };
}

export function associatedExpenseValidator(control: AbstractControl): ValidationErrors | null {
  const createExpense = Boolean(control.get('createExpense')?.value);

  if (!createExpense) {
    return null;
  }

  const categoryId = Number(control.get('categoryId')?.value);
  const paymentMethodId = Number(control.get('paymentMethodId')?.value);
  const expenseDescription = control.get('expenseDescription')?.value;

  return categoryId > 0 && paymentMethodId > 0 && typeof expenseDescription === 'string' && expenseDescription.trim()
    ? null
    : { associatedExpenseRequired: true };
}

function today(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = (now.getMonth() + 1).toString().padStart(2, '0');
  const day = now.getDate().toString().padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function toCents(value: number): number {
  return Math.round(value * 100);
}
