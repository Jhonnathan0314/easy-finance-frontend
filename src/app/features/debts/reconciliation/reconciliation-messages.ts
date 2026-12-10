import { ReconciliationAcknowledgement, ReconciliationDifferenceTreatment } from '../../../shared/models';

/** Spanish messages for every EF-03 error code (also used for the blocking reasons returned by the candidates/preview APIs). */
const RECONCILIATION_MESSAGES: Record<string, string> = {
  RECONCILIATION_LINK_STALE: 'La conciliación cambió mientras la revisabas; vuelve a abrirla.',
  RECONCILIATION_PREVIEW_STALE: 'Los datos cambiaron desde que se calculó la vista previa. Revise nuevamente la vista previa antes de confirmar.',
  DEBT_PAYMENT_ALREADY_RECONCILED: 'Este pago ya está conciliado con otro gasto. Desvincúlelo primero.',
  EXPENSE_ALREADY_RECONCILED: 'Este gasto ya está conciliado con un pago.',
  DEBT_PAYMENT_RECONCILIATION_TREATMENT_CONFLICT: 'El pago ya está conciliado con ese gasto usando otro tratamiento. Desvincule primero para cambiarlo.',
  RECONCILIATION_DIFFERENCES_NOT_ACKNOWLEDGED: 'Debe confirmar explícitamente cada diferencia entre el gasto y el pago.',
  RECONCILIATION_TREATMENT_REQUIRED: 'Debe elegir cómo tratar la diferencia de importe.',
  RECONCILIATION_TREATMENT_INVALID: 'El tratamiento de la diferencia elegido no es válido para estos importes.',
  DEBT_RECONCILIATION_BUDGET_IMPACT_NOT_SUPPORTED: 'Las deudas con impactos presupuestales (derivadas de gastos en cuotas) aún no admiten conciliación.',
  DEBT_RECONCILIATION_DEBT_NOT_MANUAL: 'Solo se concilian pagos de deudas manuales.',
  DEBT_RECONCILIATION_DEBT_CANCELLED: 'La deuda está cancelada.',
  DEBT_PAYMENT_RECONCILIATION_PAYMENT_NOT_ACTIVE: 'El pago está cancelado.',
  DEBT_PAYMENT_RECONCILIATION_PAYMENT_NOT_CASH_OUTFLOW: 'Un pago ya descontado de los ingresos no se puede conciliar con un gasto.',
  DEBT_PAYMENT_RECONCILIATION_REASON_INVALID: 'El motivo es obligatorio y debe tener entre 5 y 500 caracteres.',
  RECONCILIATION_CANDIDATE_RANGE_INVALID: 'El rango de fechas de búsqueda no es válido.',
  DEBT_PAYMENT_RECONCILIATION_CREATE_EXPENSE_NOT_ALLOWED: 'No se puede crear un gasto asociado y a la vez seleccionar un gasto existente.',
  RECONCILIATION_PROPOSED_PAYMENT_REQUIRED: 'Complete los datos del pago antes de seleccionar un gasto existente.',
  RECONCILIATION_EXPENSE_REQUIRED: 'Seleccione un gasto para conciliar.',
  DEBT_PAYMENT_RECONCILIATION_NOT_ALLOWED: 'Solo el dueño del gasto o un administrador de la cuenta puede conciliarlo o desvincularlo.',
  DEBT_PAYMENT_RECONCILIATION_NOT_FOUND: 'El pago no tiene una conciliación vigente.',
  EXPENSE_RECONCILIATION_EXPENSE_NOT_ACTIVE: 'El gasto está cancelado.',
  EXPENSE_RECONCILIATION_EXPENSE_NOT_SIMPLE: 'Solo se concilian gastos simples (no compras a cuotas).',
  EXPENSE_RECONCILIATION_EXPENSE_ORIGIN_NOT_ALLOWED: 'Solo se concilian gastos manuales o importados.',
  EXPENSE_RECONCILIATION_EXPENSE_NOT_PAID: 'Solo se concilian gastos pagados (no pendientes ni parciales).',
  EXPENSE_RECONCILIATION_CURRENCY_MISMATCH: 'El gasto y el pago deben tener la misma moneda.',
  EXPENSE_RECONCILED_FINANCIAL_EDIT_NOT_ALLOWED: 'Este gasto está conciliado con un pago de deuda. Desvincule la conciliación antes de cambiar sus datos financieros.',
  EXPENSE_RECONCILED_CANCEL_NOT_ALLOWED: 'Este gasto está conciliado con un pago de deuda. Desvincule la conciliación antes de cancelarlo.',
  EXPENSE_RECONCILED_DUPLICATE_NOT_ALLOWED: 'Un gasto conciliado no se puede duplicar. Desvincule la conciliación primero.',
  DEBT_PAYMENT_RECONCILED_FINANCIAL_EDIT_NOT_ALLOWED: 'Este pago está conciliado con un gasto. Desvincule la conciliación antes de cambiar sus datos financieros (solo las notas se pueden editar).',
  DEBT_PAYMENT_RECONCILED_CANCEL_NOT_ALLOWED: 'Este pago está conciliado con un gasto. Desvincule la conciliación antes de eliminarlo.',
  DEBT_RECONCILED_CANCEL_NOT_ALLOWED: 'La deuda tiene pagos conciliados. Desvincule las conciliaciones antes de cancelarla.',
  DEBT_PAYMENT_RECONCILED_CASHFLOW_TREATMENT_NOT_ALLOWED: 'Este pago está conciliado con un gasto. Desvincule la conciliación antes de cambiar su tratamiento de caja.'
};

