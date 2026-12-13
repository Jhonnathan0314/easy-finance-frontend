import { apiErrorCode } from '../../features/debts/reconciliation/reconciliation-messages';
import { liquidityErrorMessage } from '../liquidity/liquidity-errors';
import { PeriodLabel, PeriodSelection } from '../../shared/models';
import { CycleConfigEntry, resolveSelectionPeriod, spanLastPeriods } from '../periods/period-resolver';
import { copText } from '../liquidity/liquidity.utils';
import { LiquidityWarning } from '../liquidity/liquidity.models';
import { CARD_WARNING_TEXTS } from '../cards/cards-errors';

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

/** Avisos estructurales (qué no cubre el modelo por diseño). */
export const STRUCTURAL_WARNING_TEXTS: Readonly<Record<string, string>> = {
  NON_FINANCIAL_ASSETS_NOT_INCLUDED_EF12:
    'Esta cifra es de patrimonio financiero y aún no hay activos no financieros registrados (vivienda, lote, vehículo): pendiente de registrar activos en Activos. Una deuda como la hipoteca se resta sin su activo hasta que lo registres, así que la variación puede verse negativa de forma estructural.',
  CONSUMPTION_MAY_INCLUDE_ASSET_ACQUISITIONS_EF12:
    'El consumo puede incluir compras de activos (por ejemplo vivienda o vehículo) aún sin clasificar: pendiente de clasificar adquisiciones. Clasifícalas como adquisición o mejora en Activos para separarlas del consumo.'
};

/** Limitaciones de cobertura: motivos concretos por los que `completeness` es PARTIAL. */
export const LIMITATION_TEXTS: Readonly<Record<string, string>> = {
  // EF-11: limitaciones de cobertura de tarjetas (textos en español por código)
  ...CARD_WARNING_TEXTS,
  UNASSIGNED_MOVEMENTS: 'Hay movimientos sin cuenta financiera asignada: no entran en los saldos ni en el flujo de caja.',
  ACCOUNT_NOT_INITIALIZED: 'Hay cuentas financieras sin saldo de apertura: su saldo no se puede calcular todavía.',
  UNDATED_FINANCING_MOVEMENTS: 'Hay préstamos o cobros con efecto de caja sin fecha exacta: no se imputan a ningún período ni saldo.',
  COVERAGE_BEFORE_OPENING: 'La fecha consultada es anterior a la apertura de alguna cuenta: no hay cobertura de saldos antes de esa fecha.',
  UNRESOLVED_CASH_REFERENCE: 'Hay una referencia de caja (ingreso o movimiento registrado en otro lugar) que no se pudo verificar.'
};

/** Avisos de datos informativos (no degradan la cobertura). */
export const DATA_WARNING_TEXTS: Readonly<Record<string, string>> = {
  // EF-11: avisos de datos de tarjetas
  ...CARD_WARNING_TEXTS,
  HISTORICAL_MOVEMENTS_WITHOUT_CASH_EFFECT:
    'Informativo: hay movimientos históricos sin efecto de caja (por ejemplo una deuda anterior al corte). Se conservan tal como están y no se imputan a la liquidez.',
  UNASSIGNED_MOVEMENTS: 'Hay movimientos sin cuenta asignada.'
};

export function limitationText(warning: LiquidityWarning | string): string {
  const code = typeof warning === 'string' ? warning : warning.code;
  const message = typeof warning === 'string' ? null : warning.message;

  return LIMITATION_TEXTS[code] ?? DATA_WARNING_TEXTS[code] ?? message ?? 'Cobertura parcial por una limitación de datos.';
}

export function structuralWarningText(warning: LiquidityWarning | string): string {
  const code = typeof warning === 'string' ? warning : warning.code;
  const message = typeof warning === 'string' ? null : warning.message;

  return STRUCTURAL_WARNING_TEXTS[code] ?? message ?? 'Aviso estructural del modelo.';
}

