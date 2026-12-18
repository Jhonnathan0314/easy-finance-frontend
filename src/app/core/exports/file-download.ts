/** Nombre de archivo del `Content-Disposition` (`filename*` UTF-8 o `filename`); `fallback` si falta o no se puede leer. */
export function filenameFromContentDisposition(header: string | null | undefined, fallback: string): string {
  if (!header) {
    return fallback;
  }
  const encoded = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/i.exec(header);
  if (encoded) {
    try {
      return sanitizeFilename(decodeURIComponent(encoded[1].trim())) || fallback;
    } catch {
      // continúa con `filename`
    }
  }
  const plain = /filename\s*=\s*(?:"([^"]+)"|([^;]+))/i.exec(header);
  const name = plain ? (plain[1] ?? plain[2] ?? '').trim() : '';

  return sanitizeFilename(name) || fallback;
}

function sanitizeFilename(name: string): string {
  return name.replace(/[\\/\u0000-\u001f]/g, '_').trim();
}

/**
 * Descarga un blob con un ancla añadida al DOM (necesario en Firefox/Safari) y revoca la URL con retraso para no cortar
 * descargas grandes.
 */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
