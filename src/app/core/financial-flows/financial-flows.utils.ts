import { apiErrorCode } from '../../features/debts/reconciliation/reconciliation-messages';
import { liquidityErrorMessage } from '../liquidity/liquidity-errors';
import { PeriodLabel, PeriodSelection } from '../../shared/models';
import { CycleConfigEntry, resolveSelectionPeriod, spanLastPeriods } from '../periods/period-resolver';
import { copText } from '../liquidity/liquidity.utils';
import { LiquidityWarning } from '../liquidity/liquidity.models';
import { CARD_WARNING_TEXTS } from '../../shared/labels/domains/cards.labels';
import { warningFallback } from '../errors/error-text';
import { BRIDGE_LABELS, CASH_SECTION_LABELS, COMPLETENESS_LABELS, COVERAGE_LABELS, DATA_WARNING_TEXTS, ECONOMIC_CLASS_LABELS, EXPLANATION_LABELS, LIMITATION_TEXTS, STRUCTURAL_WARNING_TEXTS } from '../../shared/labels/domains/financial-flows.labels';
import { COMMON_ERROR_TEXT } from '../errors/common-messages';

export { copText };

/** Rótulo obligatorio: EF-09 mide SIEMPRE el patrimonio financiero, nunca el patrimonio total. */
export const NET_WORTH_SCOPE_LABEL = 'Patrimonio financiero';
export const TOTAL_NET_WORTH_PENDING_TEXT = 'Patrimonio total: pendiente de registrar activos (consúltalo en Patrimonio)';
export const OTHER_ASSETS_PENDING_TEXT = 'Otros activos: pendiente de registrar activos';
export const OTHER_LIABILITIES_PENDING_TEXT = 'Otros pasivos: no modelados por diseño';
export const OTHER_LIABILITIES_BASIS_NOTE = '(no modelados por diseño)';
export const CAPITALIZED_INVESTMENT_NOTE = 'Inversión capitalizada en activos: dinero que pasó a un activo (adquisición o mejora). No es consumo.';
export const ASSET_DISPOSAL_PROCEEDS_NOTE = 'Recibido por venta de activos: ya no cuenta como ingreso operativo.';

export const WITHHELD_INTEREST_NOTE =
  'El interés retenido es informativo: el ingreso registrado ya viene neto de ese descuento, por eso no se descuenta dos veces del resultado económico.';




export function limitationText(warning: LiquidityWarning | string): string {
  const code = typeof warning === 'string' ? warning : warning.code;
  const message = typeof warning === 'string' ? null : warning.message;

  return LIMITATION_TEXTS[code] ?? DATA_WARNING_TEXTS[code] ?? warningFallback(code, message, 'Cobertura parcial por una limitación de datos.');
}

export function structuralWarningText(warning: LiquidityWarning | string): string {
  const code = typeof warning === 'string' ? warning : warning.code;
  const message = typeof warning === 'string' ? null : warning.message;

  return STRUCTURAL_WARNING_TEXTS[code] ?? warningFallback(code, message, 'Aviso estructural del modelo.');
}

export function dataWarningText(warning: LiquidityWarning | string): string {
  const code = typeof warning === 'string' ? warning : warning.code;
  const message = typeof warning === 'string' ? null : warning.message;

  return DATA_WARNING_TEXTS[code] ?? LIMITATION_TEXTS[code] ?? warningFallback(code, message, 'Aviso de datos.');
}

/** Detalle legible de una limitación (conteo, importe) sin inventar campos: solo los que el backend envíe. */
export function limitationDetail(warning: LiquidityWarning): string | null {
  const details = warning.details ?? null;
  if (!details) {
    return null;
  }
  const parts: string[] = [];
  const count = details['count'];
  const amount = details['amount'] ?? details['net'];

  if (typeof count === 'number') {
    parts.push(`${count} ${count === 1 ? 'movimiento' : 'movimientos'}`);
  }
  if (typeof amount === 'number') {
    parts.push(copText(amount));
  }

  return parts.length ? parts.join(' · ') : null;
}


export function completenessLabel(completeness: string | null | undefined): string {
  return (completeness && COMPLETENESS_LABELS[completeness]) || 'Cobertura sin determinar';
}

/** Solo `COMPLETE` es completo; todo lo demás (incluido un valor desconocido o el heredado PARTIAL_EF09_PENDING) se trata como parcial. */
export function isComplete(completeness: string | null | undefined): boolean {
  return completeness === 'COMPLETE';
}


export const ECONOMIC_CLASS_OPTIONS = Object.keys(ECONOMIC_CLASS_LABELS);

export function economicClassLabel(code: string | null | undefined): string {
  return (code && ECONOMIC_CLASS_LABELS[code]) || code || 'Sin clase';
}


