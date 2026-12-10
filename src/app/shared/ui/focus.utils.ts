/** Elemento que tiene el foco ahora (el disparador de un panel que se va a abrir), si es un elemento real. */
export function rememberFocus(): HTMLElement | null {
  const active = typeof document === 'undefined' ? null : document.activeElement;

  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/**
 * Devuelve el foco al disparador tras cerrar un panel. Si el elemento original ya no está en el DOM (p. ej. el botón
 * se sustituyó por el formulario), usa el selector de respaldo. Espera al siguiente ciclo para que el DOM ya esté actualizado.
 */
export function restoreFocus(trigger: HTMLElement | null, fallbackSelector?: string, root: ParentNode = document): void {
  setTimeout(() => {
    const target = trigger?.isConnected ? trigger : fallbackSelector ? root.querySelector<HTMLElement>(fallbackSelector) : null;

    target?.focus();
  });
}
