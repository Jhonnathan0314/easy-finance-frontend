import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { AccountsApiService } from '../../core/accounts/accounts-api.service';
import { AutomationApiService } from '../../core/automation/automation-api.service';
import { AuthStore } from '../../core/auth/auth.store';
import { CatalogsApiService } from '../../core/catalogs/catalogs-api.service';
import { ExpensesStore } from '../../core/expenses/expenses.store';
import { IncomeStore } from '../../core/income/income.store';
import { localIsoDate } from '../../core/periods/period-dates';
import { PeriodStore } from '../../core/periods/period.store';
import { AccountStore } from '../../core/state/account.store';
import {
  AccountMemberResponseDto,
  CategoryResponseDto,
  CreateInstallmentExpenseRequest,
  ExpensePaymentState,
  PaymentMethodResponseDto
} from '../../shared/models';
import { IconComponent } from '../../shared/ui/icon.component';
import { enumLabel } from '../../shared/ui/enum-labels';
import { MonthlyBudgetConsolidatedComponent } from '../budgets/monthly-budget-consolidated.component';
import { PersonalNoteComponent } from './personal-note.component';
import { QaCollectionComponent } from './qa-collection.component';
import { QaDebtPaymentComponent } from './qa-debt-payment.component';
import { QaFundMovementComponent } from './qa-fund-movement.component';
import { QaPendingMovementsComponent } from './qa-pending-movements.component';
import { installmentTotalValidator } from '../expenses/expenses-page.component';

type QuickAction = 'none' | 'simple-expense' | 'installment-expense' | 'income' | 'debt-payment' | 'fund-movement' | 'collection';
import { ScrollIntoViewDirective } from '../../shared/ui/scroll-into-view.directive';
import { MoneyPipe } from '../../shared/format/format.pipes';
import { serverMessageOrGeneric } from '../../core/errors/error-text';
import { COMMON_ERROR_TEXT } from '../../core/errors/common-messages';

