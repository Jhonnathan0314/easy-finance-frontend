import { GENERIC_ERROR_MESSAGE } from '../../features/debts/interest-only/interest-only-errors';
import { apiErrorCode } from '../../features/debts/reconciliation/reconciliation-messages';

/** 409 que Gastos y Liquidez deben traducir: un gasto referenciado por un movimiento de tarjeta no se edita ni se anula. */
export const RECORD_REFERENCED_BY_CARD_MESSAGE =
  'No se puede editar ni anular este gasto porque un movimiento de tarjeta lo referencia (devolución o reclasificación de un cargo). Anula primero ese movimiento en Tarjetas y vuelve a intentarlo.';
export const TRANSFER_REFERENCED_BY_CARD_MESSAGE = 'No se puede anular esta transferencia porque un registro de tarjeta la referencia. Anula primero esa referencia y vuelve a intentarlo.';

export const LINK_REFERENCED_BY_CARD_MESSAGE =
  'No se puede cambiar el vínculo: hay cuotas, extractos o movimientos de tarjeta históricos asociados; anula o ajusta antes.';

const LINK_COUNT_LABELS: ReadonlyArray<readonly [string, string]> = [
  ['expenses', 'gastos'],
  ['installmentDebts', 'deudas a cuotas'],
  ['cardMovements', 'movimientos de tarjeta'],
  ['statements', 'extractos'],
  ['openingCompositions', 'composiciones de apertura']
];

/** Mensaje del 409 del vínculo medio de pago → cuenta financiera, con los conteos no nulos de `details[{field,message}]`. */
export function linkReferencedMessage(error: unknown): string {
  const details = (error as { error?: { details?: unknown } } | null)?.error?.details;
  const map: Record<string, string> = {};
  if (Array.isArray(details)) {
    for (const d of details as Array<{ field?: unknown; message?: unknown }>) {
      if (typeof d?.field === 'string' && d.message != null) {
        map[d.field] = String(d.message);
      }
    }
  } else if (details && typeof details === 'object') {
    for (const [k, v] of Object.entries(details as Record<string, unknown>)) {
      map[k] = String(v);
    }
  }
  const parts = LINK_COUNT_LABELS.filter(([field]) => Number(map[field]) > 0).map(([field, label]) => `${map[field]} ${label}`);

  return parts.length ? `${LINK_REFERENCED_BY_CARD_MESSAGE} Asociados: ${parts.join(', ')}.` : LINK_REFERENCED_BY_CARD_MESSAGE;
}

