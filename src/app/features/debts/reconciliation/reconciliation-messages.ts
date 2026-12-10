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
    AMOUNT: 'Confirmo que el importe del gasto y el del pago son distintos.',
    DATE: 'Confirmo que las fechas del gasto y del pago son distintas.',
    MONTH_DIFFERENT: 'Confirmo que el gasto y el pago pertenecen a meses distintos y entiendo el impacto en cada periodo.',
    PARTICIPANT: 'Confirmo que el participante del gasto y el del pago son distintos.',
    PAYMENT_METHOD: 'Confirmo que el medio de pago del gasto y el del pago son distintos.'
  };

  return labels[value];
}

export function treatmentOptionLabel(value: ReconciliationDifferenceTreatment): string {
  return value === 'PAYMENT_PLUS_EXCESS'
    ? 'El excedente se pagó realmente (seguro, comisión u otro): conservarlo como salida de caja adicional'
    : 'El pago de deuda es el importe real desembolsado: la diferencia es solo de registro';
}

export function treatmentShortLabel(value: ReconciliationDifferenceTreatment | null | undefined): string {
  if (value === 'PAYMENT_PLUS_EXCESS') {
    return 'Pago + excedente pagado';
  }

  return value === 'PAYMENT_ONLY' ? 'Solo el pago (la diferencia es de registro)' : '';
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
