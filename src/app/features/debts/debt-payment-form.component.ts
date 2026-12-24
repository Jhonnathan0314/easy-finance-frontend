import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { serverMessageOrGeneric } from '../../core/errors/error-text';
import { DebtsStore } from '../../core/debts/debts.store';
import { LiquidityStore } from '../../core/liquidity/liquidity.store';
import { AccountStore } from '../../core/state/account.store';
import { AccountMemberResponseDto, CategoryResponseDto, DebtPaymentType, DebtResponseDto, PaymentMethodResponseDto } from '../../shared/models';
import { DateEsPipe, MoneyPipe } from '../../shared/format/format.pipes';
import { enumLabel } from '../../shared/ui/enum-labels';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { DebtPaymentFormLogic, expectedInterestOf, paymentTypeLabelFor } from './debt-payment-form.logic';
import { GENERAL_DEBT_MESSAGES, GENERIC_ERROR_MESSAGE, interestOnlyMessage } from './interest-only/interest-only-errors';
import { isInterestOnly } from './interest-only/interest-only.utils';
import { ReconcileExpenseDialogComponent } from './reconciliation/reconcile-expense-dialog.component';
import { reconciliationMessage } from './reconciliation/reconciliation-messages';

/**
 * Formulario de REGISTRO de pago de deuda (modo registro de la pantalla Deudas) reutilizable en otras pantallas
 * (Acciones rápidas). Las reglas, validaciones, modos de gasto, conciliación, duplicados y la petición oficial viven
 * en `DebtPaymentFormLogic`; aquí solo hay presentación y carga de catálogos. La edición de pagos sigue en debts-page.
 */