/** EF-11: textos en español por código estable (`{code,message}`). Nunca se muestra el texto en inglés del servidor. Cubre todos los 403/409/422 de docs/api/cards-ef11.md. */
export const CARD_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  VALIDATION_ERROR: 'Revisa los datos del formulario: hay campos vacíos o con un formato no válido.',
  MALFORMED_JSON: 'La solicitud no se pudo interpretar. Recarga la pantalla e inténtalo de nuevo.',
  UNAUTHORIZED: 'Tu sesión expiró. Inicia sesión de nuevo.',
  FORBIDDEN: 'No tienes permiso para realizar esta acción.',
  ACCOUNT_NOT_ACTIVE: 'La cuenta no está activa (archivada), por eso no admite cambios. Solo puedes consultar la información.',
  ACCOUNT_NOT_FOUND: 'La cuenta no existe o no tienes acceso a ella.',
  FINANCIAL_ACCOUNT_NOT_FOUND: 'La tarjeta no existe o no pertenece a esta cuenta.',
  ASOF_IN_FUTURE: 'La fecha de consulta no puede ser futura.',
  ASOF_BEFORE_OPENING: 'La fecha de consulta es anterior a la apertura de la tarjeta: no hay cifras calculables.',
  DATE_RANGE_INVALID: 'El rango de fechas no es válido: la fecha inicial no puede ser posterior a la final.',
  PAGINATION_INVALID: 'La paginación no es válida. Actualiza la pantalla.',
  // 403
  CARD_ACCOUNT_NOT_ALLOWED: 'No tienes permiso para modificar esta tarjeta: solo el administrador o el titular de la tarjeta pueden hacerlo. Puedes consultarla.',
  // 422
  CARD_ACCOUNT_INVALID: 'La cuenta financiera elegida no es una tarjeta de crédito.',
  CARD_TERMS_INVALID: 'Las condiciones no son válidas: revisa el día de corte (1 a 31), los días o el día de pago, el cupo y las tasas.',
  CARD_TERMS_OVERLAP: 'La vigencia se cruza con un período ya declarado o con una versión de condiciones posterior. Elige una fecha de vigencia distinta.',
  CARD_OPENING_COMPOSITION_INVALID: 'La composición de apertura no es válida: el total declarado debe ser un importe de 0 o más con máximo 2 decimales.',
  STATEMENT_DATE_INVALID: 'Las fechas del extracto no son válidas: deben ser fechas exactas no futuras y el vencimiento no puede ser anterior al corte.',
  STATEMENT_AMOUNT_INVALID: 'Algún importe del extracto no es válido: usa valores de 0 o más con máximo 2 decimales.',
  STATEMENT_PERIOD_OVERLAP: 'El período del extracto se cruza con otro extracto activo de la tarjeta. Anula o reemplaza el existente.',
  STATEMENT_REASON_REQUIRED: 'Escribe el motivo (5 a 500 caracteres).',
  STATEMENT_NOT_RECONCILABLE: 'Este extracto no se puede conciliar (anterior a la apertura, anulado o la tarjeta no está inicializada). Solo se consulta como declarado.',
  RECONCILIATION_CAUSE_INVALID: 'Cada causa necesita un componente y una causa de la lista.',
  CARD_MOVEMENT_INVALID: 'El movimiento no es válido: revisa el tipo, el importe (mayor que cero, máximo 2 decimales), la fecha y el modo de registro.',
  CARD_MOVEMENT_BEFORE_OPENING: 'La fecha del movimiento debe ser posterior a la apertura de la tarjeta.',
  CARD_MOVEMENT_REFUND_REQUIRES_EXPENSE: 'Una devolución exige elegir el gasto de origen. Sin gasto de origen usa «Otro crédito».',
  CARD_REVERSAL_KIND_REQUIRED: 'Una reversión de cargo exige indicar qué tipo de cargo revierte.',
  CARD_EXPENSE_INVALID: 'El gasto elegido no es válido: debe existir, ser un gasto activo de esta tarjeta.',
  CARD_REFUND_BEFORE_EXPENSE: 'La fecha de la devolución no puede ser anterior a la fecha del gasto de origen.',
  ACCOUNT_NOT_INITIALIZED: 'La tarjeta aún no tiene saldo de apertura. Regístralo en Liquidez primero.',
  // 409
  CARD_REFUND_EXCEEDS_EXPENSE: 'La devolución supera lo que queda del gasto de origen (importe efectivo menos devoluciones ya registradas).',
  CARD_CLASSIFICATION_EXCEEDS_EXPENSE: 'La reclasificación supera el importe que queda del gasto (sumando lo que ya clasifican otros movimientos).',
  STATEMENT_NOT_ACTIVE: 'El extracto ya está anulado o fue reemplazado. Actualiza la pantalla.',
  RECORD_REFERENCED_BY_CARD: RECORD_REFERENCED_BY_CARD_MESSAGE,
  TRANSFER_REFERENCED_BY_FUND:
    'No se puede anular este pago porque uno o más retiros de un fondo lo referencian como pago de la tarjeta. Anula primero esos retiros en el fondo y vuelve a intentarlo.',
  TRANSFER_REFERENCED_BY_CARD: TRANSFER_REFERENCED_BY_CARD_MESSAGE,
  PAYMENT_METHOD_LINK_REFERENCED_BY_CARD: LINK_REFERENCED_BY_CARD_MESSAGE,
  IDEMPOTENCY_KEY_REUSED: 'Esta solicitud ya se había enviado con datos distintos. Cierra el formulario, vuelve a abrirlo y repite la operación.',
  IDEMPOTENCY_KEY_INVALID: 'No se pudo identificar la solicitud. Cierra el formulario y vuelve a intentarlo.',
  IDEMPOTENCY_KEY_REQUIRED: 'No se pudo identificar la solicitud. Cierra el formulario y vuelve a intentarlo.',
  // 404
  STATEMENT_NOT_FOUND: 'El extracto no existe. Actualiza la pantalla.',
  CARD_MOVEMENT_NOT_FOUND: 'El movimiento de tarjeta no existe. Actualiza la pantalla.',
  CARD_MOVEMENT_REASON_REQUIRED: 'Escribe el motivo de la anulación (5 a 500 caracteres).',
  RECONCILIATION_INVALID: 'La conciliación no es válida: revisa los importes explicados y las causas.',
  STATEMENT_STATUS_INVALID: 'El estado del filtro no es válido.',
  // aditivos de fondos (se muestran también desde Tarjetas)
  FUND_CARD_ACCOUNT_INVALID: 'La tarjeta elegida para el fondo no es válida: debe ser una tarjeta de crédito activa de la cuenta.',
  FUND_CARD_ACCOUNT_REQUIRED: 'El fondo no está vinculado a una tarjeta de crédito: vincúlalo primero para registrar un retiro que financia el pago de la tarjeta.',
  FUND_TRANSFER_DESTINATION_MISMATCH: 'El destino del pago no es la tarjeta de crédito a la que está vinculado el fondo.',
  FUND_REFERENCE_EXCEEDS_RECORD: 'El retiro supera lo que queda del pago de la tarjeta referenciado, sumando lo que ya cubren otros retiros de fondos.',
  FUND_CARD_ACCOUNT_REFERENCED: 'No puedes cambiar ni quitar la tarjeta del fondo mientras existan retiros activos que referencian un pago de esa tarjeta. Anula primero esos retiros.',
  // cierre de tarjeta legado
  CLOSING_OVERLAPS_STATEMENT: 'El rango del cierre se cruza con un extracto declarado de la tarjeta.'
};

