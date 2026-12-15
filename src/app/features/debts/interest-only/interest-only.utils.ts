import { formatPercent as formatPercentShared } from '../../../shared/format/format';
import { DatePrecision, DebtResponseDto } from '../../../shared/models';

/** EF-05: una deuda sin `repaymentMode` (backend anterior) es STANDARD. */
export function isInterestOnly(debt: Pick<DebtResponseDto, 'repaymentMode'> | null | undefined): boolean {
  return debt?.repaymentMode === 'INTEREST_ONLY';
}

/**
 * Convierte un PORCENTAJE capturado por el usuario (1 = 1 %) en la FRACCIÓN decimal del contrato (0.01),
 * redondeada half-up a 6 decimales. Opera sobre la representación decimal (sin aritmética binaria de coma flotante).
 */
export function percentToFraction(percent: number | string | null | undefined): number {
  const numeric = typeof percent === 'string' ? Number(percent.replace(',', '.')) : percent;

  if (numeric === null || numeric === undefined || !Number.isFinite(numeric) || numeric <= 0) {
    return 0;
  }

  const text = numeric.toString().includes('e') ? numeric.toFixed(10) : numeric.toString();
  const [integerPart, fractionPart = ''] = text.split('.');
  // 1 % = 0.01 → seis decimales de la fracción equivalen a cuatro decimales del porcentaje.
  let scaled = BigInt(integerPart + fractionPart.padEnd(4, '0').slice(0, 4));

  if (fractionPart.length > 4 && fractionPart.charCodeAt(4) >= 53) {
    scaled += 1n;
  }

  return Number(scaled) / 1_000_000;
}

/** Fracción -> porcentaje numérico (0.01 -> 1) sin ruido de coma flotante. */
export function fractionToPercent(fraction: number | null | undefined): number {
  return Number(((fraction ?? 0) * 100).toFixed(4));
}

/** Formato visible: 0.01 -> «1,00 %»; 0.126825 -> «12,6825 %»; sin dato (null) -> «Sin información»; solo un cero real muestra «0,00 %». */
export function formatPercent(fraction: number | null | undefined): string {
  return formatPercentShared(fraction, { base: 'fraction', fixed2: true });
}

const MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** «2025-12-01» -> «dic 2025» (sin el día, para no sugerir una fecha exacta); null si el texto no es una fecha ISO. */
export function monthYearText(date: string | null | undefined): string | null {
  const match = /^(\d{4})-(\d{2})(?:-\d{2})?/.exec(date ?? '');
  const month = match ? Number(match[2]) : 0;

  return match && month >= 1 && month <= 12 ? `${MONTHS_ES[month - 1]} ${match[1]}` : null;
}

/**
 * Fecha de un movimiento según su precisión (nunca inventa una fecha ni muestra el día de una fecha aproximada):
 * exacta -> día completo; aproximada -> «Aprox. dic 2025» (mes y año); desconocida -> «Fecha desconocida».
 */
export function movementDateText(date: string | null | undefined, precision: DatePrecision | null | undefined): string {
  if (precision === 'UNKNOWN' || (!date && precision !== 'APPROXIMATE')) {
    return 'Fecha desconocida';
  }

  if (precision === 'APPROXIMATE') {
    const approximate = monthYearText(date);

    return approximate ? `Aprox. ${approximate}` : 'Fecha aproximada';
  }

  return date ?? 'Fecha desconocida';
}

export function paymentKindText(kind: string | null | undefined): string {
  switch (kind) {
    case 'INTEREST_ONLY':
      return 'Solo intereses';
    case 'CAPITAL_ONLY':
      return 'Abono a capital';
    case 'MIXED':
      return 'Mixto';
    default:
      return '';
  }
}

export { interestOnlyErrorMessage } from './interest-only-errors';

/** Clave de idempotencia (8–100 caracteres) para un envío de ampliación de capital. */
export function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;

  if (typeof cryptoApi?.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }

  return `ef-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`;
}
