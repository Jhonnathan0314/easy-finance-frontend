import { PeriodStore } from '../../core/periods/period.store';
import { MONTH_SHORT_NAMES, parseIsoDate } from '../../core/periods/period-dates';
import { addMonthsToLabel, formatPeriodLabel, labelForDateOperative, labelIndex } from '../../core/periods/period-resolver';
import { FinancialPeriodInput, IncomeResponseDto, PeriodLabel } from '../../shared/models';

/** CICLOS-01 F1: «AUTO» o «año-mes» de la etiqueta (mes de cierre) elegida. */
export type IncomePeriodKey = string;

export const AUTO_PERIOD_KEY: IncomePeriodKey = 'AUTO';
/** Tope del backend para la asignación masiva. */
export const MAX_PERIOD_BATCH = 200;
/** Ventana de períodos explícitos que ofrece el selector respecto del automático. */
export const SINGLE_OFFSETS = [-2, -1, 0, 1, 2, 3];
/** Clave de la opción «Otro período…» (abre el selector de período compartido). */
export const OTHER_PERIOD_KEY: IncomePeriodKey = 'OTHER';
export const BULK_OFFSETS = [-3, -2, -1, 0, 1, 2, 3];

export function periodKey(label: PeriodLabel): IncomePeriodKey {
  return `${label.year}-${label.month}`;
}

export function labelFromKey(key: IncomePeriodKey): PeriodLabel | null {
  const match = /^(\d{4})-(\d{1,2})$/.exec(key);

  return match ? { year: Number(match[1]), month: Number(match[2]) } : null;
}

/** Cuerpo `financialPeriod` para una clave del selector (null si la clave no es válida). */
export function toFinancialPeriodInput(key: IncomePeriodKey): FinancialPeriodInput | null {
  if (key === AUTO_PERIOD_KEY) {
    return { mode: 'AUTO' };
  }

  const label = labelFromKey(key);

  return label && label.year >= 2000 && label.year <= 2100 && label.month >= 1 && label.month <= 12
    ? { mode: 'EXPLICIT', year: label.year, month: label.month }
    : null;
}

/** Clave actual de un ingreso: explícita si el backend la marca así; si no, automática. */
export function keyForIncome(income: Pick<IncomeResponseDto, 'financialPeriod'>): IncomePeriodKey {
  const period = income.financialPeriod;

  return period?.source === 'EXPLICIT' ? periodKey(period) : AUTO_PERIOD_KEY;
}

/** Período automático para una fecha con las vigencias de la cuenta (resolver espejo). */
export function suggestedLabel(periods: PeriodStore, date: string | null | undefined): PeriodLabel {
  const parts = parseIsoDate(date ?? '');

  if (!parts) {
    return periods.labelForToday();
  }

  return labelForDateOperative(date as string, periods.entries()) ?? { year: parts.year, month: parts.month };
}

export function periodText(periods: PeriodStore, label: PeriodLabel): string {
  return formatPeriodLabel(periods.resolveDefault(label), { alwaysRange: true });
}

/** «Ene 2027» para chips y líneas secundarias. */
export function shortPeriodLabel(label: PeriodLabel): string {
  const name = MONTH_SHORT_NAMES[label.month - 1] ?? String(label.month);

  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${label.year}`;
}

/** Posición del período asignado respecto del sugerido (null si coincide o no es explícito). */
export function periodShift(income: Pick<IncomeResponseDto, 'financialPeriod' | 'suggestedPeriod'>): 'ahead' | 'behind' | null {
  const period = income.financialPeriod;
  const suggested = income.suggestedPeriod;

  if (period?.source !== 'EXPLICIT' || !suggested) {
    return null;
  }

  const diff = labelIndex(period) - labelIndex(suggested);

  return diff > 0 ? 'ahead' : diff < 0 ? 'behind' : null;
}

export function offsetLabels(anchor: PeriodLabel, offsets: number[]): PeriodLabel[] {
  return offsets.map((offset) => addMonthsToLabel(anchor, offset));
}
