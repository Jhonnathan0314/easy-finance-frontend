import { GENERIC_ERROR_MESSAGE } from '../../features/debts/interest-only/interest-only-errors';
import { apiErrorCode } from '../../features/debts/reconciliation/reconciliation-messages';
import { copText } from '../liquidity/liquidity.utils';

/** Mensajes de los bloqueos 409 que otras pantallas (gastos, transferencias) deben traducir. */
export const RECORD_REFERENCED_BY_FUND_MESSAGE =
  'No se puede anular ni reducir este gasto porque un fondo lo usa como respaldo de una utilización. Anula primero la utilización en el fondo y vuelve a intentarlo.';
export const TRANSFER_REFERENCED_BY_FUND_MESSAGE =
  'No se puede anular esta transferencia porque uno o más aportes de un fondo la referencian. Anula primero esos aportes en el fondo y vuelve a intentarlo.';

/** EF-10: textos en español por código estable (`{code,message,details}`). Nunca se muestra el texto en inglés del servidor. */
export const FUND_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  VALIDATION_ERROR: 'Revisa los datos del formulario: hay campos vacíos o con un formato no válido.',
  MALFORMED_JSON: 'La solicitud no se pudo interpretar. Recarga la pantalla e inténtalo de nuevo.',
  UNAUTHORIZED: 'Tu sesión expiró. Inicia sesión de nuevo.',
  ACCOUNT_NOT_ACTIVE: 'La cuenta no está activa, por eso no admite cambios. Solo puedes consultar la información.',
  ACCOUNT_NOT_FOUND: 'La cuenta no existe o no tienes acceso a ella.',
  FORBIDDEN: 'No tienes permiso para realizar esta acción.',
  // 422
  FUND_BALANCE_INSUFFICIENT: 'El saldo del fondo quedaría negativo y un fondo nunca puede tener saldo negativo.',
  FUND_MOVEMENT_DATE_INVALID: 'La fecha del movimiento debe ser una fecha exacta que no sea futura.',
  FUND_MOVEMENT_AMOUNT_INVALID: 'El monto debe ser mayor que cero y tener como máximo 2 decimales.',
  FUND_MOVEMENT_INVALID: 'El movimiento no es válido: revisa el tipo, el modo (virtual o transferido) y las referencias a gasto o transferencia.',
  FUND_NOT_ACTIVE: 'El fondo no está activo. Reábrelo (o renuévalo) para registrar movimientos.',
  FUND_HELD_ACCOUNT_REQUIRED: 'Un aporte transferido requiere que el fondo tenga una cuenta financiera donde se guarda el dinero.',
  FUND_HELD_ACCOUNT_INVALID: 'La cuenta financiera del fondo no es válida: debe ser una cuenta activa de efectivo, banco o billetera.',
  FUND_HELD_ACCOUNT_OWNER_MISMATCH: 'La cuenta financiera elegida no corresponde al titular del fondo individual.',
  FUND_TRANSFER_DESTINATION_MISMATCH: 'El destino de la transferencia no es la cuenta financiera donde el fondo guarda el dinero.',
  FUND_REFERENCE_EXCEEDS_RECORD: 'El importe supera lo que queda disponible del gasto o de la transferencia referenciada, sumando lo que ya cubren otros movimientos de fondos.',
  FUND_REFERENCE_RECORD_UNAVAILABLE: 'El gasto o la transferencia referenciada no existe en esta cuenta o ya no está activa.',
  FUND_CARD_ACCOUNT_INVALID: 'La tarjeta elegida para el fondo no es válida: debe ser una tarjeta de crédito activa de la cuenta.',
  FUND_CARD_ACCOUNT_REQUIRED: 'El fondo no está vinculado a una tarjeta de crédito: vincúlalo primero para registrar un retiro que financia el pago de la tarjeta.',
  FUND_OPENING_EXISTS: 'El fondo ya tiene un saldo inicial declarado. Solo se admite uno por fondo; anúlalo o reemplázalo.',
  FUND_TARGET_INVALID: 'El objetivo no es válido: revisa el monto, la fecha (RECURRING exige monto esperado, meses y fecha) y la precisión.',
  FUND_OWNER_INVALID: 'El titular debe ser un participante activo de la cuenta (obligatorio en fondos individuales, ausente en familiares).',
  FUND_PARTICIPANT_INVALID: 'El participante del movimiento debe estar activo en la cuenta.',
  FUND_BALANCE_NOT_ZERO: 'Solo se puede archivar un fondo con saldo cero. Retira o utiliza el saldo restante, o ciérralo si solo quieres liberar la reserva.',
  FUND_CLOSE_REQUIRES_CONFIRMATION: 'Este fondo tiene saldo. Para cerrarlo confirma que el dinero dejará de estar reservado e indica el motivo.',
  FUND_STATE_INVALID: 'Esa acción no es posible en el estado actual del fondo. Actualiza la pantalla.',
  FUND_NAME_INVALID: 'El nombre del fondo es obligatorio (hasta 120 caracteres).',
  FUND_CANCEL_REASON_REQUIRED: 'Escribe el motivo de la anulación (5 a 500 caracteres).',
  FUND_VERSION_REQUIRED: 'No se pudo identificar la versión del fondo. Actualiza la pantalla.',
  IDEMPOTENCY_KEY_INVALID: 'No se pudo identificar la solicitud. Cierra el formulario y vuelve a intentarlo.',
  ASOF_IN_FUTURE: 'La fecha de consulta no puede ser futura.',
  PERIOD_TYPE_INVALID: 'El tipo de período no es válido.',
  // 403
  FUND_OPERATION_NOT_ALLOWED: 'No tienes permiso para esta operación en este fondo. Como miembro operas tus fondos individuales y, en los familiares, solo puedes aportar y anular o reemplazar tus propios aportes.',
  FUND_FINANCIAL_ACCOUNT_NOT_ALLOWED: 'La cuenta financiera del fondo (o de la transferencia) no es tuya: solo su titular o el administrador pueden operarla.',
  // 404
  FUND_NOT_FOUND: 'El fondo no existe o no tienes acceso a él.',
  FUND_MOVEMENT_NOT_FOUND: 'El movimiento no existe. Actualiza la pantalla.',
  EXPENSE_NOT_FOUND: 'El gasto no existe en esta cuenta.',
  // 409
  IDEMPOTENCY_KEY_REUSED: 'Esta solicitud ya se había enviado con datos distintos. Cierra el formulario, vuelve a abrirlo y repite la operación.',
  FUND_NAME_EXISTS: 'Ya existe un fondo con ese nombre. Elige otro.',
  FUND_VERSION_CONFLICT: 'Otra persona modificó este fondo mientras lo editabas. Recargamos los datos más recientes: revisa y vuelve a aplicar tu cambio.',
  FUND_MOVEMENT_NOT_ACTIVE: 'El movimiento ya está anulado o fue reemplazado. Actualiza la pantalla.',
  RECORD_REFERENCED_BY_FUND: RECORD_REFERENCED_BY_FUND_MESSAGE,
  TRANSFER_REFERENCED_BY_FUND: TRANSFER_REFERENCED_BY_FUND_MESSAGE,
  FUND_CARD_ACCOUNT_REFERENCED: 'No puedes cambiar ni quitar la tarjeta del fondo mientras existan retiros activos que referencian un pago de esa tarjeta. Anula primero esos retiros.',
  RECORD_REFERENCED_BY_CARD:
    'No se puede editar ni anular este gasto porque un movimiento de tarjeta lo referencia. Anula primero ese movimiento en Tarjetas.'
};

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

