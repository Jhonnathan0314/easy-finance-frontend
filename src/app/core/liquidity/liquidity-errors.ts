import { FOREIGN_ACCOUNT_MESSAGE, GENERIC_ERROR_MESSAGE } from '../../features/debts/interest-only/interest-only-errors';
import { LINK_REFERENCED_BY_CARD_MESSAGE, RECORD_REFERENCED_BY_CARD_MESSAGE, linkReferencedMessage } from '../cards/cards-errors';
import { RECORD_REFERENCED_BY_FUND_MESSAGE, TRANSFER_REFERENCED_BY_FUND_MESSAGE } from '../funds/funds-errors';
import { apiErrorCode } from '../../features/debts/reconciliation/reconciliation-messages';

/** EF-08: textos en español por código estable (`{code,message}`). Nunca se muestra el texto en inglés del servidor. */
export const LIQUIDITY_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  VALIDATION_ERROR: 'Revisa los datos del formulario: hay campos vacíos o con un formato no válido.',
  MALFORMED_JSON: 'La solicitud no se pudo interpretar. Recarga la pantalla e inténtalo de nuevo.',
  UNAUTHORIZED: 'Tu sesión expiró. Inicia sesión de nuevo.',
  ACCOUNT_ADMIN_REQUIRED: 'Solo el administrador de la cuenta puede realizar esta acción.',
  ACCOUNT_NOT_ACTIVE: 'La cuenta no está activa, por eso no admite cambios. Solo puedes consultar la información.',
  ACCOUNT_NOT_FOUND: 'La cuenta no existe o no tienes acceso a ella.',
  FORBIDDEN: 'No tienes permiso para realizar esta acción.',
  // cuentas financieras
  FINANCIAL_ACCOUNT_NOT_FOUND: 'La cuenta financiera no existe o no pertenece a esta cuenta.',
  FINANCIAL_ACCOUNT_NAME_DUPLICATED: 'Ya existe una cuenta financiera activa con ese nombre.',
  FINANCIAL_ACCOUNT_NAME_INVALID: 'El nombre de la cuenta financiera no es válido (obligatorio, hasta 120 caracteres).',
  FINANCIAL_ACCOUNT_KIND_REQUIRED: 'Elige el tipo de cuenta financiera.',
  FINANCIAL_ACCOUNT_OWNER_INVALID: 'El titular debe ser un participante activo de la cuenta.',
  FINANCIAL_ACCOUNT_STATUS_INVALID: 'El estado indicado no es válido.',
  FINANCIAL_ACCOUNT_HAS_BALANCE: 'No puedes inactivar la cuenta financiera porque su saldo no es cero. Mueve el dinero con una transferencia y vuelve a intentarlo.',
  FINANCIAL_ACCOUNT_IN_USE: 'No puedes inactivarla porque tiene medios de pago activos vinculados o movimientos sin conciliar.',
  FINANCIAL_ACCOUNT_INACTIVE: 'La cuenta financiera está inactiva. Reactívala o elige otra.',
  FINANCIAL_ACCOUNT_NOT_INITIALIZED: 'La cuenta financiera aún no tiene saldo de apertura. Regístralo primero.',
  // apertura
  OPENING_BALANCE_DATE_IN_FUTURE: 'La fecha del saldo de apertura no puede ser futura: el saldo se declara al cierre de un día ya terminado.',
  OPENING_BALANCE_COVERS_TRANSFERS:
    'No puedes mover la apertura a esa fecha porque ya existen transferencias posteriores al corte actual que quedarían cubiertas por ella. Anula esas transferencias o elige una fecha anterior.',
  IDEMPOTENCY_KEY_REUSED: 'Esta solicitud ya se había enviado con datos distintos. Cierra el formulario, vuelve a abrirlo y repite la operación.',
  IDEMPOTENCY_KEY_REQUIRED: 'No se pudo identificar la solicitud. Cierra el formulario y vuelve a intentarlo.',
  // vínculos
  PAYMENT_METHOD_NOT_FOUND: 'El medio de pago no existe o no pertenece a esta cuenta.',
  PAYMENT_METHOD_KIND_MISMATCH: 'El tipo del medio de pago no es compatible con la cuenta financiera (efectivo con efectivo; débito y billetera con banco o billetera; crédito con tarjeta).',
  LINK_EFFECTIVE_FROM_BEFORE_OPENING: 'La vigencia del vínculo no puede ser anterior al saldo de apertura de la cuenta.',
  LINK_EFFECTIVE_FROM_NOT_AFTER_CURRENT: 'La vigencia debe ser posterior a la del vínculo actual. Los vínculos nunca reescriben el pasado.',
  LINK_EFFECTIVE_FROM_IN_FUTURE: 'La vigencia del vínculo no puede ser futura.',
  LINK_UNLINK_DATE_NOT_ALLOWED: 'Desvincular solo es posible desde hoy.',
  LINK_OVERLAP: 'El vínculo se superpone con otro vigente. Actualiza la pantalla e inténtalo de nuevo.',
  // saldos y liquidez
  ASOF_IN_FUTURE: 'La fecha de consulta no puede ser futura.',
  ASOF_BEFORE_OPENING: 'La fecha de consulta es anterior al saldo de apertura: no hay saldo calculable.',
  ASOF_AND_PERIOD_EXCLUSIVE: 'Usa una fecha o un período, no ambos.',
  LIQUIDITY_VIEW_INVALID: 'La vista debe ser Familiar o Individual.',
  LIQUIDITY_PARTICIPANT_INVALID: 'El participante elegido no está activo en esta cuenta.',
  PERIOD_YEAR_MONTH_REQUIRED: 'Elige año y mes del período.',
  PERIOD_TYPE_INVALID: 'El tipo de período no es válido.',
  // transferencias
  TRANSFER_NOT_ALLOWED: 'Solo puedes transferir entre cuentas financieras de las que eres titular. Pide al administrador que registre esta transferencia.',
  TRANSFER_SAME_ACCOUNT: 'El origen y el destino deben ser cuentas distintas.',
  TRANSFER_ACCOUNT_INACTIVE: 'Una de las cuentas está inactiva. Elige cuentas activas.',
  TRANSFER_DATE_IN_FUTURE: 'La fecha de la transferencia no puede ser futura.',
  TRANSFER_BEFORE_OPENING: 'La fecha de la transferencia debe ser posterior al saldo de apertura de ambas cuentas.',
  TRANSFER_SOURCE_NOT_LIQUID: 'El origen debe ser una cuenta de efectivo, banco o billetera; no se puede transferir desde una tarjeta de crédito.',
  TRANSFER_ACCOUNT_NOT_INITIALIZED: 'Las dos cuentas necesitan saldo de apertura antes de transferir.',
  TRANSFER_AMOUNT_INVALID: 'El monto debe ser mayor que cero.',
  TRANSFER_NOT_FOUND: 'La transferencia no existe. Actualiza la pantalla.',
  // conciliación
  RECONCILIATION_PREVIEW_STALE: 'Los movimientos cambiaron desde que calculaste la vista previa. Revisa la nueva vista previa y confirma de nuevo.',
  RECONCILIATION_PLAN_HASH_REQUIRED: 'Primero calcula la vista previa de la conciliación.',
  RECONCILIATION_DATE_REQUIRED: 'Indica la fecha de la conciliación.',
  RECONCILIATION_DATE_IN_FUTURE: 'La fecha de la conciliación no puede ser futura.',
  RECONCILIATION_DATE_BEFORE_OPENING: 'La fecha de la conciliación es anterior al saldo de apertura de la cuenta.',
  RECONCILIATION_AMOUNT_INVALID: 'El saldo declarado no es válido (máximo 2 decimales).',
  RECONCILIATION_NOT_FOUND: 'La conciliación no existe. Actualiza la pantalla.',
  RECONCILIATION_NOT_OPEN: 'Solo se pueden explicar conciliaciones con diferencia abierta.',
  RECONCILIATION_ALREADY_EXPLAINED: 'Esta diferencia ya estaba explicada.',
  RECONCILIATION_CANCELLED: 'Esta conciliación está anulada.',
  RECONCILIATION_CAUSE_INVALID: 'Elige una causa válida para la diferencia.',
  RECONCILIATION_NOTE_REQUIRED: 'Escribe una nota que explique la diferencia.',
  // ingresos (cuenta destino)
  INCOME_DESTINATION_NOT_FOUND: 'La cuenta destino no existe en esta cuenta.',
  INCOME_DESTINATION_NOT_LIQUID: 'La cuenta destino debe ser de efectivo, banco o billetera (no una tarjeta de crédito).',
  INCOME_DESTINATION_NOT_ALLOWED: 'No puedes usar esa cuenta como destino: solo puedes elegir cuentas financieras de las que eres titular.',
  INCOME_DESTINATION_INACTIVE: 'La cuenta destino está inactiva. Elige otra.',
  // EF-09: movimientos de dinero de deudas y por cobrar (MEMBER solo con cuentas propias)
  DEBT_FINANCIAL_ACCOUNT_NOT_ALLOWED: FOREIGN_ACCOUNT_MESSAGE,
  RECEIVABLE_FINANCIAL_ACCOUNT_NOT_ALLOWED: FOREIGN_ACCOUNT_MESSAGE,
  // EF-10: las transferencias y gastos referenciados por fondos no se anulan
  TRANSFER_REFERENCED_BY_FUND: TRANSFER_REFERENCED_BY_FUND_MESSAGE,
  RECORD_REFERENCED_BY_FUND: RECORD_REFERENCED_BY_FUND_MESSAGE,
  // EF-11: un gasto referenciado por un movimiento de tarjeta no se edita ni se anula
  RECORD_REFERENCED_BY_CARD: RECORD_REFERENCED_BY_CARD_MESSAGE,
  PAYMENT_METHOD_LINK_REFERENCED_BY_CARD: LINK_REFERENCED_BY_CARD_MESSAGE,
  INCOME_DESTINATION_BEFORE_OPENING: 'La fecha del ingreso debe ser posterior al saldo de apertura de la cuenta destino. Los ingresos anteriores no se reinterpretan.'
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

export function liquidityMessage(code: string | null | undefined): string | null {
  return code ? LIQUIDITY_ERROR_MESSAGES[code] ?? null : null;
}

/** Mensaje en español para un error HTTP: por código; si no, por estado HTTP; si no, el texto genérico. */
export function liquidityErrorMessage(error: unknown, fallback: string = GENERIC_ERROR_MESSAGE): string {
  if (apiErrorCode(error) === 'PAYMENT_METHOD_LINK_REFERENCED_BY_CARD') {
    return linkReferencedMessage(error);
  }
  const mapped = liquidityMessage(apiErrorCode(error));

  if (mapped) {
    return mapped;
  }

  const status = (error as { status?: unknown } | null)?.status;

  return typeof status === 'number' ? STATUS_FALLBACKS[status] ?? fallback : fallback;
}

export function isPreviewStale(error: unknown): boolean {
  return apiErrorCode(error) === 'RECONCILIATION_PREVIEW_STALE';
}

/** `true` si el error viene de rutas del módulo de liquidez (para el aviso global del layout). */
export function isLiquidityPath(path: string | undefined | null): boolean {
  return /\/(financial-accounts|liquidity|transfers)(\/|\?|$)|\/payment-methods\/\d+\/financial-account/.test(path ?? '');
}
