/**
 * Utilidades de fecha centralizadas (EF-07). Todas las fechas de negocio son `YYYY-MM-DD` locales:
 * nunca se usa `toISOString()` para formatear, porque desplaza por UTC.
 */

export const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
] as const;

export const MONTH_SHORT_NAMES = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'
] as const;

export const MONTH_OPTIONS: { value: number; label: string }[] = MONTH_NAMES.map((label, index) => ({
  value: index + 1,
  label
}));

export interface YmdParts {
  year: number;
  month: number;
  day: number;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? `Mes ${month}`;
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Parsea y valida una fecha real (rechaza 2026-02-30). */
export function parseIsoDate(value: string | null | undefined): YmdParts | null {
  if (!value || !ISO_DATE.test(value)) {
    return null;
  }

  const [year, month, day] = value.split('-').map(Number);

  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return null;
  }

  return { year, month, day };
}

/** Fecha local de un `Date` (sin pasar por UTC). */
export function localIsoDate(date: Date = new Date()): string {
  return formatIsoDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export function addDaysIso(value: string, days: number): string {
  const parts = parseIsoDate(value);

  if (!parts) {
    throw new Error(`Fecha inválida: ${value}`);
  }

  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return formatIsoDate(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

/** Diferencia en días (b - a) entre dos fechas ISO. */
export function diffDaysIso(a: string, b: string): number {
  const pa = parseIsoDate(a);
  const pb = parseIsoDate(b);

  if (!pa || !pb) {
    throw new Error(`Fecha inválida: ${a} / ${b}`);
  }

  return Math.round((Date.UTC(pb.year, pb.month - 1, pb.day) - Date.UTC(pa.year, pa.month - 1, pa.day)) / 86400000);
}

export interface DateRange {
  from: string;
  to: string;
}

export function monthDateRange(year: number, month: number): DateRange {
  return {
    from: formatIsoDate(year, month, 1),
    to: formatIsoDate(year, month, daysInMonth(year, month))
  };
}

/** Devuelve la etiqueta si el rango es exactamente un mes calendario. */
export function monthPeriodFromRange(fromValue: string, toValue: string): { year: number; month: number } | null {
  const from = parseIsoDate(fromValue);
  const to = parseIsoDate(toValue);

  if (!from || !to || from.year !== to.year || from.month !== to.month || from.day !== 1) {
    return null;
  }

  return to.day === daysInMonth(from.year, from.month) ? { year: from.year, month: from.month } : null;
}

/** Meses completos entre dos fechas (mismo criterio histórico de validación de 24 meses). */
export function monthsBetweenIso(fromValue: string, toValue: string): number {
  const from = parseIsoDate(fromValue);
  const to = parseIsoDate(toValue);

  if (!from || !to) {
    return 0;
  }

  const months = (to.year - from.year) * 12 + (to.month - from.month);
  return months + (to.day >= from.day ? 0 : -1);
}

/** «15 nov» */
export function formatDayMonth(value: string): string {
  const parts = parseIsoDate(value);
  return parts ? `${parts.day} ${MONTH_SHORT_NAMES[parts.month - 1]}` : value;
}
