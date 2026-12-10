import { CurrencyPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { catchError, debounceTime, merge, of, switchMap, take } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { DebtFilters, DebtsPersistedFilters, DebtsStore, PaymentFilters } from '../../core/debts/debts.store';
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
  DebtPaymentReconciliation,
  DuplicatePaymentMatch,
  PaymentMethodResponseDto,
  ProposedPayment,
  ReconcileExpenseRequest,
  RegisterDebtPaymentRequest
} from '../../shared/models';
import { enumLabel } from '../../shared/ui/enum-labels';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { ReconcileExpenseDialogComponent } from './reconciliation/reconcile-expense-dialog.component';
import { ReconciliationDetailDialogComponent } from './reconciliation/reconciliation-detail-dialog.component';
import { reconciliationMessage, treatmentShortLabel } from './reconciliation/reconciliation-messages';

@Component({
  selector: 'ef-debts-page',
  standalone: true,
  imports: [ScrollIntoViewDirective, CurrencyPipe, ReactiveFormsModule, ReconcileExpenseDialogComponent, ReconciliationDetailDialogComponent],
  styleUrl: './debts-page.component.scss',
  template: `
    <section class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Deudas</h1>
          <p class="page-subtitle">Deudas manuales, derivadas y pagos de la cuenta {{ accountId() }}.</p>
        </div>
        @if (canCreateDebt()) {
          <button class="button btn-success" type="button" (click)="startCreateDebt()">Crear deuda manual</button>
        }
      </div>

      @if (accountStore.selectedAccountArchived()) {
        <div class="panel warning-panel">La cuenta esta archivada. Las acciones de escritura estan bloqueadas.</div>
      }

      @if (successMessage(); as message) {
        <div class="panel success-panel">{{ message }}</div>
      }

      @if (paymentFormError(); as message) {
        <div class="panel error-panel" role="alert">{{ message }}</div>
      }

      @if (debtsStore.error(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ friendlyError(error.code, error.message) }}</span>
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
        <form class="panel form-grid debt-form" efScrollIntoView [formGroup]="manualDebtForm" (ngSubmit)="saveManualDebt()">
          <h2>Crear deuda manual</h2>
          <label class="field">
            <span>Nombre</span>
            <input type="text" formControlName="name">
          </label>
          <label class="field">
            <span>Capital original</span>
            <input type="number" min="0.01" step="0.01" formControlName="totalAmount">
          </label>
          <label class="field">
            <span>Fecha inicio</span>
            <input type="date" formControlName="startDate">
          </label>
          <label class="field">
            <span>Fecha vencimiento</span>
            <input type="date" formControlName="dueDate">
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
          <label class="field">
            <span>Numero de cuotas</span>
            <input type="number" min="1" step="1" formControlName="installmentCount">
          </label>
          <label class="field">
            <span>Valor cuota</span>
            <input type="number" min="0.01" step="0.01" formControlName="installmentAmount">
          </label>
          <label class="field wide">
            <span>Descripcion</span>
            <textarea rows="3" formControlName="description"></textarea>
          </label>
          <label class="field wide">
            <span>Notas</span>
            <textarea rows="3" formControlName="notes"></textarea>
          </label>
          <p class="hint wide">Si registras numero de cuotas, tambien debes indicar valor de cuota. El total programado puede incluir intereses o costos.</p>
          @if (manualDebtForm.hasError('installmentsPairRequired')) {
            <p class="form-error">Numero de cuotas y valor cuota deben completarse juntos.</p>
          }
          <div class="form-actions">
            <button class="button btn-success" type="submit" [disabled]="manualDebtForm.invalid || debtsStore.isSaving()">Guardar</button>
            <button class="btn-danger" type="button" (click)="cancelDebtForm()">Cancelar</button>
          </div>
        </form>
      }

      <div class="content-grid" [class.has-detail]="!!selectedDebt()">
        <section>
          @if (debtsStore.isLoadingDebts()) {
            <div class="panel">Cargando deudas...</div>
          } @else if (!debtsStore.debts().length) {
            <div class="panel empty-state">
              <h2>Aun no tienes deudas</h2>
              <p>Tambien se crean deudas al registrar gastos en cuotas.</p>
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
                    <p>{{ debt.startDate }} @if (debt.endDate) { <span>hasta {{ debt.endDate }}</span> }</p>
                    <p>
                      {{ debt.sourceType === 'INSTALLMENT_EXPENSE' ? 'Participante heredado' : 'Participante' }}
                      {{ participantName(debt.participantId) }}
                    </p>
                  </div>
                  <div class="debt-card-amount">
                    <span>Capital pendiente</span>
                    <strong>{{ debt.remainingAmount | currency: 'COP':'symbol-narrow':'1.0-0' }}</strong>
                  </div>
                  <div class="progress">
                    <div class="progress-label">
                      <span>Capital pagado {{ paidPercent(debt) }}%</span>
                      <span>Capital original {{ debt.totalAmount | currency: 'COP':'symbol-narrow':'1.0-0' }}</span>
                    </div>
                    <div class="progress-label">
                      <span>Total programado {{ scheduledTotal(debt) | currency: 'COP':'symbol-narrow':'1.0-0' }}</span>
                      @if (financingCost(debt) > 0) {
                        <span>Intereses/costos estimados {{ financingCost(debt) | currency: 'COP':'symbol-narrow':'1.0-0' }}</span>
                      }
                    </div>
                    <div class="progress-track">
                      <span [style.width.%]="paidPercent(debt)"></span>
                    </div>
                  </div>
                  <div class="badges">
                    <span>{{ enumLabel(debt.state) }}</span>
                    <span>{{ enumLabel(debt.sourceType) }}</span>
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
                <p>{{ debt.description || 'Sin descripcion' }}</p>
              </div>
              <button type="button" (click)="closeDetail()">Cerrar</button>
            </div>

            @if (debt.sourceType === 'INSTALLMENT_EXPENSE') {
              <p class="hint">Creada desde gasto en cuotas. El participante se hereda del gasto origen y no se edita desde Deudas.</p>
            }

            <nav class="detail-tabs" role="tablist" aria-label="Secciones del detalle de deuda">
              <button type="button" role="tab" [class.active]="detailTab() === 'summary'" [attr.aria-selected]="detailTab() === 'summary'" (click)="detailTab.set('summary')">
                Resumen y pago
              </button>
              <button type="button" role="tab" [class.active]="detailTab() === 'history'" [attr.aria-selected]="detailTab() === 'history'" (click)="detailTab.set('history')">
                Historial de pagos@if (debtsStore.payments().length) { ({{ debtsStore.payments().length }}) }
              </button>
            </nav>

            @if (detailTab() === 'summary') {
            <dl class="summary-grid">
              <div>
                <dt>Capital original</dt>
                <dd>{{ debt.totalAmount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd>
              </div>
              <div>
                <dt>Capital pendiente</dt>
                <dd>{{ debt.remainingAmount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd>
              </div>
              <div>
                <dt>Total programado</dt>
                <dd>{{ scheduledTotal(debt) | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd>
              </div>
              @if (financingCost(debt) > 0) {
                <div>
                  <dt>Intereses/costos estimados</dt>
                  <dd>{{ financingCost(debt) | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd>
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

            @if (showPaymentForm()) {
              <form class="payment-form" [efScrollIntoView]="editingPayment()" [formGroup]="paymentForm" (ngSubmit)="savePayment()">
                <h3>{{ editingPayment() ? 'Editar pago' : 'Registrar pago' }}</h3>
                <label class="field">
                  <span>Tipo</span>
                  <select formControlName="paymentType">
                    @for (type of paymentTypes; track type) {
                      <option [value]="type">{{ enumLabel(type) }}</option>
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
                <label class="field wide">
                  <span>Notas</span>
                  <textarea rows="3" formControlName="notes"></textarea>
                </label>
                <p class="hint wide">
                  El capital se valida contra el saldo pendiente y lo reduce al registrarse. El interes (solo para
                  pagos de cuota) se guarda unicamente para consulta y no afecta el capital pendiente.
                </p>
                @if (editingPayment()?.reconciledExpenseId) {
                  <p class="hint wide">Este pago está conciliado con el gasto #{{ editingPayment()?.reconciledExpenseId }}: solo se pueden editar las notas. Para cambiar el tipo, el capital, el interés o la fecha, desvincule primero la conciliación.</p>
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
                  <p class="hint wide">El pago actualizará la deuda, pero no se contabilizará nuevamente como salida de caja. Por eso no se puede crear ni vincular un gasto.</p>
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
                        <li>#{{ match.expense.id }} · {{ match.expense.description }} · {{ match.expense.expenseDate }} · {{ match.expense.amount | currency: 'COP':'symbol-narrow':'1.0-0' }}</li>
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
                      <span>Categoria del gasto</span>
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
                      <span>Descripcion del gasto</span>
                      <input type="text" formControlName="expenseDescription">
                    </label>
                    @if (paymentForm.hasError('associatedExpenseRequired') && paymentForm.touched) {
                      <p class="form-error">Categoria, medio de pago y descripcion son requeridos para crear el gasto asociado.</p>
                    }
                    @if (!expenseCategories().length || !paymentMethods().length) {
                      <p class="form-error">Necesitas categorías de gasto activas y medios de pago activos para crear el gasto asociado.</p>
                    }
                  </div>
                }
                <div class="form-actions">
                  <button class="button btn-success" type="submit" [disabled]="paymentForm.invalid || debtsStore.isSaving()">
                    {{ editingPayment() ? 'Guardar cambios' : 'Guardar pago' }}
                  </button>
                  <button class="btn-danger" type="button" (click)="closePaymentForm()">Cancelar</button>
                </div>
              </form>
            } @else if (canRegisterPayment(debt)) {
              <button class="button btn-success" type="button" (click)="startPayment(debt)">Registrar pago</button>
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
                <span>Status</span>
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
                      <strong>{{ payment.paymentDate }}</strong>
                      <span>{{ enumLabel(payment.paymentType) }} - {{ enumLabel(payment.status) }}</span>
                      @if (payment.interestAmount > 0) {
                        <span class="payment-breakdown">
                          Capital: {{ payment.capitalAmount | currency: 'COP':'symbol-narrow':'1.0-0' }} ·
                          Interes: {{ payment.interestAmount | currency: 'COP':'symbol-narrow':'1.0-0' }}
                        </span>
                      }
                    </div>
                    <div class="payment-row-side">
                      <strong>{{ payment.amount | currency: 'COP':'symbol-narrow':'1.0-0' }}</strong>
                      @if (payment.cashflowTreatment === 'ALREADY_WITHHELD') {
                        <span class="payment-breakdown">Ya descontado de ingresos</span>
                      }
                      @if (payment.reconciledExpenseId) {
                        <span class="badge-reconciled">Conciliado con gasto #{{ payment.reconciledExpenseId }}</span>
                      }
                      @if (canAdjustPayment(debt, payment)) {
                        <div class="payment-row-actions">
                          @if (payment.reconciledExpenseId) {
                            <button class="button secondary btn-sm" type="button" (click)="viewReconciliation(payment)">Ver conciliación</button>
                          } @else if (canLinkPayment(debt, payment)) {
                            <button class="button secondary btn-sm" type="button" [disabled]="debtsStore.isSaving()" (click)="startLinkExpense(payment)">Vincular gasto existente</button>
                          } @else if (linkBlockedReason(debt, payment); as blocked) {
                            <button class="button secondary btn-sm" type="button" disabled [attr.title]="blocked">Vincular gasto existente</button>
                          }
                          <button class="button secondary btn-sm" type="button" [disabled]="debtsStore.isSaving() || !!payment.reconciledExpenseId" [attr.title]="payment.reconciledExpenseId ? 'Conciliado: desvincule primero' : null" (click)="startReclassify(payment)">Cambiar tratamiento de caja</button>
                          <button class="btn-info btn-sm" type="button" [disabled]="debtsStore.isSaving()" [attr.title]="payment.reconciledExpenseId ? 'Conciliado: solo se pueden editar las notas' : null" (click)="startEditPayment(payment)">{{ payment.reconciledExpenseId ? 'Editar notas' : 'Editar' }}</button>
                          <button type="button" class="btn-danger btn-sm" [disabled]="debtsStore.isSaving() || !!payment.reconciledExpenseId" [attr.title]="payment.reconciledExpenseId ? 'Conciliado: desvincule primero' : null" (click)="deletePayment(payment)">Eliminar</button>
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
        <div class="modal-backdrop" (click)="closeReclassify()">
          <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="reclassify-title" (click)="$event.stopPropagation()">
            <h2 id="reclassify-title">Cambiar tratamiento de caja</h2>
            <dl class="reclassify-summary">
              <div><dt>Fecha del pago</dt><dd>{{ payment.paymentDate }}</dd></div>
              <div><dt>Importe total</dt><dd>{{ payment.amount | currency: 'COP':'symbol-narrow':'1.0-0' }}</dd></div>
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
                <button class="button btn-success" type="submit" [disabled]="reclassifyForm.invalid || debtsStore.isSaving()">Confirmar cambio</button>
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
  protected readonly debtsStore = inject(DebtsStore);
  protected readonly accountStore = inject(AccountStore);
  protected readonly enumLabel = enumLabel;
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
      participantId: ['']
    },
    { validators: installmentPairValidator }
  );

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
      expenseDescription: ['', [Validators.maxLength(500)]]
    },
    { validators: [associatedExpenseValidator, debtPaymentAmountValidator] }
  );

  ngOnInit(): void {
    this.paymentForm.controls.alreadyWithheld.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((withheld) => {
      const createExpense = this.paymentForm.controls.createExpense;
      if (withheld) {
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

    if (!openDebtId) {
      return;
    }

    this.paymentFormError.set(null);
    this.showPaymentForm.set(false);
    this.detailTab.set('summary');
    this.debtsStore.getDebt(this.accountId(), openDebtId).pipe(take(1)).subscribe({ error: () => undefined });
    this.debtsStore.loadPayments(this.accountId(), openDebtId).pipe(take(1)).subscribe({ error: () => undefined });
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
      participantId: ''
    });
    this.showDebtForm.set(true);
  }

  saveManualDebt(): void {
    if (this.manualDebtForm.invalid || !this.canCreateDebt()) {
      this.manualDebtForm.markAllAsTouched();
      return;
    }

    const raw = this.manualDebtForm.getRawValue();
    const request: CreateManualDebtRequest = {
      name: raw.name,
      description: raw.description || null,
      totalAmount: raw.totalAmount,
      installmentCount: raw.installmentCount,
      installmentAmount: raw.installmentAmount,
      startDate: raw.startDate,
      dueDate: raw.dueDate || null,
      notes: raw.notes || null,
      participantId: this.selectedParticipantId(raw.participantId)
    };

    this.debtsStore
      .createManualDebt(this.accountId(), request)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.successMessage.set('Deuda manual creada.');
          this.showDebtForm.set(false);
        },
        error: () => undefined
      });
  }

  cancelDebtForm(): void {
    this.showDebtForm.set(false);
  }

  selectDebt(debt: DebtResponseDto): void {
    this.paymentFormError.set(null);
    this.showPaymentForm.set(false);
    this.debtsStore.getDebt(this.accountId(), debt.id).pipe(take(1)).subscribe({ error: () => undefined });
    this.debtsStore.loadPayments(this.accountId(), debt.id).pipe(take(1)).subscribe({ error: () => undefined });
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
      interestAmount: 0,
      paymentDate: today(),
      notes: '',
      createExpense: false,
      alreadyWithheld: false,
      categoryId: 0,
      paymentMethodId: 0,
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
    this.reclassifyError.set(null);
    this.reclassifyForm.reset({
      cashflowTreatment: current === 'ALREADY_WITHHELD' ? 'CASH_OUTFLOW' : payment.hasAssociatedExpense ? 'CASH_OUTFLOW' : 'ALREADY_WITHHELD',
      reason: ''
    });
    this.reclassifyingPayment.set(payment);
  }

  closeReclassify(): void {
    if (this.debtsStore.isSaving()) {
      return;
    }

    this.reclassifyingPayment.set(null);
    this.reclassifyError.set(null);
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
          this.reclassifyError.set(null);
        },
        error: () => this.reclassifyError.set(this.debtsStore.error()?.message ?? 'No se pudo cambiar el tratamiento de caja.')
      });
  }

  startEditPayment(payment: DebtPaymentResponseDto): void {
    const debt = this.selectedDebt();

    if (!debt || !this.canAdjustPayment(debt, payment)) {
      return;
    }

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
      expenseDescription: ''
    });
    for (const control of [this.paymentForm.controls.paymentType, this.paymentForm.controls.capitalAmount, this.paymentForm.controls.interestAmount, this.paymentForm.controls.paymentDate]) {
      if (payment.reconciledExpenseId) {
        control.disable();
      } else {
        control.enable();
      }
    }
    this.showPaymentForm.set(true);
  }

  closePaymentForm(): void {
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

    if (!debt || !this.canAdjustPayment(debt, payment) || !globalThis.confirm((payment.hasAssociatedExpense ? '¿Eliminar este pago? El saldo de la deuda se restaurará y su gasto asociado se cancelará.' : '¿Eliminar este pago? El saldo de la deuda se restaurará.'))) {
      return;
    }

    this.debtsStore
      .cancelPayment(this.accountId(), debt.id, payment.id)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.successMessage.set('Pago eliminado.');
          this.closePaymentForm();
        },
        error: () => undefined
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
        },
        error: () => {
          if (this.debtsStore.error()?.code === 'RECONCILIATION_PREVIEW_STALE') {
            this.selectedReconciliation.set(null);
            this.paymentFormError.set('Los datos cambiaron, revise nuevamente el gasto seleccionado antes de registrar el pago.');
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
        notes: raw.notes || null
      })
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.successMessage.set('Pago actualizado.');
          this.closePaymentForm();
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
    if (!this.canCancelDebt(debt) || !globalThis.confirm(this.cancelDebtConfirmationMessage(debt))) {
      return;
    }

    const shouldRefreshSelectedDebt = this.selectedDebt()?.id === debt.id;

    this.debtsStore
      .cancelDebt(this.accountId(), debt.id)
      .pipe(take(1))
      .subscribe({
        next: () => {
          if (shouldRefreshSelectedDebt) {
            this.debtsStore.getDebt(this.accountId(), debt.id).pipe(take(1)).subscribe({ error: () => undefined });
          }

          this.successMessage.set('Deuda cancelada.');
        },
        error: () => undefined
      });
  }

  canRegisterPayment(debt: DebtResponseDto): boolean {
    return this.accountStore.selectedAccount()?.status === 'ACTIVE' && debt.state === 'ACTIVE';
  }

  canCancelDebt(debt: DebtResponseDto): boolean {
    if (this.accountStore.selectedAccountArchived() || debt.state !== 'ACTIVE') {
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

  friendlyError(code: string, fallback: string): string {
    const reconciliation = reconciliationMessage(code);

    if (reconciliation) {
      return reconciliation;
    }

    const messages: Record<string, string> = {
      DEBT_PAYMENT_EXCEEDS_REMAINING_BALANCE: 'El pago supera el saldo pendiente.',
      DEBT_ALREADY_PAID: 'La deuda ya esta pagada.',
      DEBT_CANCELLED: 'La deuda esta cancelada.',
      DEBT_NOT_FOUND: 'La deuda no existe o no pertenece a esta cuenta.',
      DERIVED_DEBT_HAS_PAYMENTS: 'No se puede cancelar esta deuda porque ya tiene pagos registrados.',
      DEBT_PAYMENT_AMOUNT_INVALID: 'El monto del pago debe ser mayor que cero.',
      EXPENSE_CATEGORY_NOT_FOUND: 'La categoria del gasto no existe.',
      EXPENSE_CATEGORY_INACTIVE: 'La categoria del gasto esta inactiva.',
      EXPENSE_CATEGORY_INVALID_TYPE: 'La categoria del gasto debe ser de tipo EXPENSE.',
      EXPENSE_PAYMENT_METHOD_NOT_FOUND: 'El medio de pago no existe.',
      EXPENSE_PAYMENT_METHOD_INACTIVE: 'El medio de pago esta inactivo.',
      VALIDATION_ERROR: 'Revisa los datos del formulario.'
    };

    return messages[code] ?? fallback;
  }

  private cancelDebtConfirmationMessage(debt: DebtResponseDto): string {
    if (debt.sourceType === 'INSTALLMENT_EXPENSE') {
      return 'Esta deuda viene de un gasto en cuotas. Al cancelarla tambien se cancelara el gasto origen y sus impactos de presupuesto. Deseas continuar?';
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
        next: (page) => this.paymentMethods.set(page.content),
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
  const installmentCount = control.get('installmentCount')?.value;
  const installmentAmount = control.get('installmentAmount')?.value;
  const hasCount = installmentCount !== null && installmentCount !== undefined && installmentCount !== '';
  const hasAmount = installmentAmount !== null && installmentAmount !== undefined && installmentAmount !== '';

  return hasCount === hasAmount ? null : { installmentsPairRequired: true };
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
