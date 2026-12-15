import { COMMON_ERROR_TEXT } from '../errors/common-messages';
/** EF-07: mensajes por código estable (`ApiErrorResponse.code`); no se muestra el texto en inglés del servidor. */
export const PERIOD_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  PERIOD_CONFIG_INVALID_DAY: 'El día de inicio debe estar entre 1 y 28.',
  BUDGET_PERIOD_TYPE_CONFLICT:
    'Ya existe un presupuesto con esa etiqueta de otro tipo (calendario o ciclo financiero). Elige otra etiqueta o revisa el presupuesto existente.',
  BUDGET_PERIOD_OVERLAP:
    'El rango del presupuesto se solapa con otro presupuesto de la cuenta. Revisa las fechas del período antes de continuar.',
  PERIOD_PREVIEW_STALE:
    'La cuenta cambió desde que viste los efectos (otro movimiento, otra persona o una operación en curso). No se aplicó nada: revisa la vista previa actualizada y confirma de nuevo.',
  PERIOD_UNIFORM_BLOCKED: 'El cambio no se puede aplicar todavía: resuelve los puntos que se indican y vuelve a consultar los efectos.',
  PERIOD_UNIFORM_APPLY_DISABLED: 'Aplicar el ciclo uniforme todavía no está habilitado en este entorno. No se cambió nada.',
  PERIOD_MODEL_UNIFORM: 'Esta cuenta usa un único día de inicio para todo el historial. Cambia el día desde esta pantalla.',
  BUDGET_PERIOD_CLOSED: 'Hay presupuestos cerrados o archivados que cambiarían de ventana: reábrelos o restáuralos antes de continuar.',
  UNIFORM_DEBT_IMPACTS_INCONSISTENT: 'Una deuda a cuotas tiene sus cuotas descuadradas con los presupuestos: hay que revisarla antes de cambiar el ciclo.',
  UNIFORM_DEBT_LABEL_COLLISION: 'Dos cuotas de una misma deuda caerían en el mismo período con el nuevo día: elige otro día o revisa esa deuda.',
  PERIOD_APPLY_PENDING: 'Ya hay una aplicación de esta cuenta en curso o sin confirmar: espera su resultado o pulsa «Reintentar».',
  IDEMPOTENCY_KEY_REUSED: COMMON_ERROR_TEXT.IDEMPOTENCY_KEY_REUSED,
  ACCOUNT_ADMIN_REQUIRED: 'Necesitas rol administrador para cambiar el ciclo financiero.',
  FORBIDDEN: COMMON_ERROR_TEXT.FORBIDDEN,
  ACCOUNT_NOT_ACTIVE: 'La cuenta no está activa, por eso no admite cambios.',
  VALIDATION_ERROR: COMMON_ERROR_TEXT.VALIDATION_ERROR_FORM
};

export function periodErrorMessage(code: string | null | undefined, fallback: string): string {
  return (code && PERIOD_ERROR_MESSAGES[code]) || fallback;
}

export function periodErrorCode(error: unknown): string | null {
  const body = (error as { error?: { code?: unknown } } | null)?.error;
  return typeof body?.code === 'string' ? body.code : null;
}

/**
 * ¿El rechazo es definitivo, es decir, el backend respondió que NO aplicó nada? Solo lo son las respuestas 4xx
 * (salvo 408 y los conflictos de idempotencia «en curso»). Sin respuesta (red, tiempo agotado) o con 5xx el resultado es
 * incierto: el cambio pudo haberse confirmado en el servidor y solo se perdió la respuesta.
 */
export function isDefinitiveRejection(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  const code = periodErrorCode(error);

  if (typeof status !== 'number' || status < 400 || status >= 500 || status === 408) {
    return false;
  }

  return !(code && code.startsWith('IDEMPOTENCY_') && code !== 'IDEMPOTENCY_KEY_REUSED');
}