@Component({
  selector: 'ef-debt-payment-form',
  standalone: true,
  imports: [DateEsPipe, MoneyPipe, ReactiveFormsModule, ScrollIntoViewDirective, ReconcileExpenseDialogComponent],
  styleUrl: './debt-payment-form.component.scss',
  template: `
    <form class="payment-form" data-testid="debt-payment-form" efScrollIntoView [formGroup]="paymentForm" aria-labelledby="dpf-title" [attr.aria-busy]="debtsStore.isSaving()" (ngSubmit)="save()" (keydown.escape)="cancel()">
      <h3 id="dpf-title">Registrar pago</h3>
      <label class="field">
        <span>Tipo</span>
        <select formControlName="paymentType">
          @for (type of paymentTypes; track type) {
            <option [value]="type">{{ paymentTypeLabel(type) }}</option>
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
      @if (interestOnly()) {
        <p class="hint wide">
          Sugerimos el interés mensual estimado ({{ expectedInterest() | money }}) como valor del interés; es solo una sugerencia
          y puedes cambiarlo por lo que realmente pagaste. Para un abono a capital elige «Abono a capital».
          El capital se valida contra el saldo pendiente; el interés no afecta el capital pendiente.
        </p>
      } @else {
        <p class="hint wide">
          El capital se valida contra el saldo pendiente y lo reduce al registrarse. El interes (solo para
          pagos de cuota) se guarda unicamente para consulta y no afecta el capital pendiente.
        </p>
      }
      <fieldset class="wide expense-mode" aria-label="Gasto asociado al pago">
        <legend>¿Cómo quieres tratar el gasto de este pago?</legend>
        <label class="mode-option" [class.selected]="expenseMode() === 'NONE'">
          <input type="radio" name="dpfExpenseMode" value="NONE" [checked]="expenseMode() === 'NONE'" (change)="logic.setExpenseMode('NONE')">
          <span><strong>Solo registrar el pago</strong><small>Sin gasto asociado.</small></span>
        </label>
        <label class="mode-option" [class.selected]="expenseMode() === 'CREATE'" [class.unavailable]="paymentForm.controls.alreadyWithheld.value">
          <input type="radio" name="dpfExpenseMode" value="CREATE" [checked]="expenseMode() === 'CREATE'" [disabled]="paymentForm.controls.alreadyWithheld.value" (change)="logic.setExpenseMode('CREATE')">
          <span>
            <strong>Registrar el pago y crear un gasto asociado</strong>
            <small>Se crea un gasto nuevo con el total pagado.</small>
            @if (paymentForm.controls.alreadyWithheld.value) { <small class="unavailable-reason">No disponible porque el pago ya fue descontado de tus ingresos.</small> }
          </span>
        </label>
        <label class="mode-option" [class.selected]="expenseMode() === 'LINK'" [class.unavailable]="paymentForm.controls.alreadyWithheld.value">
          <input type="radio" name="dpfExpenseMode" value="LINK" [checked]="expenseMode() === 'LINK'" [disabled]="paymentForm.controls.alreadyWithheld.value" (change)="logic.setExpenseMode('LINK')">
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
      } @else if (expenseMode() === 'NONE') {
        <label class="field wide" data-testid="payment-method-field">
          <span>Medio de pago de este pago (opcional)</span>
          <select formControlName="cashPaymentMethodId" data-testid="payment-method-select">
            <option [ngValue]="0">Sin medio de pago</option>
            @for (method of paymentMethods(); track method.id) {
              <option [ngValue]="method.id" [disabled]="isForeignMethod(method.id)">{{ method.name }}{{ isForeignMethod(method.id) ? ' (cuenta ajena: no disponible)' : '' }}</option>
            }
          </select>
          @if (hasForeignMethods()) {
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
            <span>Se vinculará el gasto existente #{{ selection.expenseId }} al guardar el pago (no se crea otro gasto). {{ logic.treatmentLabel2(selection) }}</span>
            <span class="inline-actions">
              <button class="button secondary" type="button" (click)="logic.startSelectExistingExpense()">Cambiar gasto</button>
              <button class="btn-danger" type="button" (click)="logic.clearSelectedReconciliation()">Quitar</button>
            </span>
          </div>
        } @else {
          <div class="hint wide selected-existing-expense">
            <span>Aún no elegiste el gasto. Completa capital y fecha del pago y busca el gasto que ya registraste.</span>
            <button class="button btn-info" type="button" (click)="logic.startSelectExistingExpense()">Elegir gasto existente</button>
          </div>
        }
      }
      @if (paymentForm.controls.createExpense.value) {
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
      @if (formError(); as message) {
        <p class="form-error" role="alert" data-testid="debt-payment-error">{{ message }}</p>
      }
      @if (storeErrorText(); as message) {
        <p class="form-error" role="alert" data-testid="debt-payment-store-error">{{ message }}</p>
      }
      <div class="form-actions">
        <button class="button btn-success" type="submit" data-testid="debt-payment-save" [disabled]="paymentForm.invalid || debtsStore.isSaving()" [attr.aria-busy]="debtsStore.isSaving() ? 'true' : null">
          {{ debtsStore.isSaving() ? 'Guardando…' : 'Guardar pago' }}
        </button>
        <button class="btn-danger" type="button" data-testid="debt-payment-cancel" [disabled]="debtsStore.isSaving()" (click)="cancel()">Cancelar</button>
      </div>
    </form>
    @if (selectingExistingExpense()) {
      <ef-reconcile-expense-dialog
        [accountId]="accountId()"
        [debt]="debt()"
        [proposedPayment]="proposedPayment()"
        [categoryNames]="categoryNames()"
        [paymentMethodNames]="paymentMethodNames()"
        [participantNames]="participantNames()"
        (closed)="selectingExistingExpense.set(false)"
        (selected)="logic.onExistingExpenseSelected($event)" />
    }
  `
})
export class DebtPaymentFormComponent implements OnInit {
  readonly debt = input.required<DebtResponseDto>();
  readonly saved = output<string>();
  readonly cancelled = output<void>();

