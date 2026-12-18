import { serverMessageOrGeneric } from '../errors/error-text';

/** Única tabla código → mensaje en español para importaciones (errores HTTP, locales y de fila). */
export const IMPORT_ERROR_TEXT: Record<string, string> = {
  IMPORT_HAS_INVALID_ROWS: 'El archivo tiene filas con errores y no se importó nada (la importación es atómica). Corrígelas y vuelve a cargarlo, o marca «Omitir las filas con errores».',
  IMPORT_CONFIRMATION_FAILED: 'No se pudo confirmar la importación y no se importó ninguna fila. Corrige el archivo y vuelve a cargarlo.',
  IMPORT_POSSIBLE_DUPLICATES_NOT_ACCEPTED: 'Hay filas que podrían estar duplicadas. Confirma que entiendes el riesgo para continuar.',
  IMPORT_FILE_ALREADY_IMPORTED: 'Este mismo archivo ya fue importado antes. No se puede importar de nuevo.',
  IMPORT_FILE_INVALID_TYPE: 'El archivo no es válido. Debe ser un Excel con extensión .xlsx.',
  IMPORT_FILE_TOO_LARGE: 'El archivo supera el tamaño máximo permitido (5 MB).',
  IMPORT_FILE_TEMPLATE_INVALID: 'El archivo no corresponde a la plantilla. Descarga la plantilla actual, diligénciala y vuelve a cargarla.',
  IMPORT_TEMPLATE_INVALID: 'El archivo no corresponde a la plantilla. Descarga la plantilla actual, diligénciala y vuelve a cargarla.',
  IMPORT_EMPTY_FILE: 'El archivo no tiene filas para importar.',
  IMPORT_FILE_CORRUPT: 'El archivo está dañado o no es un Excel (.xlsx) válido.',
  IMPORT_FILE_TOO_LARGE_UNCOMPRESSED: 'El archivo, una vez descomprimido, supera el tamaño máximo permitido.',
  IMPORT_NO_VALID_ROWS: 'El archivo no tiene filas válidas para importar.',
  IMPORT_ROW_LIMIT_EXCEEDED: 'El archivo supera el máximo de filas permitido.',
  IMPORT_TYPE_NOT_FOUND: 'Tipo de importación no reconocido.',
  IMPORT_FILE_EMPTY: 'El archivo no tiene filas para importar.',
  IMPORT_TOO_MANY_ROWS: 'El archivo supera el máximo de filas permitido.',
  IMPORT_BATCH_NOT_FOUND: 'La previsualización ya no existe. Carga el archivo de nuevo.',
  IMPORT_BATCH_EXPIRED: 'La previsualización venció. Carga el archivo de nuevo.',
  IMPORT_BATCH_ALREADY_CONFIRMED: 'Esta importación ya fue confirmada.',
  IMPORT_FILE_REQUIRED: 'Selecciona un archivo .xlsx para continuar.',
  IMPORT_NOT_CONFIRMABLE: 'Esta previsualización no se puede confirmar. Carga el archivo de nuevo.',
  IMPORT_CONFIRM_IN_PROGRESS: 'La confirmación ya está en curso.',
  IMPORT_FILE_CLIENT_INVALID_TYPE: 'El archivo debe ser un Excel con extensión .xlsx.',
  ACCOUNT_NOT_ACTIVE: 'La cuenta no está activa, por eso no admite importaciones.',
  FORBIDDEN: 'No tienes permiso para realizar esta importación. Esta opción requiere ser administrador de la cuenta.',
  ACCESS_DENIED: 'No tienes permiso para realizar esta importación.',
  UNAUTHORIZED: 'Tu sesión expiró. Inicia sesión de nuevo.',
  IDEMPOTENCY_KEY_REUSED: 'Esta confirmación ya se había enviado con otras opciones. Carga el archivo de nuevo.',
  IDEMPOTENCY_KEY_REQUIRED: 'No se pudo identificar la confirmación. Inténtalo de nuevo.',
  IDEMPOTENCY_KEY_INVALID: 'No se pudo identificar la confirmación. Inténtalo de nuevo.',
  HTTP_ERROR: 'No fue posible completar la importación. Inténtalo de nuevo.',
  UNKNOWN_ERROR: 'No fue posible completar la importación. Inténtalo de nuevo.'
};

const BY_STATUS: Record<number, string> = {
  0: 'No hay conexión con el servidor. Verifica tu conexión e inténtalo de nuevo.',
  403: IMPORT_ERROR_TEXT['FORBIDDEN'],
  413: IMPORT_ERROR_TEXT['IMPORT_FILE_TOO_LARGE'],
  429: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.'
};

export interface ImportErrorInfo {
  code: string;
  message: string;
  /** Número de fila del archivo al que se refiere el error (p. ej. IMPORT_CONFIRMATION_FAILED), si el servidor lo informa. */
  row?: number;
}

/** Traduce un error HTTP/local a `{code, message}` en español. */
export function toImportError(error: unknown): ImportErrorInfo {
  const http = (error && typeof error === 'object' ? error : {}) as { status?: number; error?: unknown; code?: unknown; message?: unknown };
  const body = (http.error && typeof http.error === 'object' ? http.error : http) as { code?: unknown; message?: unknown };
  const code = typeof body.code === 'string' ? body.code : 'UNKNOWN_ERROR';
  const known = IMPORT_ERROR_TEXT[code];
  const row = rowOf(body);

  if (code === 'IMPORT_CONFIRMATION_FAILED' && known) {
    // El servidor indica la fila y el motivo dentro del mensaje: se conserva junto al texto fijo.
    const detail = typeof body.message === 'string' ? body.message.trim() : '';
    const message = detail ? `${known} Detalle: ${detail}` : known;
    return row ? { code, message, row } : { code, message };
  }
  if (known && code !== 'HTTP_ERROR' && code !== 'UNKNOWN_ERROR') {
    return row ? { code, message: known, row } : { code, message: known };
  }
  const byStatus = http.status !== undefined ? BY_STATUS[http.status] : undefined;
  if (byStatus) {
    return { code, message: byStatus };
  }
  const fallback = IMPORT_ERROR_TEXT['UNKNOWN_ERROR'];
  return { code, message: known ?? serverMessageOrGeneric(code, typeof body.message === 'string' ? body.message : '', fallback) };
}

function rowOf(body: { code?: unknown; message?: unknown }): number | undefined {
  const source = body as { row?: unknown; rowNumber?: unknown; details?: { row?: unknown; rowNumber?: unknown } | null };
  const value = source.row ?? source.rowNumber ?? source.details?.row ?? source.details?.rowNumber;
  return typeof value === 'number' && value > 0 ? value : undefined;
}

/** Motivo de un error o advertencia de fila: tabla primero, luego el mensaje del servidor si está en español. */
export function rowIssueText(code: string, message: string | null | undefined, fallback = 'Valor no válido.'): string {
  // El backend ya antepone «Fila N:»; la interfaz muestra la fila en su propia columna.
  const clean = typeof message === 'string' ? message.replace(/^Fila\s+\d+:\s*/i, '') : message;
  return IMPORT_ERROR_TEXT[code] ?? serverMessageOrGeneric(code, clean, fallback);
}
