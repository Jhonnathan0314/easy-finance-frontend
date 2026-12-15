/**
 * Reserva `key` ANTES de abrir el diálogo y la mantiene mientras el diálogo está abierto. Evita confirmaciones
 * duplicadas en la cola y dobles envíos. Devuelve `true` solo si el usuario confirmó y el contexto capturado
 * sigue siendo válido (`stillValid`); en ese caso la reserva queda activa y quien llama debe liberarla al
 * terminar la petición (`finalize`). Si se cancela, el contexto cambió o ya había una operación en curso con la
 * misma clave, devuelve `false` y no deja reservas colgadas.
 */
export async function confirmGuarded(
  inFlight: Set<string>,
  key: string,
  ask: () => Promise<boolean>,
  stillValid: () => boolean = () => true
): Promise<boolean> {
  if (inFlight.has(key)) {
    return false;
  }

  inFlight.add(key);
  let proceed = false;

  try {
    proceed = (await ask()) && stillValid();
  } finally {
    if (!proceed) {
      inFlight.delete(key);
    }
  }

  return proceed;
}
