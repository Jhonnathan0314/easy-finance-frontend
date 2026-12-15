/**
 * Formatos de presentación únicos de Easy Finance. Solo transforman el texto mostrado: nunca redondean ni alteran el valor
 * que viaja al backend, y no hacen ningún cálculo financiero.
 *
 * Tres significados distintos para «no hay un número que mostrar»:
 *  - cero real           → se formatea como cualquier cifra («$ 0»).
 *  - sin dato (null)     → «Sin información»: el dato existe en el modelo pero no se conoce o no se informó.
 *  - no aplica           → «No aplica»: el concepto no corresponde a este registro (se indica explícitamente con `NOT_APPLICABLE`).
 */

export const UNKNOWN_TEXT = 'Sin información';
export const NOT_APPLICABLE_TEXT = 'No aplica';

/** Marca explícita de «el concepto no aplica a este registro» (distinta de `null`, que significa «sin información»). */
export const NOT_APPLICABLE = Symbol('NOT_APPLICABLE');
export type NotApplicable = typeof NOT_APPLICABLE;
export type Maybe<T> = T | null | undefined | NotApplicable;

const LOCALE = 'es-CO';
const TIME_ZONE = 'America/Bogota';

function placeholder(value: unknown): string | null {
  if (value === NOT_APPLICABLE) {
    return NOT_APPLICABLE_TEXT;
  }

  return value === null || value === undefined || (typeof value === 'number' && !Number.isFinite(value)) ? UNKNOWN_TEXT : null;
}

export interface MoneyOptions {
  /**
   * `auto` (por defecto): sin decimales si el importe es entero y 2 decimales si no lo es, de modo que nunca se oculte un
   * centavo. Un número entero de pesos se ve igual que en las pantallas originales («$ 1.234.568»).
   * `2`: siempre 2 decimales (conciliaciones, saldos y movimientos de tarjetas, fondos y liquidez).
   */
  fractionDigits?: 'auto' | 2;
}

const money0 = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const money2 = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'COP', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Un importe es «entero» si no pierde nada al mostrarlo sin decimales (tolera el ruido binario de coma flotante). */
function isWholeAmount(value: number): boolean {
  return Math.abs(value - Math.round(value)) < 0.005;
}

export function formatMoney(value: Maybe<number>, options: MoneyOptions = {}): string {
  const special = placeholder(value);
  if (special) {
    return special;
  }

  const amount = value as number;
  return (options.fractionDigits === 2 || !isWholeAmount(amount) ? money2 : money0).format(amount);
}

/** Texto entre 0 y 4 decimales para porcentajes: 12,6825 %, 1 %, 0 %. */
const percentFormat = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: 4 });
const percentFixed2 = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 4 });

/** `points`: el valor ya viene en puntos porcentuales (12,5). `fraction`: viene como fracción (0,125). */
export function formatPercent(value: Maybe<number>, options: { base?: 'points' | 'fraction'; fixed2?: boolean } = {}): string {
  const special = placeholder(value);
  if (special) {
    return special;
  }

  const points = options.base === 'fraction' ? Number(((value as number) * 100).toFixed(6)) : (value as number);
  return `${(options.fixed2 ? percentFixed2 : percentFormat).format(points)} %`;
}

const quantityFormats = new Map<number, Intl.NumberFormat>();

/** Cantidad no monetaria (unidades, cuotas, filas): separador de miles y hasta `maxDecimals` decimales. */
export function formatQuantity(value: Maybe<number>, maxDecimals = 0): string {
  const special = placeholder(value);
  if (special) {
    return special;
  }

  let format = quantityFormats.get(maxDecimals);
  if (!format) {
    format = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: maxDecimals });
    quantityFormats.set(maxDecimals, format);
  }
  return format.format(value as number);
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00:00(?:\.0+)?(?:Z|[+-]00:?00)?$)/;

/**
 * Fecha de calendario (sin hora) como dd/MM/aaaa. Se arma desde el texto `aaaa-mm-dd` sin pasar por `Date`,
 * así que una zona horaria nunca la corre un día. Un texto que no es fecha se devuelve tal cual.
 */
export function formatDate(value: Maybe<string>): string {
  const special = placeholder(value);
  if (special) {
    return special;
  }

  const match = ISO_DATE.exec(String(value));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : String(value);
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «2026-12-01» → «diciembre de 2026» (para fechas aproximadas o períodos mensuales). */
export function formatMonthYear(value: Maybe<string>): string {
  const special = placeholder(value);
  if (special) {
    return special;
  }

  const match = /^(\d{4})-(\d{2})/.exec(String(value));
  const month = match ? Number(match[2]) : 0;
  return match && month >= 1 && month <= 12 ? `${MONTHS[month - 1]} de ${match[1]}` : String(value);
}

const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
});

/** Instante (con zona horaria) en hora de Colombia: dd/MM/aaaa HH:mm. */
export function formatDateTime(value: Maybe<string | Date>): string {
  const special = placeholder(value);
  if (special) {
    return special;
  }

  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  const parts = Object.fromEntries(dateTimeFormat.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts['day']}/${parts['month']}/${parts['year']} ${parts['hour'] === '24' ? '00' : parts['hour']}:${parts['minute']}`;
}

/** Fecha (dd/MM/aaaa) en hora de Colombia de un instante con zona horaria. */
export function formatInstantDate(value: Maybe<string | Date>): string {
  const text = formatDateTime(value);
  return /^\d{2}\/\d{2}\/\d{4} /.test(text) ? text.slice(0, 10) : text;
}

/** Texto libre opcional: vacío o solo espacios cuenta como «sin información». */
export function formatText(value: Maybe<string>): string {
  const special = placeholder(value);
  if (special) {
    return special;
  }

  return String(value).trim() === '' ? UNKNOWN_TEXT : String(value);
}
