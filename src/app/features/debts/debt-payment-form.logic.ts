import { DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ValidationErrors, Validators } from '@angular/forms';
import { catchError, debounceTime, merge, of, switchMap, take } from 'rxjs';

import { AuthStore } from '../../core/auth/auth.store';
import { DebtsStore } from '../../core/debts/debts.store';
import { AccountStore } from '../../core/state/account.store';
import {
  DebtPaymentType,
  DebtResponseDto,
  DuplicatePaymentMatch,
  ProposedPayment,
  ReconcileExpenseRequest,
  RegisterDebtPaymentRequest,
  RegisterDebtPaymentResponseDto
} from '../../shared/models';
import { isInterestOnly } from './interest-only/interest-only.utils';
import { treatmentShortLabel } from './reconciliation/reconciliation-messages';

export function debtPaymentAmountValidator(control: AbstractControl): ValidationErrors | null {
  const paymentType = control.get('paymentType')?.value;
  const capitalAmount = Number(control.get('capitalAmount')?.value) || 0;
  const interestAmount = paymentType === 'CAPITAL_PAYMENT' ? 0 : Number(control.get('interestAmount')?.value) || 0;

  return capitalAmount + interestAmount > 0 ? null : { paymentAmountRequired: true };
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

export function toCents(value: number): number {
  return Math.round(value * 100);
}

export function localToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = (now.getMonth() + 1).toString().padStart(2, '0');
  const day = now.getDate().toString().padStart(2, '0');

  return `${year}-${month}-${day}`;
}

/** Regla oficial: solo se registran pagos en cuentas ACTIVE y deudas ACTIVE. */
export function canRegisterDebtPayment(accountStatus: string | null | undefined, debt: Pick<DebtResponseDto, 'state'>): boolean {
  return accountStatus === 'ACTIVE' && debt.state === 'ACTIVE';
}

/** EF-05: sugerencia editable del interés periódico esperado. */
export function expectedInterestOf(debt: DebtResponseDto): number {
  return debt.interest?.expectedInterestPerPeriod ?? Math.round(debt.remainingAmount * (debt.periodicInterestRate ?? 0));
}

export function paymentTypeLabelFor(type: DebtPaymentType, debt: DebtResponseDto, label: (type: DebtPaymentType) => string): string {
  return isInterestOnly(debt) && type === 'INSTALLMENT' ? 'Cuota' : label(type);
}

export interface DebtPaymentFormContext {
  /** Deuda sobre la que se registra el pago. */
  debt: () => DebtResponseDto | null;
  /** El formulario está visible y no es una edición (habilita el aviso informativo de duplicados). */
  active: () => boolean;
  accountId: () => number;
}

export interface RegisterHandlers {
  /** El formulario no pasó validación o no se puede registrar (sin mensaje: solo marca los campos). */
  onBlocked: (message: string | null) => void;
  onSuccess: (message: string, response: RegisterDebtPaymentResponseDto) => void;
  /** Error del store; `staleMessage` viene informado cuando la vista previa de conciliación quedó obsoleta. */
  onError: (staleMessage: string | null) => void;
}

/**
 * Estado y reglas del formulario de pago de deuda (modo REGISTRO): validaciones, modos de gasto (NONE/CREATE/LINK),
 * ya descontado, aviso de duplicados, selección de gasto existente y construcción/envío de la petición oficial.
 * Fuente única: la usan `DebtsPageComponent` y `DebtPaymentFormComponent` (Acciones rápidas). Debe crearse en un contexto
 * de inyección (inicializador de campo de un componente).
 */
export class DebtPaymentFormLogic {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly debtsStore = inject(DebtsStore);
  private readonly authStore = inject(AuthStore);
  private readonly accountStore = inject(AccountStore);

  readonly selectingExistingExpense = signal(false);
  /** EF-03: third option of the expense choice ("vincular un gasto que ya tengo"). */
  readonly linkMode = signal(false);
  readonly selectionInvalidated = signal(false);
  private readonly createExpenseValue = signal(false);
  readonly expenseMode = computed<'NONE' | 'CREATE' | 'LINK'>(() => (this.linkMode() ? 'LINK' : this.createExpenseValue() ? 'CREATE' : 'NONE'));
  readonly proposedPayment = signal<ProposedPayment | null>(null);
  readonly selectedReconciliation = signal<ReconcileExpenseRequest | null>(null);
  readonly duplicateMatches = signal<DuplicatePaymentMatch[]>([]);