/** Códigos de 403/409/422 que `docs/api/cards-ef11.md` enumera; una prueba exige que todos tengan mensaje. */
export const CARD_DOCUMENTED_ERROR_CODES: readonly string[] = [
  'CARD_ACCOUNT_NOT_ALLOWED',
  'CARD_ACCOUNT_INVALID',
  'CARD_TERMS_INVALID',
  'CARD_TERMS_OVERLAP',
  'CARD_OPENING_COMPOSITION_INVALID',
  'STATEMENT_DATE_INVALID',
  'STATEMENT_AMOUNT_INVALID',
  'STATEMENT_PERIOD_OVERLAP',
  'STATEMENT_REASON_REQUIRED',
  'STATEMENT_NOT_RECONCILABLE',
  'RECONCILIATION_CAUSE_INVALID',
  'CARD_MOVEMENT_INVALID',
  'CARD_MOVEMENT_BEFORE_OPENING',
  'CARD_MOVEMENT_REFUND_REQUIRES_EXPENSE',
  'CARD_REVERSAL_KIND_REQUIRED',
  'CARD_EXPENSE_INVALID',
  'CARD_REFUND_BEFORE_EXPENSE',
  'ACCOUNT_NOT_INITIALIZED',
  'CARD_REFUND_EXCEEDS_EXPENSE',
  'CARD_CLASSIFICATION_EXCEEDS_EXPENSE',
  'STATEMENT_NOT_ACTIVE',
  'RECORD_REFERENCED_BY_CARD',
  'TRANSFER_REFERENCED_BY_FUND',
  'IDEMPOTENCY_KEY_REUSED',
  'FUND_CARD_ACCOUNT_INVALID',
  'FUND_CARD_ACCOUNT_REQUIRED',
  'FUND_TRANSFER_DESTINATION_MISMATCH',
  'FUND_REFERENCE_EXCEEDS_RECORD',
  'FUND_CARD_ACCOUNT_REFERENCED',
  'PAYMENT_METHOD_LINK_REFERENCED_BY_CARD',
  'STATEMENT_PERIOD_OVERLAP'
];

const STATUS_FALLBACKS: Readonly<Record<number, string>> = {
  0: 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
  400: 'Revisa los datos del formulario e inténtalo de nuevo.',
  401: 'Tu sesión expiró. Inicia sesión de nuevo.',
  403: 'No tienes permiso para realizar esta acción.',
  404: 'No se encontró el recurso solicitado. Actualiza la pantalla.',
  409: 'La información cambió o ya existe un registro en conflicto. Actualiza la pantalla e inténtalo de nuevo.',
  422: 'La operación no cumple las reglas del negocio. Revisa los datos.',
  500: 'El servidor tuvo un problema. Inténtalo de nuevo en unos minutos.',
  502: 'El servidor no está disponible por ahora. Inténtalo de nuevo en unos minutos.',
  503: 'El servidor no está disponible por ahora. Inténtalo de nuevo en unos minutos.'
};

export function cardMessage(code: string | null | undefined): string | null {
  return code ? CARD_ERROR_MESSAGES[code] ?? null : null;
}