export function cashSectionLabel(code: string | null | undefined): string {
  return (code && CASH_SECTION_LABELS[code]) || code || 'Sin información';
}


export function bridgeLabel(line: { code: string; label?: string | null }): string {
  return BRIDGE_LABELS[line.code] ?? line.label ?? line.code;
}


export function explanationLabel(explanation: { code: string; message?: string | null }): string {
  return EXPLANATION_LABELS[explanation.code] ?? warningFallback(explanation.code, explanation.message, 'Explicación del flujo');
}


export function coverageLabel(code: string | null | undefined): string {
  return (code && COVERAGE_LABELS[code]) || code || 'Sin información';
}

/** Errores en español por código estable (`{code,message}`); nunca se muestra el texto en inglés del servidor. */
export const FLOWS_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  FLOWS_RANGE_INVALID: 'El rango de fechas no es válido: «desde» no puede ser posterior a «hasta».',
  TO_IN_FUTURE: COMMON_ERROR_TEXT.TO_IN_FUTURE,
  FLOWS_RANGE_TOO_LARGE: 'El rango supera el máximo permitido de 10 años. Acórtalo e inténtalo de nuevo.',
  FLOWS_GROUP_BY_INVALID: 'La agrupación elegida no es válida.',
  FLOWS_PARTICIPANT_INVALID: 'El participante elegido no está activo en esta cuenta.',
  ASOF_IN_FUTURE: COMMON_ERROR_TEXT.ASOF_IN_FUTURE,
  PAGINATION_INVALID: 'La paginación no es válida. Vuelve a la primera página.',
  ECONOMIC_CLASS_INVALID: 'La clase económica elegida no es válida.',
  PERIOD_CYCLE_START_DAY_REQUIRED: 'Indica el día de inicio del ciclo retrospectivo.',
  PERIOD_CYCLE_START_DAY_NOT_ALLOWED: 'El día de inicio del ciclo solo aplica al período retrospectivo.',
  PERIOD_TYPE_INVALID: COMMON_ERROR_TEXT.PERIOD_TYPE_INVALID,
  ACCOUNT_NOT_FOUND: COMMON_ERROR_TEXT.ACCOUNT_NOT_FOUND,
  FORBIDDEN: 'No tienes permiso para ver esta información.',
  UNAUTHORIZED: COMMON_ERROR_TEXT.UNAUTHORIZED,
  VALIDATION_ERROR: 'Revisa los datos de la consulta: hay campos vacíos o con un formato no válido.'
};

export function isFlowsPath(path: string | undefined | null): boolean {
  return /\/analytics\/financial-(flows|position|events)(\/|\?|$)/.test(path ?? '');
}

export function flowsMessage(code: string | null | undefined): string | null {
  return code ? FLOWS_ERROR_MESSAGES[code] ?? null : null;
}

/** Mensaje en español: código EF-09, luego los de liquidez/estado HTTP, luego el texto genérico. */
export function flowsErrorMessage(error: unknown): string {
  return flowsMessage(apiErrorCode(error)) ?? liquidityErrorMessage(error);
}

export type FlowsScope = 'ONE' | 'LAST3' | 'LAST6';

export const SCOPE_OPTIONS: ReadonlyArray<{ value: FlowsScope; label: string; periods: number }> = [
  { value: 'ONE', label: 'Solo el período elegido', periods: 1 },
  { value: 'LAST3', label: 'Últimos 3 períodos (con desglose)', periods: 3 },
  { value: 'LAST6', label: 'Últimos 6 períodos (con desglose)', periods: 6 }
];

export interface FlowsRange {
  from: string;
  to: string;
  /** El período termina después de hoy: `to` se recorta a hoy (el backend rechaza fechas futuras). */
  clamped: boolean;
  groupBy: 'TOTAL' | 'PERIOD';
}

/** Rango consultado: del inicio del primer período al fin del elegido, recortado a hoy. `null` si el período es futuro o no hay selección. */
export function flowsRange(selection: PeriodSelection, configs: readonly CycleConfigEntry[], scope: FlowsScope, today: string): FlowsRange | null {
  if (!selection.year || !selection.month) {
    return null;
  }
  const count = SCOPE_OPTIONS.find((option) => option.value === scope)?.periods ?? 1;
  const resolve = (label: PeriodLabel) => resolveSelectionPeriod({ ...selection, year: label.year, month: label.month }, configs)!;
  const span = spanLastPeriods({ year: selection.year, month: selection.month }, count, resolve);

  if (span.from > today) {
    return null;
  }
  const clamped = span.to > today;

  return { from: span.from, to: clamped ? today : span.to, clamped, groupBy: count > 1 ? 'PERIOD' : 'TOTAL' };
}
