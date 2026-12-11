import { PeriodLabel, PeriodSelection, PeriodType, ResolvedPeriod } from '../../shared/models';
import {
  MONTH_NAMES,
  addDaysIso,
  daysInMonth,
  diffDaysIso,
  formatDayMonth,
  formatIsoDate,
  parseIsoDate
} from './period-dates';

/**
 * Resolver de períodos puro (Anexo A.2), sin reloj ni acceso a red.
 *
 * - `S(L)`: día de inicio vigente para la etiqueta L=(Y,M); 1 si no hay vigencia.
 * - `inicio(L) = S==1 ? (Y,M,1) : (Y,M-1,S)`; inicio inclusivo.
 * - `fin(L) = inicio(L+1) - 1`, con `inicio(L+1)` según la vigencia de L+1.
 * - `RETROSPECTIVE_CYCLE` usa un S constante para todas las etiquetas.
 *
 * Para presupuestos y analíticas operativas el backend es la fuente de verdad; este resolver
 * sirve para presentación, previsualización y para calcular rangos de forma síncrona con las
 * mismas reglas.
 */

export interface CycleConfigEntry {
  cycleStartDay: number;
  effectiveYear: number;
  effectiveMonth: number;
}

export const MIN_CYCLE_START_DAY = 1;
export const MAX_CYCLE_START_DAY = 28;

export function isValidCycleStartDay(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= MIN_CYCLE_START_DAY && (value as number) <= MAX_CYCLE_START_DAY;
}

export function labelIndex(label: PeriodLabel): number {
  return label.year * 12 + (label.month - 1);
}

export function labelFromIndex(index: number): PeriodLabel {
  return { year: Math.floor(index / 12), month: (((index % 12) + 12) % 12) + 1 };
}

export function addMonthsToLabel(label: PeriodLabel, months: number): PeriodLabel {
  return labelFromIndex(labelIndex(label) + months);
}

export function nextLabel(label: PeriodLabel): PeriodLabel {
  return addMonthsToLabel(label, 1);
}

export function previousLabel(label: PeriodLabel): PeriodLabel {
  return addMonthsToLabel(label, -1);
}

export function sameLabel(a: PeriodLabel | null | undefined, b: PeriodLabel | null | undefined): boolean {
  return Boolean(a && b && a.year === b.year && a.month === b.month);
}

/** Ordena por etiqueta efectiva y, ante duplicados, la última entrada gana. */
export function normalizeConfigs(configs: readonly CycleConfigEntry[]): CycleConfigEntry[] {
  const byEffective = new Map<number, CycleConfigEntry>();

  for (const config of configs) {
    if (isValidCycleStartDay(config.cycleStartDay)) {
      byEffective.set(labelIndex({ year: config.effectiveYear, month: config.effectiveMonth }), config);
    }
  }

  return Array.from(byEffective.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, config]) => config);
}

/** S(L): última vigencia con etiqueta efectiva <= L; 1 si no hay ninguna. */
export function startDayFor(label: PeriodLabel, configs: readonly CycleConfigEntry[]): number {
  const index = labelIndex(label);
  let day = 1;
  let bestEffective = Number.NEGATIVE_INFINITY;

  for (const config of configs) {
    const effective = labelIndex({ year: config.effectiveYear, month: config.effectiveMonth });

    if (effective <= index && effective >= bestEffective) {
      bestEffective = effective;
      day = config.cycleStartDay;
    }
  }

  return day;
}

export function cycleStartDate(label: PeriodLabel, startDay: number): string {
  if (startDay <= 1) {
    return formatIsoDate(label.year, label.month, 1);
  }

  const previous = previousLabel(label);
  return formatIsoDate(previous.year, previous.month, startDay);
}

function buildPeriod(
  label: PeriodLabel,
  startDay: number,
  nextStartDay: number,
  periodType: PeriodType
): ResolvedPeriod {
  const start = cycleStartDate(label, startDay);
  const end = addDaysIso(cycleStartDate(nextLabel(label), nextStartDay), -1);

  return {
    year: label.year,
    month: label.month,
    start,
    end,
    days: diffDaysIso(start, end) + 1,
    periodType,
    transition: startDay !== nextStartDay
  };
}

/** Mes calendario de la etiqueta. */
export function resolveCalendarPeriod(label: PeriodLabel): ResolvedPeriod {
  return buildPeriod(label, 1, 1, 'CALENDAR_MONTH');
}