@Component({
  selector: 'ef-quick-actions-page',
  standalone: true,
  imports: [IconComponent, PersonalNoteComponent, ScrollIntoViewDirective, MoneyPipe, ReactiveFormsModule, RouterLink, MonthlyBudgetConsolidatedComponent, QaDebtPaymentComponent, QaFundMovementComponent, QaCollectionComponent, QaPendingMovementsComponent],
  styleUrl: './quick-actions-page.component.scss',
  template: `
    <section class="page-shell">
      <div class="page-header">
        <div>
          <h1 class="page-title">Acciones rápidas</h1>
          <p class="page-subtitle">Registra gastos e ingresos sin salir de esta pantalla.</p>
        </div>
      </div>

      @if (accountStore.selectedAccountArchived()) {
        <div class="panel warning-panel">La cuenta está archivada. Las acciones de escritura están bloqueadas.</div>
      }

      @if (!hasExpenseCatalogs()) {
        <div class="panel warning-panel">
          Necesitas al menos una categoría de gasto activa y un medio de pago activo para registrar gastos.
          <a [routerLink]="['/app/accounts', accountId(), 'catalogs']">Ir a catálogos</a>
        </div>
      }

      @if (!hasIncomeCatalogs()) {
        <div class="panel warning-panel">
          Necesitas al menos una categoría de ingreso activa para registrar ingresos.
          <a [routerLink]="['/app/accounts', accountId(), 'catalogs']">Ir a catálogos</a>
        </div>
      }

      @if (successMessage(); as message) {
        <div class="panel success-panel">{{ message }}</div>
      }

      @if (expensesStore.error(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ expenseFriendlyError(error.code, error.message) }}</span>
        </div>
      }

      @if (incomeStore.error(); as error) {
        <div class="panel error-panel" role="alert">
          <strong>{{ error.code }}</strong>
          <span>{{ incomeFriendlyError(error.code, error.message) }}</span>
        </div>
      }

      <section class="qa-section" aria-labelledby="qa-register-title">
        <h2 id="qa-register-title" class="qa-section-title">Registrar movimiento</h2>
        <div class="qa-grid qa-grid-register">
          <button class="qa-card qa-expense" type="button" [class.qa-active]="activeAction() === 'simple-expense'" [attr.aria-pressed]="activeAction() === 'simple-expense'" [disabled]="!canCreateExpense()" (click)="startCreateSimpleExpense()">
            <span class="qa-icon"><ef-icon name="expense" /></span>
            <span class="qa-title">Gasto simple</span>
            <span class="qa-desc">Registra una compra o un pago inmediato.</span>
            <span class="qa-cta">Registrar gasto <ef-icon name="arrowRight" /></span>
          </button>
          <button class="qa-card qa-expense" type="button" [class.qa-active]="activeAction() === 'installment-expense'" [attr.aria-pressed]="activeAction() === 'installment-expense'" [disabled]="!canCreateExpense()" (click)="startCreateInstallmentExpense()">
            <span class="qa-icon"><ef-icon name="installments" /></span>
            <span class="qa-title">Gasto en cuotas</span>
            <span class="qa-desc">Distribuye una compra en varios pagos.</span>
            <span class="qa-cta">Registrar cuotas <ef-icon name="arrowRight" /></span>
          </button>
          <button class="qa-card qa-income" type="button" [class.qa-active]="activeAction() === 'income'" [attr.aria-pressed]="activeAction() === 'income'" [disabled]="!canCreateIncome()" (click)="startCreateIncome()">
            <span class="qa-icon"><ef-icon name="income" /></span>
            <span class="qa-title">Crear ingreso</span>
            <span class="qa-desc">Añade el dinero que recibes a tu cuenta.</span>
            <span class="qa-cta">Registrar ingreso <ef-icon name="arrowRight" /></span>
          </button>
          <button class="qa-card qa-expense" type="button" data-testid="qa-card-debt-payment" [class.qa-active]="activeAction() === 'debt-payment'" [attr.aria-pressed]="activeAction() === 'debt-payment'" [disabled]="!canCreateAccount()" (click)="startFlow('debt-payment')">
            <span class="qa-icon"><ef-icon name="debt" /></span>
            <span class="qa-title">Pago de deuda</span>
            <span class="qa-desc">Abona a una deuda activa de tu cuenta.</span>
            <span class="qa-cta">Registrar pago <ef-icon name="arrowRight" /></span>
          </button>
          <button class="qa-card qa-fund" type="button" data-testid="qa-card-fund-movement" [class.qa-active]="activeAction() === 'fund-movement'" [attr.aria-pressed]="activeAction() === 'fund-movement'" [disabled]="!canCreateAccount()" (click)="startFlow('fund-movement')">
            <span class="qa-icon"><ef-icon name="funds" /></span>
            <span class="qa-title">Movimiento de fondo</span>
            <span class="qa-desc">Aporta, retira o utiliza dinero de un fondo.</span>
            <span class="qa-cta">Registrar movimiento <ef-icon name="arrowRight" /></span>
          </button>
          <button class="qa-card qa-income" type="button" data-testid="qa-card-collection" [class.qa-active]="activeAction() === 'collection'" [attr.aria-pressed]="activeAction() === 'collection'" [disabled]="!canCreateAccount()" (click)="startFlow('collection')">
            <span class="qa-icon"><ef-icon name="receivable" /></span>
            <span class="qa-title">Registrar cobro</span>
            <span class="qa-desc">Anota un cobro de una cuenta por cobrar.</span>
            <span class="qa-cta">Registrar cobro <ef-icon name="arrowRight" /></span>
          </button>
        </div>
      </section>

      <section class="qa-section" aria-labelledby="qa-tools-title">
        <h2 id="qa-tools-title" class="qa-section-title">Consultas y herramientas</h2>
        <div class="qa-grid qa-grid-tools">
          <button class="qa-card qa-tool" type="button" [class.qa-active]="showCurrentMonthBudget()" [attr.aria-expanded]="showCurrentMonthBudget()" (click)="toggleCurrentMonthBudget()">
            <span class="qa-icon"><ef-icon name="budget" /></span>
            <span class="qa-text">
              <span class="qa-title">{{ currentBudgetTitle }}</span>
              <span class="qa-desc">Consulta el estado de tu presupuesto.</span>
            </span>
            <ef-icon class="qa-chevron" name="chevronRight" />
          </button>
          <button class="qa-card qa-tool" type="button" [class.qa-active]="showPersonalNote()" [attr.aria-expanded]="showPersonalNote()" (click)="togglePersonalNote()">
            <span class="qa-icon"><ef-icon name="notes" /></span>
            <span class="qa-text">
              <span class="qa-title">Notas personales</span>
              <span class="qa-desc">Organiza tus apuntes y recordatorios.</span>
            </span>
            <ef-icon class="qa-chevron" name="chevronRight" />
          </button>
          @if (isAdmin()) {
            <button class="qa-card qa-tool" type="button" data-testid="qa-card-pending" [class.qa-active]="showPending()" [attr.aria-expanded]="showPending()" (click)="togglePending()">
              <span class="qa-icon"><ef-icon name="bell" /></span>
              <span class="qa-text">
                <span class="qa-title">
                  Gastos e ingresos por confirmar
                  @if (pendingCount(); as count) {
                    <span class="qa-badge" data-testid="qa-pending-badge" [attr.aria-label]="count + ' por confirmar'">{{ count }}</span>
                  }
                </span>
                <span class="qa-desc">Aclara los movimientos que la automatización no pudo registrar.</span>
              </span>
              <ef-icon class="qa-chevron" name="chevronRight" />
            </button>
          }
        </div>
      </section>

      @if (showPending() && isAdmin()) {
        <ef-qa-pending-movements [participants]="pendingParticipants()" [paymentMethods]="pendingPaymentMethods()" (countChange)="pendingCount.set($event)" (close)="showPending.set(false)" />
      }

      @if (showPersonalNote()) {
        <ef-personal-note (close)="showPersonalNote.set(false)" />
      }

      @if (showCurrentMonthBudget()) {
        <ef-monthly-budget-consolidated
          [year]="currentYear"
          [month]="currentMonthNumber"
          (close)="showCurrentMonthBudget.set(false)"
        />
      }

      @if (activeAction() === 'debt-payment') {
        <ef-qa-debt-payment (done)="onFlowDone($event)" (closed)="closeActiveForm()" />
      }

      @if (activeAction() === 'fund-movement') {
        <ef-qa-fund-movement (done)="onFlowDone($event)" (closed)="closeActiveForm()" />
      }

      @if (activeAction() === 'collection') {
        <ef-qa-collection (done)="onFlowDone($event)" (closed)="closeActiveForm()" />
      }

      @if (activeAction() === 'simple-expense') {
        <form class="panel form-grid quick-action-form" efScrollIntoView [formGroup]="simpleExpenseForm" (ngSubmit)="saveSimpleExpense()">
          <h2>Gasto simple</h2>
          <label class="field">
            <span>Categoría</span>
            <select formControlName="categoryId">
              <option [ngValue]="0">Selecciona</option>
              @for (category of expenseCategories(); track category.id) {
                <option [ngValue]="category.id">{{ category.name }}</option>
              }
            </select>
          </label>
          <label class="field">
            <span>Medio de pago</span>
            <select formControlName="paymentMethodId">
              <option [ngValue]="0">Selecciona</option>
              @for (method of paymentMethods(); track method.id) {
                <option [ngValue]="method.id">{{ method.name }}</option>
              }
            </select>
          </label>
          <label class="field wide">
            <span>Descripción</span>
            <input type="text" formControlName="description">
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
            <span>Monto</span>
            <input type="number" min="0.01" step="0.01" formControlName="amount">
          </label>
          <label class="field">
            <span>Fecha</span>
            <input type="date" formControlName="expenseDate">
          </label>
          <label class="field">
            <span>Estado de pago</span>
            <select formControlName="paymentState">
              @for (state of paymentStates; track state) {
                <option [value]="state">{{ enumLabel(state) }}</option>
              }
            </select>
          </label>
          <div class="form-actions">
            <button class="button btn-success" type="submit" [disabled]="simpleExpenseForm.invalid || expensesStore.isSaving()">
              Guardar
            </button>
            <button class="btn-danger" type="button" (click)="closeActiveForm()">Cancelar</button>
          </div>
        </form>
      }

      @if (activeAction() === 'installment-expense') {
        <form class="panel form-grid quick-action-form" efScrollIntoView [formGroup]="installmentExpenseForm" (ngSubmit)="saveInstallmentExpense()">
          <h2>Gasto en cuotas</h2>
          <label class="field">
            <span>Categoría</span>
            <select formControlName="categoryId">
              <option [ngValue]="0">Selecciona</option>
              @for (category of expenseCategories(); track category.id) {
                <option [ngValue]="category.id">{{ category.name }}</option>
              }
            </select>
          </label>
          <label class="field">
            <span>Medio de pago</span>
            <select formControlName="paymentMethodId">
              <option [ngValue]="0">Selecciona</option>
              @for (method of paymentMethods(); track method.id) {
                <option [ngValue]="method.id">{{ method.name }}</option>
              }
            </select>
          </label>
          <label class="field wide">
            <span>Descripción</span>
            <input type="text" formControlName="description">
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
            <span>Valor original / capital</span>
            <input type="number" min="0.01" step="0.01" formControlName="totalAmount">
          </label>
          <label class="field">
            <span>Fecha gasto</span>
            <input type="date" formControlName="expenseDate">
          </label>
          <label class="field">
            <span>Número de cuotas</span>
            <input type="number" min="1" step="1" formControlName="installmentCount">
          </label>
          <label class="field">
            <span>Valor cuota</span>
            <input type="number" min="0.01" step="0.01" formControlName="installmentAmount">
          </label>
          <label class="field">
            <span>Primera cuota</span>
            <input type="date" formControlName="firstInstallmentDate">
          </label>
          <label class="field">
            <span>Nombre deuda</span>
            <input type="text" formControlName="debtName">
          </label>
          <label class="field wide">
            <span>Notas</span>
            <textarea rows="3" formControlName="notes"></textarea>
          </label>
          <div class="installment-summary wide">
            <span>Total financiado/programado</span>
            <strong>{{ installmentFinancedTotal() | money }}</strong>
            <p class="hint">El valor original queda en el gasto; el total financiado/programado queda en la deuda.</p>
            <p class="hint">La deuda asociada quedará asignada a {{ selectedInstallmentParticipantLabel() }}.</p>
            @if (installmentFinancingDifference() > 0) {
              <p class="hint">
                La diferencia corresponde a intereses o costos financieros:
                {{ installmentFinancingDifference() | money }}.
              </p>
            }
          </div>
          @if (installmentExpenseForm.hasError('installmentFinancedTotalTooLow')) {
            <p class="form-error">El total financiado no puede ser menor al valor original del gasto.</p>
          }
          <div class="form-actions">
            <button class="button btn-success" type="submit" [disabled]="installmentExpenseForm.invalid || expensesStore.isSaving()">
              Guardar
            </button>
            <button class="btn-danger" type="button" (click)="closeActiveForm()">Cancelar</button>
          </div>
        </form>
      }

      @if (activeAction() === 'income') {
        <form class="panel form-grid quick-action-form" efScrollIntoView [formGroup]="incomeForm" (ngSubmit)="saveIncome()">
          <h2>Crear ingreso</h2>
          <label class="field">
            <span>Categoría</span>
            <select formControlName="categoryId">
              <option [ngValue]="0">Selecciona</option>
              @for (category of incomeCategories(); track category.id) {
                <option [ngValue]="category.id">{{ category.name }}</option>
              }
            </select>
          </label>
          <label class="field">
            <span>Monto</span>
            <input type="number" min="0.01" step="0.01" formControlName="amount">
          </label>
          <label class="field">
            <span>Fecha</span>
            <input type="date" formControlName="incomeDate">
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
          <label class="field wide">
            <span>Descripción</span>
            <input type="text" formControlName="description">
          </label>
          <div class="form-actions">
            <button class="button btn-success" type="submit" [disabled]="incomeForm.invalid || incomeStore.isSaving()">Guardar</button>
            <button class="btn-danger" type="button" (click)="closeActiveForm()">Cancelar</button>
          </div>
        </form>
      }
    </section>
  `
})
export class QuickActionsPageComponent implements OnInit {
  protected readonly expensesStore = inject(ExpensesStore);
  protected readonly incomeStore = inject(IncomeStore);
  protected readonly accountStore = inject(AccountStore);
  protected readonly enumLabel = enumLabel;
  private readonly authStore = inject(AuthStore);
  private readonly accountsApi = inject(AccountsApiService);
  private readonly catalogsApi = inject(CatalogsApiService);
  private readonly automationApi = inject(AutomationApiService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly expenseCategories = signal<CategoryResponseDto[]>([]);
  readonly paymentMethods = signal<PaymentMethodResponseDto[]>([]);
  readonly incomeCategories = signal<CategoryResponseDto[]>([]);
  readonly accountMembers = signal<AccountMemberResponseDto[]>([]);
  readonly activeAction = signal<QuickAction>('none');
  readonly successMessage = signal<string | null>(null);
  readonly showCurrentMonthBudget = signal(false);
  readonly showPersonalNote = signal(false);
  readonly showPending = signal(false);
  readonly pendingCount = signal(0);

  // EF-07: etiqueta del período actual (mes de cierre del ciclo vigente o mes calendario).
  private readonly periodStore = inject(PeriodStore);
  private readonly currentLabel = this.periodStore.labelForToday();
  readonly currentYear = this.currentLabel.year;
  readonly currentMonthNumber = this.currentLabel.month;
  readonly currentBudgetTitle = this.periodStore.usesCycles() ? 'Presupuesto del ciclo actual' : 'Presupuesto del mes actual';

  readonly accountId = computed(() => this.accountStore.selectedAccountId() ?? 0);
  readonly isAdmin = computed(() => this.accountStore.selectedAccount()?.currentUserRole === 'ACCOUNT_ADMIN');
  readonly pendingParticipants = computed(() => this.accountMembers().map((member) => ({ id: member.participantId, name: member.displayName })));
  readonly pendingPaymentMethods = computed(() => this.paymentMethods().map((method) => ({ id: method.id, name: method.name })));
  readonly canCreateAccount = computed(() => this.accountStore.selectedAccount()?.status === 'ACTIVE');
  readonly hasExpenseCatalogs = computed(() => this.expenseCategories().length > 0 && this.paymentMethods().length > 0);
  readonly hasIncomeCatalogs = computed(() => this.incomeCategories().length > 0);
  readonly canCreateExpense = computed(() => this.canCreateAccount() && this.hasExpenseCatalogs());
  readonly canCreateIncome = computed(() => this.canCreateAccount() && this.hasIncomeCatalogs());
  readonly assignableParticipants = computed(() => {
    const activeMembers = this.accountMembers().filter((member) => member.status === 'ACTIVE');
    const account = this.accountStore.selectedAccount();
    const currentParticipantId = this.authStore.user()?.participantId;

    if (account?.currentUserRole === 'ACCOUNT_ADMIN') {
      return activeMembers;
    }

    return activeMembers.filter((member) => member.participantId === currentParticipantId);
  });

  readonly paymentStates: ExpensePaymentState[] = ['PENDING', 'PARTIAL', 'IN_POCKET', 'PAID'];

  readonly simpleExpenseForm = this.fb.group({
    categoryId: [0, [Validators.required, Validators.min(1)]],
    paymentMethodId: [0, [Validators.required, Validators.min(1)]],
    description: ['', [Validators.required, Validators.maxLength(500)]],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    expenseDate: [today(), [Validators.required]],
    paymentState: ['PAID' as ExpensePaymentState, [Validators.required]],
    participantId: ['']
  });

  readonly installmentExpenseForm = this.fb.group(
    {
      categoryId: [0, [Validators.required, Validators.min(1)]],
      paymentMethodId: [0, [Validators.required, Validators.min(1)]],
      description: ['', [Validators.required, Validators.maxLength(500)]],
      totalAmount: [0, [Validators.required, Validators.min(0.01)]],
      expenseDate: [today(), [Validators.required]],
      installmentCount: [1, [Validators.required, Validators.min(1)]],
      installmentAmount: [0, [Validators.required, Validators.min(0.01)]],
      firstInstallmentDate: [today(), [Validators.required]],
      debtName: [''],
      notes: [''],
      participantId: ['']
    },
    { validators: installmentTotalValidator }
  );

  readonly incomeForm = this.fb.group({
    categoryId: [0, [Validators.required, Validators.min(1)]],
    description: ['', [Validators.required, Validators.maxLength(500)]],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    incomeDate: [today(), [Validators.required]],
    participantId: ['']
  });

  ngOnInit(): void {
    this.loadExpenseCatalogs();
    this.loadIncomeCategories();
    this.loadMembers();
    this.loadPendingCount();
  }

  startCreateSimpleExpense(): void {
    if (!this.canCreateExpense()) {
      return;
    }

    this.successMessage.set(null);
    this.simpleExpenseForm.reset({
      categoryId: this.expenseCategories()[0]?.id ?? 0,
      paymentMethodId: this.paymentMethods()[0]?.id ?? 0,
      description: '',
      amount: 0,
      expenseDate: today(),
      paymentState: 'PAID',
      participantId: ''
    });
    this.showCurrentMonthBudget.set(false);
    this.showPersonalNote.set(false);
    this.showPending.set(false);
    this.activeAction.set('simple-expense');
  }

  startCreateInstallmentExpense(): void {
    if (!this.canCreateExpense()) {
      return;
    }

    this.successMessage.set(null);
    this.installmentExpenseForm.reset({
      categoryId: this.expenseCategories()[0]?.id ?? 0,
      paymentMethodId: this.paymentMethods()[0]?.id ?? 0,
      description: '',
      totalAmount: 0,
      expenseDate: today(),
      installmentCount: 1,
      installmentAmount: 0,
      firstInstallmentDate: today(),
      debtName: '',
      notes: '',
      participantId: ''
    });
    this.showCurrentMonthBudget.set(false);
    this.showPersonalNote.set(false);
    this.showPending.set(false);
    this.activeAction.set('installment-expense');
  }

  startCreateIncome(): void {
    if (!this.canCreateIncome()) {
      return;
    }

    this.successMessage.set(null);
    this.incomeForm.reset({
      categoryId: this.incomeCategories()[0]?.id ?? 0,
      description: '',
      amount: 0,
      incomeDate: today(),
      participantId: ''
    });
    this.showCurrentMonthBudget.set(false);
    this.showPersonalNote.set(false);
    this.showPending.set(false);
    this.activeAction.set('income');
  }

  /** Pago de deuda / movimiento de fondo / cobro: el formulario oficial de cada módulo se monta solo con su tarjeta activa. */
  startFlow(action: 'debt-payment' | 'fund-movement' | 'collection'): void {
    if (!this.canCreateAccount()) {
      return;
    }

    this.successMessage.set(null);
    this.showCurrentMonthBudget.set(false);
    this.showPersonalNote.set(false);
    this.showPending.set(false);
    this.activeAction.set(action);
  }

  onFlowDone(message: string): void {
    this.successMessage.set(message);
    this.closeActiveForm();
  }

  closeActiveForm(): void {
    this.activeAction.set('none');
  }

  toggleCurrentMonthBudget(): void {
    const show = !this.showCurrentMonthBudget();
    this.showCurrentMonthBudget.set(show);
    if (show) {
      this.activeAction.set('none');
      this.showPersonalNote.set(false);
      this.showPending.set(false);
    }
  }

  togglePending(): void {
    const show = !this.showPending();
    this.showPending.set(show);
    if (show) {
      this.activeAction.set('none');
      this.showCurrentMonthBudget.set(false);
      this.showPersonalNote.set(false);
    }
  }

  togglePersonalNote(): void {
    const show = !this.showPersonalNote();
    this.showPersonalNote.set(show);
    if (show) {
      this.activeAction.set('none');
      this.showCurrentMonthBudget.set(false);
      this.showPending.set(false);
    }
  }

  saveSimpleExpense(): void {
    if (this.simpleExpenseForm.invalid || !this.canCreateExpense()) {
      this.simpleExpenseForm.markAllAsTouched();
      return;
    }

    const raw = this.simpleExpenseForm.getRawValue();
    this.successMessage.set(null);
    this.expensesStore
      .createSimpleExpense(this.accountId(), {
        categoryId: raw.categoryId,
        paymentMethodId: raw.paymentMethodId,
        description: raw.description,
        amount: raw.amount,
        expenseDate: raw.expenseDate,
        paymentState: raw.paymentState,
        participantId: this.selectedParticipantId(raw.participantId)
      })
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.successMessage.set('Gasto creado.');
          this.closeActiveForm();
        },
        error: () => undefined
      });
  }

  saveInstallmentExpense(): void {
    if (this.installmentExpenseForm.invalid || !this.canCreateExpense()) {
      this.installmentExpenseForm.markAllAsTouched();
      return;
    }

    const raw = this.installmentExpenseForm.getRawValue();
    const request: CreateInstallmentExpenseRequest = {
      categoryId: raw.categoryId,
      paymentMethodId: raw.paymentMethodId,
      description: raw.description,
      totalAmount: raw.totalAmount,
      expenseDate: raw.expenseDate,
      installmentCount: raw.installmentCount,
      installmentAmount: raw.installmentAmount,
      firstInstallmentDate: raw.firstInstallmentDate,
      debtName: raw.debtName || null,
      notes: raw.notes || null,
      participantId: this.selectedParticipantId(raw.participantId)
    };

    this.successMessage.set(null);
    this.expensesStore
      .createInstallmentExpense(this.accountId(), request)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.successMessage.set('Gasto en cuotas creado con deuda asociada.');
          this.closeActiveForm();
        },
        error: () => undefined
      });
  }

  saveIncome(): void {
    if (this.incomeForm.invalid || !this.canCreateIncome()) {
      this.incomeForm.markAllAsTouched();
      return;
    }

    const raw = this.incomeForm.getRawValue();
    this.successMessage.set(null);
    this.incomeStore
      .createIncome(this.accountId(), {
        categoryId: raw.categoryId,
        description: raw.description,
        amount: raw.amount,
        incomeDate: raw.incomeDate,
        participantId: this.selectedParticipantId(raw.participantId)
      })
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.successMessage.set('Ingreso creado.');
          this.closeActiveForm();
        },
        error: () => undefined
      });
  }

  installmentFinancedTotal(): number {
    const raw = this.installmentExpenseForm.getRawValue();

    return Number(raw.installmentCount ?? 0) * Number(raw.installmentAmount ?? 0);
  }

  installmentFinancingDifference(): number {
    return Math.max(0, this.installmentFinancedTotal() - Number(this.installmentExpenseForm.controls.totalAmount.value ?? 0));
  }

  selectedInstallmentParticipantLabel(): string {
    const participantId = this.selectedParticipantId(this.installmentExpenseForm.controls.participantId.value);
    const member = this.assignableParticipants().find((item) => item.participantId === participantId);

    return member ? this.participantLabel(member) : 'el usuario logueado';
  }

  participantLabel(member: AccountMemberResponseDto): string {
    return member.displayName ? `${member.displayName} (${member.email})` : member.email;
  }

  expenseFriendlyError(code: string, fallback: string): string {
    const messages: Record<string, string> = {
      EXPENSE_CATEGORY_NOT_FOUND: 'La categoría no existe.',
      EXPENSE_CATEGORY_INACTIVE: COMMON_ERROR_TEXT.EXPENSE_CATEGORY_INACTIVE,
      EXPENSE_CATEGORY_INVALID_TYPE: COMMON_ERROR_TEXT.EXPENSE_CATEGORY_INVALID_TYPE,
      EXPENSE_PAYMENT_METHOD_NOT_FOUND: COMMON_ERROR_TEXT.EXPENSE_PAYMENT_METHOD_NOT_FOUND,
      EXPENSE_PAYMENT_METHOD_INACTIVE: COMMON_ERROR_TEXT.EXPENSE_PAYMENT_METHOD_INACTIVE,
      EXPENSE_AMOUNT_INVALID: COMMON_ERROR_TEXT.EXPENSE_AMOUNT_INVALID,
      ACCOUNT_NOT_ACTIVE: COMMON_ERROR_TEXT.ACCOUNT_NOT_ACTIVE_EXPENSES,
      INSTALLMENT_FINANCED_TOTAL_INVALID: COMMON_ERROR_TEXT.INSTALLMENT_FINANCED_TOTAL_INVALID,
      VALIDATION_ERROR: COMMON_ERROR_TEXT.VALIDATION_ERROR_FORM
    };

    return messages[code] ?? serverMessageOrGeneric(code, fallback);
  }

  incomeFriendlyError(code: string, fallback: string): string {
    const messages: Record<string, string> = {
      INCOME_CATEGORY_NOT_FOUND: 'La categoría no existe.',
      INCOME_CATEGORY_INACTIVE: COMMON_ERROR_TEXT.INCOME_CATEGORY_INACTIVE,
      INCOME_CATEGORY_INVALID_TYPE: COMMON_ERROR_TEXT.INCOME_CATEGORY_INVALID_TYPE,
      INCOME_AMOUNT_INVALID: COMMON_ERROR_TEXT.INCOME_AMOUNT_INVALID,
      ACCOUNT_NOT_ACTIVE: COMMON_ERROR_TEXT.ACCOUNT_NOT_ACTIVE_INCOME,
      VALIDATION_ERROR: COMMON_ERROR_TEXT.VALIDATION_ERROR_FORM
    };

    return messages[code] ?? serverMessageOrGeneric(code, fallback);
  }

  private loadExpenseCatalogs(): void {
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

  private loadIncomeCategories(): void {
    this.catalogsApi
      .listCategories(this.accountId(), { type: 'INCOME', status: 'ACTIVE', size: 100, sort: 'name,asc' })
      .pipe(take(1))
      .subscribe({
        next: (page) => this.incomeCategories.set(page.content),
        error: () => this.incomeCategories.set([])
      });
  }

  /** Insignia de la tarjeta: si la carga falla no se muestra y la página sigue funcionando. */
  private loadPendingCount(): void {
    if (!this.isAdmin()) {
      return;
    }

    this.automationApi
      .getPending(this.accountId())
      .pipe(take(1))
      .subscribe({
        next: (view) => this.pendingCount.set(view.status === 'ACTIVE' ? view.pendingCount : 0),
        error: () => this.pendingCount.set(0)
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

function today(): string {
  return localIsoDate(new Date());
}