export function reconciliationMessage(code: string | null | undefined): string | null {
  return code ? RECONCILIATION_MESSAGES[code] ?? null : null;
}

export function isReconciliationErrorCode(code: string | null | undefined): boolean {
  return !!code && code in RECONCILIATION_MESSAGES;
}

export function reconciliationReasonText(code: string): string {
  return RECONCILIATION_MESSAGES[code] ?? code;
}

export function acknowledgementLabel(value: ReconciliationAcknowledgement): string {
  const labels: Record<ReconciliationAcknowledgement, string> = {
    AMOUNT: 'Entiendo que el gasto y el pago tienen importes distintos.',
    DATE: 'Entiendo que el gasto y el pago tienen fechas distintas.',
    MONTH_DIFFERENT: 'Entiendo que el gasto y el pago son de meses distintos, así que cada mes se verá afectado.',
    PARTICIPANT: 'Entiendo que el gasto y el pago son de participantes distintos.',
    PAYMENT_METHOD: 'Entiendo que el gasto y el pago usan medios de pago distintos.'
  };

  return labels[value];
}

/** Short everyday label of the "what is the difference" choice. The technical code stays as a secondary detail only. */
export function treatmentOptionLabel(value: ReconciliationDifferenceTreatment): string {
  return value === 'PAYMENT_PLUS_EXCESS' ? 'Dinero adicional que sí pagué' : 'Diferencia al registrar el movimiento';
}

export function treatmentOptionDescription(value: ReconciliationDifferenceTreatment): string {
  return value === 'PAYMENT_PLUS_EXCESS'
    ? 'Además del pago de la deuda, esa diferencia sí salió de tu cuenta (por ejemplo un seguro o una comisión). Se cuenta como dinero adicional pagado.'
    : 'El pago es lo que realmente pagaste. La diferencia fue un error de digitación o de redondeo y no se cuenta como salida de dinero.';
}

export function treatmentShortLabel(value: ReconciliationDifferenceTreatment | null | undefined): string {
  if (value === 'PAYMENT_PLUS_EXCESS') {
    return 'Dinero adicional que sí se pagó';
  }

  return value === 'PAYMENT_ONLY' ? 'Diferencia al registrar el movimiento (no es dinero pagado)' : '';
}

export function apiErrorCode(error: unknown): string | null {
  const body = (error as { error?: { code?: unknown } } | null)?.error;

  return typeof body?.code === 'string' ? body.code : null;
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  const code = apiErrorCode(error);
  const mapped = reconciliationMessage(code);
  const serverMessage = (error as { error?: { message?: unknown } } | null)?.error?.message;

  return mapped ?? (typeof serverMessage === 'string' && serverMessage ? serverMessage : fallback);
}

/** Adds `days` (may be negative) to a yyyy-MM-dd date without timezone drift. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const result = new Date(Date.UTC(year, month - 1, day + days));

  return result.toISOString().slice(0, 10);
}

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Keeps Tab / Shift+Tab inside a modal panel (the panel itself is focusable with tabindex="-1"). */
export function trapTabKey(event: KeyboardEvent, panel: HTMLElement | null): void {
  if (event.key !== 'Tab' || !panel) {
    return;
  }

  const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) => item.offsetParent !== null || item === document.activeElement);
  const active = document.activeElement;

  if (!items.length) {
    event.preventDefault();
    panel.focus();
    return;
  }

  const first = items[0];
  const last = items[items.length - 1];

  if (event.shiftKey && (active === first || active === panel || !panel.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}
