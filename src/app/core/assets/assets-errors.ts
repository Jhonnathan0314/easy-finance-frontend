import { GENERIC_ERROR_MESSAGE } from '../../features/debts/interest-only/interest-only-errors';
import { apiErrorCode } from '../../features/debts/reconciliation/reconciliation-messages';

/** Mensajes de los bloqueos 409 que Gastos e Ingresos deben traducir. */
export const RECORD_REFERENCED_BY_ASSET_MESSAGE =
  'No se puede editar ni anular este registro porque un activo lo usa (capitalización o venta). Anula primero esa capitalización o venta en Activos y vuelve a intentarlo.';

/** EF-12: textos en español por código estable (`{code,message}`). Nunca se muestra el texto en inglés del servidor. */
export const ASSET_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  VALIDATION_ERROR: 'Revisa los datos del formulario: hay campos vacíos o con un formato no válido.',
  MALFORMED_JSON: 'La solicitud no se pudo interpretar. Recarga la pantalla e inténtalo de nuevo.',
  UNAUTHORIZED: 'Tu sesión expiró. Inicia sesión de nuevo.',
  ACCOUNT_NOT_ACTIVE: 'La cuenta no está activa, por eso no admite cambios. Solo puedes consultar la información.',
  ACCOUNT_NOT_FOUND: 'La cuenta no existe o no tienes acceso a ella.',
  FORBIDDEN: 'No tienes permiso para realizar esta acción.',
  ASSET_OPERATION_NOT_ALLOWED: 'No tienes permiso para esta operación en este activo. Como miembro solo gestionas tus activos individuales.',
  // 404
  ASSET_NOT_FOUND: 'El activo no existe o no tienes acceso a él.',
  ASSET_VALUATION_NOT_FOUND: 'La valoración no existe. Actualiza la pantalla.',
  ASSET_OWNERSHIP_NOT_FOUND: 'La versión de participación no existe. Actualiza la pantalla.',
  ASSET_DEBT_LINK_NOT_FOUND: 'El vínculo con la deuda no existe. Actualiza la pantalla.',
  CAPITALIZATION_NOT_FOUND: 'La capitalización no existe. Actualiza la pantalla.',
  DISPOSAL_NOT_FOUND: 'La venta no existe. Actualiza la pantalla.',
  EXPENSE_NOT_FOUND: 'El gasto no existe en esta cuenta.',
  INCOME_NOT_FOUND: 'El ingreso no existe en esta cuenta.',
  DEBT_NOT_FOUND: 'La deuda no existe en esta cuenta.',
  // 422
  ASSET_KIND_NOT_ALLOWED: 'Ese tipo de activo no está permitido: los instrumentos financieros y las cuentas por cobrar no son activos no financieros.',
  ASSET_NOT_ACTIVE: 'El activo no está activo (vendido o archivado), por eso no admite este cambio.',
  ASSET_OWNERSHIP_NOT_DEFINED: 'Antes de valorar el activo debe existir una participación vigente en esa fecha o antes.',
  ASSET_DEBT_ALREADY_LINKED: 'Esa deuda ya está vinculada a un activo. Anula primero el vínculo anterior.',
  CAPITALIZATION_EXPENSE_NOT_ELIGIBLE: 'Ese gasto no es elegible: debe estar vigente, ser simple o a cuotas y no ser un pago de deuda.',
  CAPITALIZATION_EXCEEDS_RECORD: 'El importe supera lo que queda sin clasificar de ese gasto.',
  CAPITALIZATION_EXPENSE_ALREADY_CLASSIFIED: 'Ese gasto ya está clasificado en otro sentido (por cobrar o movimiento de tarjeta). Anula primero esa clasificación.',
  DISPOSAL_REQUIRES_VALUATION: 'Para registrar la venta el activo necesita una valoración fechada en la fecha de venta o antes.',
  DISPOSAL_PROCEEDS_NOT_FULLY_REFERENCED: 'La venta debe referenciar uno o más ingresos vigentes que respalden lo recibido.',
  DISPOSAL_PERCENT_EXCEEDS_OWNERSHIP: 'El porcentaje vendido supera la participación vigente en la fecha de venta.',
  CASH_REFERENCE_EXCEEDS_RECORD: 'El importe asignado supera lo que queda disponible del ingreso, sumando lo que ya referencian otros registros.',
  ASSET_NAME_INVALID: 'El nombre del activo es obligatorio (hasta 120 caracteres).',
  ASSET_DATE_INVALID: 'La fecha debe ser exacta y no futura.',
  ASSET_VERSION_REQUIRED: 'No se pudo identificar la versión del activo. Actualiza la pantalla.',
  IDEMPOTENCY_KEY_INVALID: 'No se pudo identificar la solicitud. Cierra el formulario y vuelve a intentarlo.',
  ASOF_IN_FUTURE: 'La fecha de consulta no puede ser futura.',
  TO_IN_FUTURE: 'La fecha «hasta» no puede ser futura.',
  // 409
  IDEMPOTENCY_KEY_REUSED: 'Esta solicitud ya se había enviado con datos distintos. Cierra el formulario, vuelve a abrirlo y repite la operación.',
  ASSET_VERSION_CONFLICT: 'Otra persona modificó este activo mientras lo editabas. Recargamos los datos más recientes: revisa y vuelve a aplicar tu cambio.',
  ASSET_VALUATION_DATE_DUPLICATED: 'Ya existe una valoración vigente para ese activo en esa fecha. Anúlala o reemplázala.',
  ASSET_HAS_ACTIVE_DISPOSAL: 'No se puede anular ni reemplazar este registro porque tiene fecha igual o anterior a una venta vigente. Anula primero la venta.',
  RECORD_REFERENCED_BY_ASSET: RECORD_REFERENCED_BY_ASSET_MESSAGE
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

export function assetMessage(code: string | null | undefined): string | null {
  return code ? ASSET_ERROR_MESSAGES[code] ?? null : null;
}

/** Solo el bloqueo 409 por referencias de activos (Gastos e Ingresos). */
export function assetReferenceMessage(code: string | null | undefined): string | null {
  return code === 'RECORD_REFERENCED_BY_ASSET' ? RECORD_REFERENCED_BY_ASSET_MESSAGE : null;
}

export function assetErrorMessage(error: unknown, fallback: string = GENERIC_ERROR_MESSAGE): string {
  const mapped = assetMessage(apiErrorCode(error));
  if (mapped) {
    return mapped;
  }
  const status = (error as { status?: unknown } | null)?.status;

  return typeof status === 'number' ? STATUS_FALLBACKS[status] ?? fallback : fallback;
}

export function isAssetVersionConflict(error: unknown): boolean {
  return apiErrorCode(error) === 'ASSET_VERSION_CONFLICT';
}

/** Rutas de activos y de patrimonio (sus errores se muestran junto a la acción, no en el aviso global). */
export function isAssetsPath(path: string | undefined | null): boolean {
  return /\/(assets|analytics\/net-worth)(\/|\?|$)/.test(path ?? '');
}
