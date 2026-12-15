import { COMMON_ERROR_TEXT } from '../errors/common-messages';
/** EF-07: mensajes por código estable (`ApiErrorResponse.code`); no se muestra el texto en inglés del servidor. */
export const PERIOD_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  PERIOD_CONFIG_EFFECTIVE_IN_PAST:
    'La vigencia debe ser un ciclo posterior al ciclo en curso. Elige un mes y año futuros: los períodos cerrados no se pueden cambiar.',
  PERIOD_CONFIG_INVALID_DAY: 'El día de inicio debe estar entre 1 y 28.',
  BUDGET_PERIOD_TYPE_CONFLICT:
    'Ya existe un presupuesto con esa etiqueta de otro tipo (calendario o ciclo financiero). Elige otra etiqueta o revisa el presupuesto existente.',
  BUDGET_PERIOD_OVERLAP:
    'El rango del presupuesto se solapa con otro presupuesto de la cuenta. Revisa las fechas del período antes de continuar.',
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
