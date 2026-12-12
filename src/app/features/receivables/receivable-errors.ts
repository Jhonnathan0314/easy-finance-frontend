import { FOREIGN_ACCOUNT_MESSAGE, GENERIC_ERROR_MESSAGE } from '../debts/interest-only/interest-only-errors';
import { apiErrorCode } from '../debts/reconciliation/reconciliation-messages';

/** EF-06: traducción por código estable (`ApiErrorResponse.code`). Nunca se muestra el texto en inglés del servidor. */
export const RECEIVABLE_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  // 400 / 401 / 403 / 404
  VALIDATION_ERROR: 'Revisa los datos del formulario: hay campos vacíos o con un formato no válido.',
  MALFORMED_JSON: 'La solicitud no se pudo interpretar. Recarga la pantalla e inténtalo de nuevo.',
  UNAUTHORIZED: 'Tu sesión expiró. Inicia sesión de nuevo.',
  ACCOUNT_NOT_ACTIVE: 'La cuenta no está activa, por eso no admite cambios. Solo puedes consultar la información.',
  ACCOUNT_NOT_FOUND: 'La cuenta no existe o no tienes acceso a ella.',
  FORBIDDEN: 'No tienes permiso para realizar esta acción.',
  RECEIVABLE_FINANCIAL_ACCOUNT_NOT_ALLOWED: FOREIGN_ACCOUNT_MESSAGE,
  RECEIVABLE_NOT_FOUND: 'La cuenta por cobrar no existe o no pertenece a esta cuenta. Vuelve al listado.',
  COUNTERPARTY_NOT_FOUND: 'El tercero no existe o no pertenece a esta cuenta.',
  RECEIVABLE_MOVEMENT_NOT_FOUND: 'No se encontró ese movimiento. Actualiza la pantalla para ver el historial más reciente.',
  RECEIVABLE_TERMS_NOT_FOUND: 'No se encontró esa versión de condiciones. Actualiza la pantalla.',
  // 409
  IDEMPOTENCY_KEY_CONFLICT: 'Esta solicitud ya se había enviado con datos distintos. Cierra el formulario, vuelve a abrirlo y repite la operación.',
  RECEIVABLE_PREVIEW_STALE: 'El saldo cambió desde que calculaste la vista previa. Revisa la nueva vista previa y confirma de nuevo.',
  COUNTERPARTY_NAME_EXISTS: 'Ya existe un tercero con ese nombre en esta cuenta.',
  COUNTERPARTY_ALREADY_ACTIVE: 'Este tercero ya estaba activo. Actualiza la pantalla.',
  COUNTERPARTY_ALREADY_INACTIVE: 'Este tercero ya estaba inactivo. Actualiza la pantalla.',
  MOVEMENT_ALREADY_CANCELLED: 'Este movimiento ya estaba anulado o reemplazado. Actualiza la pantalla.',
  RECEIVABLE_ALREADY_CANCELLED: 'Esta cuenta por cobrar ya estaba anulada.',
  TERMS_ALREADY_VOIDED: 'Esa versión de condiciones ya estaba anulada.',
  // 422 saldos y estado
  COLLECTION_EXCEEDS_OUTSTANDING: 'El capital cobrado supera el capital pendiente. Reduce el capital del cobro.',
  MOVEMENT_CANCEL_WOULD_MAKE_BALANCE_NEGATIVE: 'No puedes anular este movimiento porque ya hay cobros posteriores que dejarían el saldo en negativo. Anula antes esos cobros.',
  MOVEMENT_REPLACE_WOULD_MAKE_BALANCE_NEGATIVE: 'No puedes reemplazar este movimiento con ese importe: dejaría el saldo en negativo por cobros posteriores.',
  RECEIVABLE_CHRONOLOGY_NEGATIVE_BALANCE: 'Con esas fechas el saldo quedaría negativo en algún momento. Revisa las fechas y los importes.',
  RECEIVABLE_REQUIRES_ORIGIN_MOVEMENT: 'La cuenta por cobrar debe conservar un saldo de apertura o un desembolso.',
  RECEIVABLE_HAS_ACTIVE_COLLECTIONS: 'No puedes anular la cuenta por cobrar porque tiene cobros activos. Anula primero los cobros.',
  RECEIVABLE_CANCELLED: 'Esta cuenta por cobrar está anulada, por eso no admite este cambio.',
  RECEIVABLE_PAID: 'Esta cuenta por cobrar ya está saldada, por eso no admite este movimiento. Si prestaste de nuevo, registra una nueva.',
  RECEIVABLE_INCONSISTENT: 'Las cifras de esta cuenta por cobrar no cuadran entre sí. No continúes y consulta con soporte.',
  COUNTERPARTY_INACTIVE: 'El tercero está inactivo. Reactívalo o elige otro tercero.',
  COUNTERPARTY_HAS_ACTIVE_RECEIVABLES: 'No puedes desactivar este tercero porque tiene cuentas por cobrar activas.',
  // fechas
  MOVEMENT_DATE_FUTURE: 'La fecha del movimiento no puede ser futura.',
  ORIGINATED_DATE_FUTURE: 'La fecha de origen no puede ser futura.',
  DATE_PRECISION_INVALID: 'La precisión de la fecha no es coherente con la fecha indicada. Elige exacta, mes, año o sin fecha.',
  // efecto de caja
  CASH_EFFECT_REQUIRED: 'Indica el efecto de caja del movimiento.',
  CASH_EFFECT_INVALID_FOR_TYPE: 'Ese efecto de caja no corresponde al tipo de movimiento (el desembolso sale de caja; el cobro entra).',
  CASH_EFFECT_REQUIRES_EXACT_DATE: 'Un movimiento con efecto de caja necesita fecha exacta.',
  CASH_EFFECT_REQUIRES_PAYMENT_METHOD: 'Un movimiento con efecto de caja necesita un medio de pago.',
  CASH_EFFECT_REQUIRES_PARTICIPANT: 'Un movimiento con efecto de caja necesita un participante.',
  CASH_NONE_REASON_REQUIRED: 'Si no hay efecto de caja, indica el motivo. «Dato desconocido» no es un motivo.',
  CASH_NONE_REASON_NOT_ALLOWED: 'El motivo de «sin efecto de caja» solo aplica cuando el efecto es «Sin efecto de caja».',
  CASH_NONE_NOTES_REQUIRED: 'Si el movimiento no fue en efectivo, justifícalo en las notas (mínimo 5 caracteres).',
  CASH_REFERENCE_REQUIRED: 'Si ya se registró en otro lugar, indica la referencia: un gasto o ingreso de Easy Finance, o un documento externo.',
  CASH_REFERENCE_INVALID: 'La referencia no tiene el formato correcto. Un gasto o ingreso lleva su número; un documento externo lleva un texto de 5 a 200 caracteres.',
  CASH_REFERENCE_NOT_FOUND: 'No se encontró ese gasto o ingreso en esta cuenta. Revisa el número.',
  CASH_REFERENCE_NOT_ALLOWED: 'La referencia solo se admite cuando el motivo es «Ya registrado en otro lugar».',
  PAYMENT_METHOD_NOT_ACTIVE: 'El medio de pago no existe o está inactivo. Elige otro.',
  PARTICIPANT_NOT_ACTIVE: 'El participante no está activo en esta cuenta. Elige otro.',
  // importes
  AMOUNT_NEGATIVE: 'Los importes no pueden ser negativos.',
  AMOUNT_OUT_OF_RANGE: 'El importe supera el máximo permitido (999.999.999.999,99).',
  AMOUNT_SCALE_INVALID: 'Los importes admiten como máximo 2 decimales.',
  COLLECTION_AMOUNTS_REQUIRED: 'Un cobro necesita capital e interés explícitos (puedes poner 0 en uno de ellos).',
  COLLECTION_AMOUNTS_INVALID: 'Revisa el capital y el interés del cobro: no pueden ser ambos cero.',
  MOVEMENT_TYPE_INVALID: 'Ese tipo de movimiento no se puede registrar aquí.',
  // términos y otros
  TERMS_INVALID: 'Las condiciones no son coherentes entre sí. Revisa cuotas, importe, periodicidad e interés.',
  TERMS_PERIODICITY_REQUIRED: 'Si hay cuotas, indica la periodicidad.',
  TERMS_ORIGINAL_ALREADY_EXISTS: 'Ya existen condiciones originales. Registra una enmienda o corrige la versión existente.',
  TERMS_EFFECTIVE_BEFORE_CURRENT: 'La vigencia no puede ser anterior a la de las condiciones vigentes.',
  TERMS_EFFECTIVE_DATE_FUTURE: 'La vigencia de las condiciones no puede ser futura.',
  REASON_REQUIRED: 'Escribe un motivo.',
  IDEMPOTENCY_KEY_REQUIRED: 'No se pudo identificar la solicitud. Cierra el formulario y vuelve a intentarlo.',
  SUMMARY_RANGE_TOO_LARGE: 'El rango del resumen supera el máximo de 24 meses.',
  SUMMARY_RANGE_INVALID: 'El rango del resumen no es válido.',
  PRIOR_RECOVERY_EVIDENCE_REQUIRES_REPORTED_ORIGINAL: 'Para indicar la evidencia de recuperación previa, informa primero el capital original reportado.'
};