/** Solo los bloqueos 409 por referencias de fondos (otras pantallas: gastos, transferencias). */
export function fundReferenceMessage(code: string | null | undefined): string | null {
  return code === 'RECORD_REFERENCED_BY_FUND' ? RECORD_REFERENCED_BY_FUND_MESSAGE : code === 'TRANSFER_REFERENCED_BY_FUND' ? TRANSFER_REFERENCED_BY_FUND_MESSAGE : null;
}

export function fundMessage(code: string | null | undefined): string | null {
  return code ? FUND_ERROR_MESSAGES[code] ?? null : null;
}

/** `details` del error: el backend envía `[{field, message}]` (también se acepta un objeto plano). */
export function fundErrorDetails(error: unknown): Record<string, string> {
  const details = (error as { error?: { details?: unknown } } | null)?.error?.details;
  const result: Record<string, string> = {};

  if (Array.isArray(details)) {
    for (const item of details as Array<{ field?: unknown; message?: unknown }>) {
      if (typeof item?.field === 'string' && item.message != null) {
        result[item.field] = String(item.message);
      }
    }
  } else if (details && typeof details === 'object') {
    for (const [key, value] of Object.entries(details as Record<string, unknown>)) {
      if (value != null) {
        result[key] = String(value);
      }
    }
  }

  return result;
}