  readonly paymentForm = this.fb.group(
    {
      paymentType: ['INSTALLMENT' as DebtPaymentType, [Validators.required]],
      capitalAmount: [0, [Validators.required, Validators.min(0)]],
      interestAmount: [0, [Validators.min(0)]],
      paymentDate: [localToday(), [Validators.required]],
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

  constructor(private readonly context: DebtPaymentFormContext) {}

  /** Suscripciones del formulario (llamar una vez, en ngOnInit). */
  init(): void {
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
  }

  /** Estado inicial de un registro nuevo (misma semántica que el antiguo `startPayment`). */
  resetForNew(debt: DebtResponseDto): void {
    this.selectedReconciliation.set(null);
    this.linkMode.set(false);
    this.createExpenseValue.set(false);
    this.selectionInvalidated.set(false);
    this.duplicateMatches.set([]);
    this.paymentForm.reset({
      paymentType: 'INSTALLMENT',
      capitalAmount: 0,
      // EF-05: sugerencia EDITABLE (nunca forzada ni validada contra el esperado) en deudas de interés periódico.
      interestAmount: isInterestOnly(debt) ? expectedInterestOf(debt) : 0,
      paymentDate: localToday(),
      notes: '',
      createExpense: false,
      alreadyWithheld: false,
      categoryId: 0,
      paymentMethodId: 0,
      cashPaymentMethodId: 0,
      expenseDescription: ''
    });
    this.paymentForm.controls.createExpense.enable();
  }

  startSelectExistingExpense(): void {
    const debt = this.context.debt();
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

  /** Cierre del formulario (descartar): limpia el estado del modo de gasto. */
  dismiss(): void {
    this.linkMode.set(false);
    this.selectionInvalidated.set(false);
  }

  /** Registro de un pago nuevo: validaciones, petición oficial al store y manejo de la respuesta. */
  register(debt: DebtResponseDto | null, handlers: RegisterHandlers): void {
    if (!debt || this.paymentForm.invalid || !canRegisterDebtPayment(this.accountStore.selectedAccount()?.status, debt)) {
      this.paymentForm.markAllAsTouched();
      handlers.onBlocked(null);
      return;
    }

    const raw = this.paymentForm.getRawValue();
    const interestAmount = raw.paymentType === 'CAPITAL_PAYMENT' ? 0 : raw.interestAmount;

    if (toCents(raw.capitalAmount) > toCents(debt.remainingAmount)) {
      handlers.onBlocked('El pago no puede superar el saldo pendiente.');
      return;
    }

    if (this.linkMode() && !raw.alreadyWithheld && !raw.createExpense && !this.selectedReconciliation()) {
      handlers.onBlocked('Elegiste vincular un gasto que ya tienes: selecciónalo o cambia la opción a «Solo registrar el pago».');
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
      .registerPayment(this.context.accountId(), debt.id, request)
      .pipe(take(1))
      .subscribe({
        next: (response) => {
          const message = response.createdExpenseId
            ? 'Pago registrado y gasto asociado creado.'
            : request.reconcileExpense
              ? `Pago registrado y conciliado con el gasto #${request.reconcileExpense.expenseId}.`
              : 'Pago registrado.';
          this.selectedReconciliation.set(null);
          this.duplicateMatches.set([]);
          handlers.onSuccess(message, response);
        },
        error: () => {
          if (this.debtsStore.error()?.code === 'RECONCILIATION_PREVIEW_STALE') {
            this.selectedReconciliation.set(null);
            const message = 'Los datos cambiaron, revise nuevamente el gasto seleccionado antes de registrar el pago.';
            this.debtsStore.clearError();
            handlers.onError(message);
            return;
          }
          handlers.onError(null);
        }
      });
  }

  private checkDuplicates() {
    const debt = this.context.debt();
    const raw = this.paymentForm.getRawValue();
    const amount = Number(raw.capitalAmount || 0) + (raw.paymentType === 'CAPITAL_PAYMENT' ? 0 : Number(raw.interestAmount || 0));

    if (!debt || !this.context.active() || !raw.paymentDate || amount <= 0) {
      return of([] as DuplicatePaymentMatch[]);
    }

    return this.debtsStore.checkPossibleDuplicatePayment(this.context.accountId(), debt.id, raw.paymentDate, amount).pipe(
      switchMap((response) => of(response.possibleMatches ?? [])),
      catchError(() => of([] as DuplicatePaymentMatch[]))
    );
  }
}