const STATUS_FALLBACKS: Readonly<Record<number, string>> = {
  0: 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
  400: 'Revisa los datos del formulario e inténtalo de nuevo.',
  401: 'Tu sesión expiró. Inicia sesión de nuevo.',
  403: 'No tienes permiso para realizar esta acción.',
  404: 'No se encontró el recurso solicitado. Actualiza la pantalla.',
  409: 'La información cambió o ya existe un registro en conflicto. Actualiza la pantalla e inténtalo de nuevo.',
  422: 'La operación no cumple las reglas del negocio. Revisa los datos.'
};

export function receivableMessage(code: string | null | undefined): string | null {
  return code ? RECEIVABLE_ERROR_MESSAGES[code] ?? null : null;
}

/** Mensaje en español para un error HTTP: por código; si no, por estado HTTP; si no, el texto de respaldo/genérico. */
export function receivableErrorMessage(error: unknown, fallback: string = GENERIC_ERROR_MESSAGE): string {
  const mapped = receivableMessage(apiErrorCode(error));

  if (mapped) {
    return mapped;
  }

  const status = (error as { status?: unknown } | null)?.status;

  return typeof status === 'number' ? STATUS_FALLBACKS[status] ?? fallback : fallback;
}

export function isPreviewStale(error: unknown): boolean {
  return apiErrorCode(error) === 'RECEIVABLE_PREVIEW_STALE';
}

export const RECEIVABLE_WARNING_MESSAGES: Readonly<Record<string, string>> = {
  CHRONOLOGY_INCONCLUSIVE:
    'Las fechas parciales o desconocidas impiden verificar la cronología de los movimientos. Se puede continuar, pero conviene completar las fechas cuando las sepas.'
};

export function warningMessage(code: string): string {
  return RECEIVABLE_WARNING_MESSAGES[code] ?? 'Hay un aviso sobre esta operación. Revísalo antes de confirmar.';
}