function money(value: string | undefined): string | null {
  const number = value === undefined ? NaN : Number(value);

  return Number.isFinite(number) ? copText(number) : null;
}

/** Saldo negativo en lenguaje claro: desde qué fecha, cuánto quedaría ese día y el saldo final. */
export function negativeBalanceMessage(error: unknown): string {
  const details = fundErrorDetails(error);
  const date = details['firstNegativeDate'];
  const resulting = money(details['resultingBalance']);
  const final = money(details['finalBalance']);
  const parts = [FUND_ERROR_MESSAGES['FUND_BALANCE_INSUFFICIENT']];

  if (date) {
    parts.push(`Desde el ${date} el fondo no alcanzaría${resulting ? ` (ese día quedaría en ${resulting})` : ''}.`);
  }
  if (final) {
    parts.push(`El saldo final del fondo quedaría en ${final}.`);
  }
  parts.push('Registra primero un aporte anterior, reduce el importe o elige otra fecha. Esto también aplica al anular un aporte o reemplazar un movimiento: si el aporte ya se utilizó o retiró, no se puede anular ni reemplazar.');

  return parts.join(' ');
}

/** Mensaje en español: por código (con detalle para saldo negativo); si no, por estado HTTP; si no, el texto genérico. */
export function fundErrorMessage(error: unknown, fallback: string = GENERIC_ERROR_MESSAGE): string {
  const code = apiErrorCode(error);

  if (code === 'FUND_BALANCE_INSUFFICIENT') {
    return negativeBalanceMessage(error);
  }
  const mapped = fundMessage(code);
  if (mapped) {
    return mapped;
  }
  const status = (error as { status?: unknown } | null)?.status;

  return typeof status === 'number' ? STATUS_FALLBACKS[status] ?? fallback : fallback;
}

export function isCloseRequiresConfirmation(error: unknown): boolean {
  return apiErrorCode(error) === 'FUND_CLOSE_REQUIRES_CONFIRMATION';
}

export function isFundVersionConflict(error: unknown): boolean {
  return apiErrorCode(error) === 'FUND_VERSION_CONFLICT';
}

export function isFundsPath(path: string | undefined | null): boolean {
  return /\/(funds|fund-coverage)(\/|\?|$)/.test(path ?? '');
}

/** Textos de las advertencias de datos de fondos. */
export const FUND_WARNING_TEXTS: Readonly<Record<string, string>> = {
  RESERVE_RELEASED_BY_CLOSE:
    'Fondo cerrado con saldo: su dinero dejó de estar reservado y cuenta como libre. El saldo y los movimientos se conservan; si reabres el fondo, la reserva se restaura.',
  OVER_RESERVED:
    'Sobre-reserva: lo reservado en fondos supera el dinero líquido. No se bloquea ni se ajusta nada; puede que parte del dinero se haya gastado sin pasar por el fondo.',
  FUND_REFERENCE_EXCEEDS_RECORD: 'Las utilizaciones o aportes que referencian un gasto o una transferencia suman más que el importe del registro. Los datos no se modificaron; revísalos.',
  FUND_REFERENCE_RECORD_UNAVAILABLE: 'Un movimiento del fondo referencia un gasto o una transferencia que ya no está activa. Los datos no se modificaron; revísalos.'
};

export function fundWarningText(warning: { code: string; message?: string | null; details?: Record<string, unknown> | null }): string {
  const base = FUND_WARNING_TEXTS[warning.code] ?? 'Aviso de datos del fondo.';
  const details = warning.details ?? null;

  if (warning.code === 'RESERVE_RELEASED_BY_CLOSE' && details) {
    const name = typeof details['fundName'] === 'string' ? details['fundName'] : null;
    const balance = Number(details['balance']);
    const prefix = name ? `«${name}»: ` : '';

    return `${prefix}${base}${Number.isFinite(balance) ? ` Saldo liberado: ${copText(balance)}.` : ''}`;
  }

  if (warning.code === 'OVER_RESERVED' && details) {
    const free = typeof details['free'] === 'number' ? details['free'] : null;
    const scope = details['scope'];
    const where = scope === 'ACCOUNT' ? ' en una cuenta financiera' : '';

    return free !== null ? `${base} Exceso${where}: ${copText(Math.abs(free))}.` : base;
  }

  return base;
}