export function dataWarningText(warning: LiquidityWarning | string): string {
  const code = typeof warning === 'string' ? warning : warning.code;
  const message = typeof warning === 'string' ? null : warning.message;

  return DATA_WARNING_TEXTS[code] ?? LIMITATION_TEXTS[code] ?? message ?? 'Aviso de datos.';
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

export const COMPLETENESS_LABELS: Readonly<Record<string, string>> = {
  COMPLETE: 'Cobertura completa',
  PARTIAL: 'Cobertura parcial',
  PARTIAL_EF09_PENDING: 'Cobertura parcial (registro anterior a EF-09)'
};

export function completenessLabel(completeness: string | null | undefined): string {
  return (completeness && COMPLETENESS_LABELS[completeness]) || 'Cobertura sin determinar';
}

/** Solo `COMPLETE` es completo; todo lo demás (incluido un valor desconocido o el heredado PARTIAL_EF09_PENDING) se trata como parcial. */
export function isComplete(completeness: string | null | undefined): boolean {
  return completeness === 'COMPLETE';
}

export const ECONOMIC_CLASS_LABELS: Readonly<Record<string, string>> = {
  CONSUMPTION: 'Consumo',
  FINANCIAL_COST: 'Costo financiero (interés)',
  PRINCIPAL_REPAYMENT: 'Amortización de capital',
  NON_CASH_PRINCIPAL: 'Capital retenido (sin caja)',
  SUPERSEDED: 'Reemplazado (no cuenta)',
  OPERATING_INCOME: 'Ingreso operativo',
  LOAN_PROCEEDS: 'Préstamo recibido',
  LENDING: 'Dinero prestado',
  LENDING_RECOVERY: 'Cobro de capital',
  FINANCIAL_INCOME: 'Ingreso financiero (interés cobrado)',
  TRANSFER: 'Transferencia',
  NON_CASH_OR_UNDATED: 'Sin efecto de caja o sin fecha exacta'
};

export const ECONOMIC_CLASS_OPTIONS = Object.keys(ECONOMIC_CLASS_LABELS);

export function economicClassLabel(code: string | null | undefined): string {
  return (code && ECONOMIC_CLASS_LABELS[code]) || code || 'Sin clase';
}

export const CASH_SECTION_LABELS: Readonly<Record<string, string>> = {
  OPERATING: 'Operativo',
  FINANCING: 'Financiación',
  LENDING: 'Préstamos otorgados',
  FINANCIAL_INCOME: 'Ingreso financiero',
  TRANSFER: 'Transferencias',
  NONE: 'Sin caja'
};

export function cashSectionLabel(code: string | null | undefined): string {
  return (code && CASH_SECTION_LABELS[code]) || code || '—';
}

export const BRIDGE_LABELS: Readonly<Record<string, string>> = {
  LEGACY_CASH_OUTFLOW: 'Caja legada: gastos simples pagados (neto de conciliaciones) y pagos de deuda en efectivo',
  UNPAID_SIMPLE_EXPENSES: '+ Gastos simples aún no pagados (consumo sin caja)',
  INSTALLMENT_PURCHASES: '+ Compras a cuotas completas en la fecha de compra (la caja las ve cuota a cuota)',
  PRINCIPAL_REPAYMENTS: '− Capital de deudas pagado (amortización: pasivo, no consumo)',
  MONEY_LENT_AS_EXPENSE: '− Gastos que son dinero prestado (referencia verificada)',
  WITHHELD_INTEREST: '+ Interés retenido antes de recibir el ingreso (costo financiero sin caja)',
  ASSET_CAPITALIZED: '− Compras de activos capitalizadas (adquisición o mejora: inversión, no consumo)',
  ECONOMIC_CONSUMPTION: '= Consumo económico'
};

export function bridgeLabel(line: { code: string; label?: string | null }): string {
  return BRIDGE_LABELS[line.code] ?? line.label ?? line.code;
}

export const EXPLANATION_LABELS: Readonly<Record<string, string>> = {
  UNASSIGNED_MOVEMENTS: 'Movimientos sin cuenta financiera asignada',
  MOVEMENTS_NOT_COVERED_BY_BALANCES: 'Movimientos que los saldos no cubren (sin fecha exacta o anteriores a la apertura)',
  NON_CASH_MOVEMENTS: 'Movimientos sin efecto de caja'
};

export function explanationLabel(explanation: { code: string; message?: string | null }): string {
  return EXPLANATION_LABELS[explanation.code] ?? explanation.message ?? explanation.code;
}

export const COVERAGE_LABELS: Readonly<Record<string, string>> = {
  FULL_RANGE: 'todo el rango',
  FROM_CUTOFF: 'desde el corte de saldos de apertura',
  NONE: 'sin cobertura (ninguna cuenta con apertura)',
  AVAILABLE: 'disponible',
  UNAVAILABLE: 'no disponible',
  EXACT_DATED_CHANGES_ONLY: 'solo cambios con fecha exacta'
};

export function coverageLabel(code: string | null | undefined): string {
  return (code && COVERAGE_LABELS[code]) || code || '—';
}

/** Errores en español por código estable (`{code,message}`); nunca se muestra el texto en inglés del servidor. */
export const FLOWS_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  FLOWS_RANGE_INVALID: 'El rango de fechas no es válido: «desde» no puede ser posterior a «hasta».',
  TO_IN_FUTURE: 'La fecha «hasta» no puede ser futura.',
  FLOWS_RANGE_TOO_LARGE: 'El rango supera el máximo permitido de 10 años. Acórtalo e inténtalo de nuevo.',
  FLOWS_GROUP_BY_INVALID: 'La agrupación elegida no es válida.',
  FLOWS_PARTICIPANT_INVALID: 'El participante elegido no está activo en esta cuenta.',
  ASOF_IN_FUTURE: 'La fecha de consulta no puede ser futura.',
  PAGINATION_INVALID: 'La paginación no es válida. Vuelve a la primera página.',
  ECONOMIC_CLASS_INVALID: 'La clase económica elegida no es válida.',
  PERIOD_CYCLE_START_DAY_REQUIRED: 'Indica el día de inicio del ciclo retrospectivo.',
  PERIOD_CYCLE_START_DAY_NOT_ALLOWED: 'El día de inicio del ciclo solo aplica al período retrospectivo.',
  PERIOD_TYPE_INVALID: 'El tipo de período no es válido.',
  ACCOUNT_NOT_FOUND: 'La cuenta no existe o no tienes acceso a ella.',
  FORBIDDEN: 'No tienes permiso para ver esta información.',
  UNAUTHORIZED: 'Tu sesión expiró. Inicia sesión de nuevo.',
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
