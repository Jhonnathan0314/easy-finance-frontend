import { apiErrorCode, reconciliationMessage } from '../reconciliation/reconciliation-messages';
import { COMMON_ERROR_TEXT } from '../../../core/errors/common-messages';

/** Texto genérico en español para códigos que el frontend no conoce (nunca se muestra el mensaje en inglés del servidor). */
export const GENERIC_ERROR_MESSAGE = 'No se pudo completar la operación. Revisa los datos e inténtalo de nuevo; si el problema continúa, consulta con soporte.';

/** EF-09 (D4): mismo criterio que EF-08 para ingresos; un código por módulo, un solo texto. */
export const FOREIGN_ACCOUNT_MESSAGE = 'Solo puedes mover cuentas financieras de las que eres titular';

/**
 * EF-05: traducción por CÓDIGO ESTABLE del backend (`ApiErrorResponse.code`). El texto es accionable y no expone
 * excepciones técnicas ni el código interno.
 */
export const INTEREST_ONLY_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  DEBT_INTEREST_RATE_INVALID: 'La tasa de interés mensual debe ser mayor que 0 % y no superar 100 %. Escríbela como porcentaje (por ejemplo 1 para 1 %).',
  DEBT_REPAYMENT_MODE_INVALID: 'La modalidad de pago elegida no es válida. Elige «Estándar» o «Interés periódico sin plazo».',
  DEBT_INTEREST_ONLY_INSTALLMENTS_NOT_ALLOWED:
    'Una deuda de interés periódico no tiene cuotas. Quita el número y el valor de la cuota, o elige la modalidad «Estándar».',
  DEBT_NOT_INTEREST_ONLY: 'Esta acción solo está disponible para deudas de interés periódico sin plazo.',
  INTEREST_PROJECTION_EXTRA_CAPITAL_INVALID: 'El abono extra debe ser mayor a cero y no superar el saldo pendiente.',
  CAPITAL_MOVEMENT_AMOUNT_INVALID: 'El monto de la ampliación debe ser mayor a cero.',
  CAPITAL_MOVEMENT_DATE_INVALID:
    'La fecha de la ampliación no es válida. Si es exacta, indica el día; si es aproximada puedes dejarla vacía o poner una fecha cercana; si no la sabes, elige «Desconocida».',
  CAPITAL_MOVEMENT_TYPE_INVALID: 'Solo se pueden registrar ampliaciones de capital. Cierra el formulario y vuelve a intentarlo.',
  CAPITAL_MOVEMENT_DEBT_PAID:
    'Esta deuda ya está liquidada, por eso no se puede ampliar su capital. Si prestaste dinero de nuevo, registra una deuda nueva.',
  CAPITAL_MOVEMENT_DEBT_CANCELLED: 'Esta deuda está cancelada, por eso no admite movimientos de capital.',
  CAPITAL_MOVEMENT_INITIAL_NOT_CANCELLABLE: 'El capital inicial no se puede anular. Solo se anulan las ampliaciones posteriores.',
  CAPITAL_MOVEMENT_ALREADY_CANCELLED: 'Esta ampliación ya estaba anulada. Actualiza la pantalla para ver el estado más reciente.',
  CAPITAL_MOVEMENT_CANCEL_EXCEEDS_REMAINING_BALANCE:
    'No se puede anular esta ampliación porque el capital ya amortizado superaría el nuevo total. Revierte antes los abonos a capital que lo impiden.',
  CAPITAL_MOVEMENT_CASH_INFLOW_NOT_SUPPORTED: 'El efecto de caja «préstamo recibido» no está disponible para este movimiento. Regístralo como ampliación histórica sin efecto de caja.',
  CAPITAL_MOVEMENT_IDEMPOTENCY_CONFLICT:
    'Esta solicitud ya se había enviado con datos distintos. Cierra el formulario, vuelve a abrirlo y registra la ampliación de nuevo.',
  DEBT_INTEREST_PERIOD_INVALID: 'La periodicidad del interés no es válida. Por ahora el interés se calcula de forma mensual.',
  CAPITAL_MOVEMENT_DATE_PRECISION_INVALID: 'La precisión de la fecha no es válida. Elige «Exacta», «Aproximada» o «Desconocida».',
  CAPITAL_MOVEMENT_CASH_EFFECT_INVALID: 'El efecto de caja elegido no es válido. Elige «Sin efecto de caja» o «Préstamo recibido».',
  // EF-09: préstamo recibido con efecto de caja
  CAPITAL_MOVEMENT_CASH_NOT_READY: 'Un préstamo recibido con efecto de caja necesita fecha exacta, medio de pago y participante. Complétalos o registra el movimiento sin efecto de caja.',
  CAPITAL_MOVEMENT_CASH_BEFORE_OPENING:
    'La fecha del préstamo no es posterior al saldo de apertura de la cuenta financiera del medio de pago. Los movimientos anteriores al corte no entran a la liquidez: elige una fecha posterior o regístralo sin efecto de caja con el motivo «Histórico anterior al registro».',
  CAPITAL_MOVEMENT_PAYMENT_METHOD_INVALID: 'El medio de pago no es válido: debe estar activo, pertenecer a la cuenta y no ser una tarjeta de crédito.',
  CAPITAL_MOVEMENT_PARTICIPANT_INVALID: 'El participante no es válido: debe ser un participante activo de la cuenta.',
  CAPITAL_MOVEMENT_DATE_IN_FUTURE: 'La fecha del préstamo recibido no puede ser futura.',
  CAPITAL_MOVEMENT_CASH_REFERENCE_INVALID: 'El ingreso de referencia no existe, no está activo o no pertenece a esta cuenta. Revisa su número o quita la referencia.',
  CAPITAL_MOVEMENT_CASH_DATA_NOT_ALLOWED: 'El medio de pago y el participante solo se usan en un préstamo con efecto de caja, y el motivo y la referencia solo sin efecto de caja. Quita los datos que sobran.',
  DEBT_CAPITAL_MOVEMENT_NOT_FOUND: 'No se encontró esa ampliación. Actualiza la pantalla para ver los movimientos más recientes.',
  DEBT_CAPITAL_INCONSISTENT:
    'Las cifras de capital de esta deuda no cuadran entre sí, así que no se puede continuar con esta operación. Consulta con soporte antes de registrar más movimientos.',
  DEBT_INTEREST_ONLY_CANCEL_WITH_ACTIVE_PAYMENTS:
    'No se puede cancelar esta deuda porque tiene pagos activos. Anula primero sus pagos desde el historial de pagos o consulta con soporte.'
};