/** Mensaje en español para un error HTTP: por código; si no, por estado HTTP; si no, el texto genérico. */
export function cardErrorMessage(error: unknown, fallback: string = GENERIC_ERROR_MESSAGE): string {
  if (apiErrorCode(error) === 'PAYMENT_METHOD_LINK_REFERENCED_BY_CARD') {
    return linkReferencedMessage(error);
  }
  const mapped = cardMessage(apiErrorCode(error));

  if (mapped) {
    return mapped;
  }
  const status = (error as { status?: unknown } | null)?.status;

  return typeof status === 'number' ? STATUS_FALLBACKS[status] ?? fallback : fallback;
}

export function isCardNotAllowed(error: unknown): boolean {
  return apiErrorCode(error) === 'CARD_ACCOUNT_NOT_ALLOWED';
}

/** `true` si el error viene de rutas del módulo de tarjetas (para el aviso global del layout). */
export function isCardsPath(path: string | undefined | null): boolean {
  return /\/(card-accounts|cards)(\/|\?|$)/.test(path ?? '');
}

/** Textos de las advertencias (avisos de datos y limitaciones) de tarjetas. Ninguno afirma mora bancaria ni calcula intereses. */
export const CARD_WARNING_TEXTS: Readonly<Record<string, string>> = {
  CARD_TERMS_MISSING: 'No hay condiciones declaradas: no se pueden estimar fechas de corte y pago ni el cupo. Solo se muestran extractos declarados y cifras calculadas.',
  CARD_OPENING_COMPOSITION_MISSING: 'Falta la composición de apertura: el capital de las compras a cuotas podría contarse dos veces. Decláralo para separar capital de cuotas y saldo revolvente.',
  CARD_OPENING_MISMATCH: 'La apertura de la tarjeta en Liquidez debería ser el saldo revolvente de la composición y difiere. No se ajusta nada automáticamente.',
  INSTALLMENT_CAPITAL_EXCEEDS_DECLARED_TOTAL: 'El capital de cuotas supera el total declarado de la apertura: revisa las deudas ligadas a la tarjeta o su medio de pago.',
  INACTIVE_CARD_WITH_BALANCE: 'Tarjeta inactiva con deuda residual: sigue contando en el pasivo, la posición y las obligaciones.',
  STATEMENT_COMPONENTS_INCONSISTENT: 'Los componentes declarados no suman el total del extracto. No se rechaza (manda el banco): revisa si digitaste bien algún componente.',
  STATEMENT_BEFORE_OPENING: 'El extracto empieza antes de la apertura de la tarjeta: es un extracto declarado de solo lectura y no se puede conciliar.',
  STATEMENT_CANCELLED: 'El extracto está anulado.',
  OVER_LIMIT: 'El utilizado estimado supera el cupo declarado.',
  TRANSITION_BILLING_PERIOD: 'Período de transición: cambió el día de corte, por eso este período no dura un mes completo.',
  SHORT_BILLING_PERIOD: 'Período de facturación corto (menos de 20 días).',
  LONG_BILLING_PERIOD: 'Período de facturación largo (más de 35 días).',
  CUT_DATE_DIFFERS_FROM_RULE: 'El corte declarado difiere del que da la regla de condiciones (informativo; prevalece la fecha declarada).',
  UNCLASSIFIED_CARD_CREDIT: 'Crédito de tarjeta sin clasificar: baja la deuda sin ser ingreso ni consumo.',
  CARD_CHARGE_CLASSIFICATION_PENDING: 'Cargo sin clasificar con precisión: se trata como consumo no financiero hasta que lo reclasifiques.',
  ACCOUNT_NOT_INITIALIZED: 'La tarjeta no tiene saldo de apertura: no se puede calcular nada.',
  CLOSING_OVERLAPS_STATEMENT: 'El rango de este cierre se cruza con un extracto declarado. El cierre solo cambia el estado de pago de los gastos: no crea pagos ni modifica la deuda de la tarjeta.',
  UNASSIGNED_MOVEMENTS: 'Hay movimientos sin cuenta financiera asignada.'
};

/** Nunca devuelve el texto en inglés del servidor: solo el mapeo por código. */
export function cardWarningText(warning: { code: string; message?: string | null } | string): string {
  const code = typeof warning === 'string' ? warning : warning.code;

  return CARD_WARNING_TEXTS[code] ?? 'Aviso de datos de la tarjeta.';
}