  protected readonly debtsStore = inject(DebtsStore);
  private readonly accountStore = inject(AccountStore);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly catalogsApi = inject(CatalogsApiService);
  private readonly liquidityStore = inject(LiquidityStore);

  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  protected readonly logic = new DebtPaymentFormLogic({ debt: () => this.debt(), active: () => true, accountId: () => this.accountId() });
  protected readonly paymentForm = this.logic.paymentForm;
  protected readonly selectingExistingExpense = this.logic.selectingExistingExpense;
  protected readonly selectionInvalidated = this.logic.selectionInvalidated;
  protected readonly expenseMode = this.logic.expenseMode;
  protected readonly proposedPayment = this.logic.proposedPayment;
  protected readonly selectedReconciliation = this.logic.selectedReconciliation;
  protected readonly duplicateMatches = this.logic.duplicateMatches;

  protected readonly paymentTypes: DebtPaymentType[] = ['INSTALLMENT', 'CAPITAL_PAYMENT'];
  readonly formError = signal<string | null>(null);
  readonly expenseCategories = signal<CategoryResponseDto[]>([]);
  readonly paymentMethods = signal<PaymentMethodResponseDto[]>([]);
  readonly accountMembers = signal<AccountMemberResponseDto[]>([]);
  protected readonly interestOnly = computed(() => isInterestOnly(this.debt()));
  protected readonly categoryNames = computed(() => Object.fromEntries(this.expenseCategories().map((category) => [category.id, category.name])));
  protected readonly paymentMethodNames = computed(() => Object.fromEntries(this.paymentMethods().map((method) => [method.id, method.name])));
  protected readonly participantNames = computed(() =>
    Object.fromEntries(this.accountMembers().map((member) => [member.participantId, member.displayName ? `${member.displayName} (${member.email})` : member.email]))
  );
  protected readonly storeErrorText = computed(() => {
    const error = this.debtsStore.error();

    return error ? (reconciliationMessage(error.code) ?? interestOnlyMessage(error.code) ?? GENERAL_DEBT_MESSAGES[error.code] ?? serverMessageOrGeneric(error.code, GENERIC_ERROR_MESSAGE)) : null;
  });

  ngOnInit(): void {
    this.logic.init();
    this.logic.resetForNew(this.debt());
    this.debtsStore.clearError();
    const accountId = this.accountId();
    this.catalogsApi.listCategories(accountId, { type: 'EXPENSE', status: 'ACTIVE', size: 100, sort: 'name,asc' }).pipe(take(1)).subscribe({
      next: (page) => this.expenseCategories.set(page.content),
      error: () => this.expenseCategories.set([])
    });
    this.catalogsApi.listPaymentMethods(accountId, { status: 'ACTIVE', size: 100, sort: 'name,asc' }).pipe(take(1)).subscribe({
      next: (page) => {
        this.paymentMethods.set(page.content);
        this.liquidityStore.loadMethodAccess(accountId, page.content.map((method) => method.id));
      },
      error: () => this.paymentMethods.set([])
    });
    this.accountsApi.listMembers(accountId).pipe(take(1)).subscribe({
      next: (members) => this.accountMembers.set(members),
      error: () => this.accountMembers.set([])
    });
  }

  protected paymentTypeLabel(type: DebtPaymentType): string {
    return paymentTypeLabelFor(type, this.debt(), enumLabel);
  }

  protected expectedInterest(): number {
    return expectedInterestOf(this.debt());
  }

  protected isForeignMethod(methodId: number): boolean {
    return this.liquidityStore.isMethodForeign(methodId, this.paymentForm.controls.paymentDate.value);
  }

  protected hasForeignMethods(): boolean {
    return this.paymentMethods().some((method) => this.isForeignMethod(method.id));
  }

  save(): void {
    this.formError.set(null);
    this.logic.register(this.debt(), {
      onBlocked: (message) => this.formError.set(message),
      onSuccess: (message) => this.saved.emit(message),
      onError: (staleMessage) => this.formError.set(staleMessage)
    });
  }

  cancel(): void {
    if (this.debtsStore.isSaving()) {
      return;
    }
    this.logic.dismiss();
    this.cancelled.emit();
  }
}
