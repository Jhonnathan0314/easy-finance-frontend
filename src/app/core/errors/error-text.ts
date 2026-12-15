/**
 * Texto de errores y advertencias del backend para la persona usuaria.
 *
 * Los códigos (`code`) son el contrato estable: cada pantalla traduce los que conoce. Cuando un código no está traducido,
 * el `message` del servidor solo se muestra si ya viene en español; si parece inglés se reemplaza por un texto genérico en
 * español. La advertencia nunca desaparece: el código se conserva visible como referencia.
 */
export const GENERIC_ERROR_TEXT = 'No se pudo completar la operación. Revisa los datos e inténtalo de nuevo; si el problema continúa, consulta con soporte.';

const ENGLISH_WORDS = /\b(the|was|were|must|cannot|can't|already|invalid|exceeds?|required|unable|should|without|from|with|and|of|is|are|not|be|by|has|have|only|could|found|does|did|will|this|that|please)\b/i;

/** Heurística: ¿el texto está en inglés? Los mensajes en español del backend contienen ninguna de estas palabras. */
export function looksEnglish(text: string | null | undefined): boolean {
  return !!text && ENGLISH_WORDS.test(text);
}

/** Mensaje del servidor si está en español; si no, `fallback` (por defecto, el texto genérico). */
export function serverMessageOrGeneric(code: string | null | undefined, message: string | null | undefined, fallback: string = GENERIC_ERROR_TEXT): string {
  void code;
  const text = typeof message === 'string' ? message.trim() : '';

  return text && !looksEnglish(text) ? text : fallback;
}

/** Advertencia sin traducción: se muestra un texto en español y el código como referencia (nunca se oculta). */
export function warningFallback(code: string | null | undefined, message: string | null | undefined, fallback: string): string {
  const text = serverMessageOrGeneric(code, message, '');

  return text || (code ? `${fallback} (código ${code})` : fallback);
}