/** Ciclo operativo según las vigencias de la cuenta. */
export function resolveOperativePeriod(label: PeriodLabel, configs: readonly CycleConfigEntry[]): ResolvedPeriod {
  const startDay = startDayFor(label, configs);
  const nextStartDay = startDayFor(nextLabel(label), configs);
  const periodType: PeriodType = startDay === 1 && nextStartDay === 1 ? 'CALENDAR_MONTH' : 'FINANCIAL_CYCLE';

  return buildPeriod(label, startDay, nextStartDay, periodType);
}

/** Consulta retrospectiva (solo lectura) con S uniforme. */
export function resolveRetrospectivePeriod(label: PeriodLabel, startDay: number): ResolvedPeriod {
  return buildPeriod(label, startDay, startDay, 'RETROSPECTIVE_CYCLE');
}

export function resolveSelectionPeriod(
  selection: Pick<PeriodSelection, 'periodType' | 'year' | 'month' | 'cycleStartDay'>,
  configs: readonly CycleConfigEntry[]
): ResolvedPeriod | null {
  if (!selection.year || !selection.month) {
    return null;
  }

  const label = { year: selection.year, month: selection.month };

  switch (selection.periodType) {
    case 'RETROSPECTIVE_CYCLE':
      return resolveRetrospectivePeriod(label, selection.cycleStartDay);
    case 'FINANCIAL_CYCLE':
      return resolveOperativePeriod(label, configs);
    default:
      return resolveCalendarPeriod(label);
  }
}

/** Inversa: etiqueta cuyo rango contiene la fecha (null si la fecha es inválida). */
export function labelForDate(
  date: string,
  resolve: (label: PeriodLabel) => ResolvedPeriod
): PeriodLabel | null {
  const parts = parseIsoDate(date);

  if (!parts) {
    return null;
  }

  const base: PeriodLabel = { year: parts.year, month: parts.month };

  for (const offset of [1, 0, -1, 2, -2]) {
    const label = addMonthsToLabel(base, offset);
    const period = resolve(label);

    if (period.start <= date && date <= period.end) {
      return label;
    }
  }

  return null;
}

export function labelForDateOperative(date: string, configs: readonly CycleConfigEntry[]): PeriodLabel | null {
  return labelForDate(date, (label) => resolveOperativePeriod(label, configs));
}

export function labelForDateRetrospective(date: string, startDay: number): PeriodLabel | null {
  return labelForDate(date, (label) => resolveRetrospectivePeriod(label, startDay));
}

/** Lista `count` períodos consecutivos a partir de `from`. */
export function listPeriods(
  from: PeriodLabel,
  count: number,
  resolve: (label: PeriodLabel) => ResolvedPeriod
): ResolvedPeriod[] {
  return Array.from({ length: Math.max(0, count) }, (_, index) => resolve(addMonthsToLabel(from, index)));
}

/** Rango que cubre varios períodos consecutivos terminando en `last`. */
export function spanLastPeriods(
  last: PeriodLabel,
  count: number,
  resolve: (label: PeriodLabel) => ResolvedPeriod
): { from: string; to: string } {
  const first = resolve(addMonthsToLabel(last, -(Math.max(1, count) - 1)));
  const end = resolve(last);

  return { from: first.start, to: end.end };
}

/** ¿El rango from/to coincide exactamente con un período resuelto de ese tipo? */
export function periodFromRange(
  from: string,
  to: string,
  resolve: (label: PeriodLabel) => ResolvedPeriod
): ResolvedPeriod | null {
  const label = labelForDate(to, resolve);

  if (!label) {
    return null;
  }

  const period = resolve(label);
  return period.start === from && period.end === to ? period : null;
}

export function isNaturalCalendarMonth(period: ResolvedPeriod): boolean {
  return period.start === formatIsoDate(period.year, period.month, 1) &&
    period.end === formatIsoDate(period.year, period.month, daysInMonth(period.year, period.month));
}

export function formatPeriodRange(period: Pick<ResolvedPeriod, 'start' | 'end'>): string {
  return `${formatDayMonth(period.start)} – ${formatDayMonth(period.end)}`;
}

/** «Diciembre 2026 (15 nov – 14 dic)»; en mes calendario natural no repite el rango. */
export function formatPeriodLabel(period: ResolvedPeriod, options: { alwaysRange?: boolean } = {}): string {
  const base = `${MONTH_NAMES[period.month - 1]} ${period.year}`;

  if (!options.alwaysRange && isNaturalCalendarMonth(period)) {
    return base;
  }

  return `${base} (${formatPeriodRange(period)})`;
}

export function formatLabelOnly(label: PeriodLabel): string {
  return `${MONTH_NAMES[label.month - 1]} ${label.year}`;
}