/** Códigos generales de deuda que también pueden llegar desde las operaciones de EF-05 (mensaje propio de cada pantalla). */
const COMMON_DEBT_MESSAGES: Readonly<Record<string, string>> = {
  DEBT_ALREADY_PAID: 'Esta deuda ya está liquidada, por eso no admite este cambio. Si prestaste dinero de nuevo, registra una deuda nueva.',
  DEBT_CANCELLED: 'Esta deuda está cancelada, por eso no admite este cambio.',
  DEBT_NOT_FOUND: 'La deuda ya no existe o no pertenece a esta cuenta. Vuelve a la lista de deudas.',
  VALIDATION_ERROR: 'Revisa los datos del formulario e inténtalo de nuevo.'
};

export function interestOnlyMessage(code: string | null | undefined): string | null {
  return code ? INTEREST_ONLY_ERROR_MESSAGES[code] ?? null : null;
}

/** Mensaje en español para un error HTTP: código EF-05 o EF-03 conocido; si no, el texto de respaldo (siempre en español). */
export const IDEMPOTENCY_KEY_MISSING_MESSAGE = 'No se pudo identificar la solicitud. Cierra el formulario y vuelve a intentarlo.';

/** 400 VALIDATION_ERROR cuyo detalle apunta a `idempotencyKey` (clave obligatoria ausente o inválida). */
function isIdempotencyKeyValidationError(error: unknown, code: string | null): boolean {
  if (code !== 'VALIDATION_ERROR') {
    return false;
  }

  const body = (error as { error?: { details?: { field?: unknown; message?: unknown }[] | null; message?: unknown } } | null)?.error;
  const fields = Array.isArray(body?.details) ? body.details.map((detail) => String(detail?.field ?? '')) : [];

  return fields.some((field) => /idempotencyKey/i.test(field)) || (fields.length === 0 && /idempotencyKey/i.test(String(body?.message ?? '')));
}

export function interestOnlyErrorMessage(error: unknown, fallback: string): string {
  const code = apiErrorCode(error);

  if (isIdempotencyKeyValidationError(error, code)) {
    return IDEMPOTENCY_KEY_MISSING_MESSAGE;
  }

  return interestOnlyMessage(code) ?? reconciliationMessage(code) ?? (code ? COMMON_DEBT_MESSAGES[code] ?? GENERAL_DEBT_MESSAGES[code] : undefined) ?? fallback;
}

/** Mensajes de las operaciones generales de deudas (pagos, cancelación, catálogos). Compartido por la página y el aviso global. */
export const GENERAL_DEBT_MESSAGES: Readonly<Record<string, string>> = {
  DEBT_PAYMENT_EXCEEDS_REMAINING_BALANCE: 'El pago supera el saldo pendiente.',
  DEBT_ALREADY_PAID: 'La deuda ya está pagada.',
  DEBT_CANCELLED: 'La deuda está cancelada.',
  DEBT_NOT_FOUND: 'La deuda no existe o no pertenece a esta cuenta.',
  DERIVED_DEBT_HAS_PAYMENTS: 'No se puede cancelar esta deuda porque ya tiene pagos registrados.',
  DEBT_PAYMENT_AMOUNT_INVALID: 'El monto del pago debe ser mayor que cero.',
  // EF-09: medio de pago opcional del pago
  DEBT_PAYMENT_METHOD_NOT_ALLOWED: 'Un pago ya descontado de tus ingresos no mueve dinero, así que no admite medio de pago. Quita el medio de pago o cambia el tratamiento a «Salida de caja».',
  DEBT_PAYMENT_METHOD_INVALID: 'El medio de pago no se puede usar para este pago. Elige otro medio activo de la cuenta o registra el pago sin medio.',
  DEBT_FINANCIAL_ACCOUNT_NOT_ALLOWED: FOREIGN_ACCOUNT_MESSAGE,
  EXPENSE_CATEGORY_NOT_FOUND: 'La categoría del gasto no existe.',
  EXPENSE_CATEGORY_INACTIVE: 'La categoría del gasto está inactiva.',
  EXPENSE_CATEGORY_INVALID_TYPE: 'La categoría del gasto debe ser de tipo EXPENSE.',
  EXPENSE_PAYMENT_METHOD_NOT_FOUND: COMMON_ERROR_TEXT.EXPENSE_PAYMENT_METHOD_NOT_FOUND,
  EXPENSE_PAYMENT_METHOD_INACTIVE: COMMON_ERROR_TEXT.EXPENSE_PAYMENT_METHOD_INACTIVE,
  DEBT_ALREADY_CANCELLED: 'La deuda ya estaba cancelada.',
  DEBT_NOT_ACTIVE: 'La deuda no está activa, por eso no admite este cambio.',
  VALIDATION_ERROR: COMMON_ERROR_TEXT.VALIDATION_ERROR_FORM
};
