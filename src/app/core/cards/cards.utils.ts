import { copText, newIdempotencyKey, IdempotencyKeyHolder, todayBogota } from '../liquidity/liquidity.utils';
import { Basis, CardMovementKind, CardReconciliationCause, DateBasis, DateValue, OverdueKind, PeriodStatus, StatementComponent } from './cards.models';

export { IdempotencyKeyHolder, copText, newIdempotencyKey, todayBogota };

/** Leyenda obligatoria de las insignias de origen de cada cifra. */
export const BASIS_LEGEND =
  'Calculado: derivado de los movimientos registrados. Declarado: lo que tú o el banco declararon (condiciones, extractos). Estimado: calculado con un supuesto (aplicación FIFO de pagos o fechas por regla).';

export const BASIS_LABELS: Readonly<Record<string, string>> = {
  CALCULATED: 'Calculado',
  DECLARED: 'Declarado',
  ESTIMATED: 'Estimado',
  NOT_ESTIMABLE: 'No estimable'
};

export const PAYMENT_APPLICATION_LABEL = 'Aplicación estimada, no confirmada por el banco';
export const PAYMENT_APPLICATION_NOTE =
  'Los pagos se aplican al período más antiguo pendiente (FIFO) como supuesto de esta aplicación: no es una regla confirmada por el banco. No se calculan intereses ni mora.';
export const CARD_LIABILITY_BASIS_LABEL = 'Deuda de tarjeta: todos los cargos de tarjeta no cancelados, sin importar su estado de pago';

export function basisLabel(basis: Basis | DateBasis | string | null | undefined): string {
  return (basis && BASIS_LABELS[basis]) || 'Origen no informado';
}

export function paymentApplicationLabel(value: string | null | undefined): string {
  return value === 'ESTIMATED_FIFO' || !value ? PAYMENT_APPLICATION_LABEL : `${PAYMENT_APPLICATION_LABEL} (${value})`;
}

export function cardLiabilityBasisLabel(value: string | null | undefined): string | null {
  return value === 'ALL_CARD_CHARGES' ? CARD_LIABILITY_BASIS_LABEL : null;
}

export const PERIOD_STATUS_LABELS: Readonly<Record<string, string>> = {
  OPEN: 'Abierto (por facturar)',
  BILLED: 'Facturado',
  PARTIALLY_PAID: 'Pagado parcialmente',
  PAID: 'Pagado',
  OVERDUE: 'Con fecha límite vencida'
};

export function periodStatusLabel(status: PeriodStatus | string | null | undefined): string {
  return (status && PERIOD_STATUS_LABELS[status]) || 'Sin estado';
}

/** Textos de `overdueKind`: informan un saldo facturado sin pagar tras la fecha límite; NO afirman mora bancaria ni calculan interés. */
export const OVERDUE_KIND_TEXTS: Readonly<Record<string, string>> = {
  BELOW_MINIMUM: 'Los pagos aplicados no cubren el pago mínimo declarado y la fecha límite ya pasó (según la aplicación estimada de pagos).',
  ABOVE_MINIMUM_BELOW_TOTAL:
    'El pago mínimo declarado está cubierto pero no el pago total facturado. No es mora; el banco podría cobrar intereses (esta aplicación no los calcula).',
  MINIMUM_UNKNOWN: 'Hay saldo facturado sin pagar tras la fecha límite. No hay pago mínimo declarado, por eso no se puede decir si el mínimo está cubierto (estimado).'
};

export function overdueKindText(kind: OverdueKind | string | null | undefined): string | null {
  return kind ? OVERDUE_KIND_TEXTS[kind] ?? null : null;
}

export const OVERDUE_KIND_LABELS: Readonly<Record<string, string>> = {
  BELOW_MINIMUM: 'Por debajo del mínimo declarado',
  ABOVE_MINIMUM_BELOW_TOTAL: 'Mínimo cubierto, total sin cubrir',
  MINIMUM_UNKNOWN: 'Mínimo no declarado'
};

export function overdueKindLabel(kind: string | null | undefined): string | null {
  return kind ? OVERDUE_KIND_LABELS[kind] ?? null : null;
}

/** Fecha con su origen. `NOT_ESTIMABLE` o sin fecha: «No estimable» (nunca se inventa una fecha). */
export function dateValueText(value: DateValue | null | undefined): string {
  if (!value || value.basis === 'NOT_ESTIMABLE' || !value.date) {
    return 'No estimable';
  }

  return value.date;
}

/** Pago mínimo: solo declarado. Desconocido nunca se muestra como 0. */
export function minimumText(minimumKnown: boolean | null | undefined, minimum: number | null | undefined): string {
  return minimumKnown && minimum != null ? copText(minimum) : 'No declarado';
}

/** Importe opcional: ausente (JSON omite null) = «No calculable». */
export function amountText(value: number | null | undefined): string {
  return value == null ? 'No calculable' : copText(value);
}

export const MOVEMENT_KIND_LABELS: Readonly<Record<string, string>> = {
  INTEREST: 'Intereses',
  LATE_INTEREST: 'Intereses de mora',
  FEE: 'Cuota de manejo o comisión',
  INSURANCE: 'Seguro',
  TAX: 'Impuesto',
  OTHER_CHARGE: 'Otro cargo',
  REFUND: 'Devolución',
  CHARGE_REVERSAL: 'Reversión de cargo',
  OTHER_CREDIT: 'Otro crédito'
};

export const CHARGE_KINDS: readonly CardMovementKind[] = ['INTEREST', 'LATE_INTEREST', 'FEE', 'INSURANCE', 'TAX', 'OTHER_CHARGE'];
export const CREDIT_KINDS: readonly CardMovementKind[] = ['REFUND', 'CHARGE_REVERSAL', 'OTHER_CREDIT'];
export const ALL_KINDS: readonly CardMovementKind[] = [...CHARGE_KINDS, ...CREDIT_KINDS];

export function movementKindLabel(kind: string | null | undefined): string {
  return (kind && MOVEMENT_KIND_LABELS[kind]) || 'Movimiento';
}

export function directionOf(kind: CardMovementKind | string | null | undefined): 'CHARGE' | 'CREDIT' | null {
  if (!kind) {
    return null;
  }

  return (CHARGE_KINDS as readonly string[]).includes(kind) ? 'CHARGE' : (CREDIT_KINDS as readonly string[]).includes(kind) ? 'CREDIT' : null;
}

export const DIRECTION_LABELS: Readonly<Record<string, string>> = { CHARGE: 'Cargo', CREDIT: 'Crédito' };

export const RECORDING_MODE_LABELS: Readonly<Record<string, string>> = {
  NEW_CHARGE: 'Cargo nuevo (suma a la deuda)',
  CLASSIFY_EXISTING_EXPENSE: 'Clasifica un gasto ya registrado (no suma deuda)'
};

export const ECONOMIC_CLASS_CARD_LABELS: Readonly<Record<string, string>> = {
  FINANCIAL_COST: 'Costo financiero',
  CONSUMPTION: 'Consumo (no financiero)',
  NEGATIVE_CONSUMPTION: 'Consumo negativo (devolución)',
  NEGATIVE_FINANCIAL_COST: 'Costo financiero revertido',
  LIABILITY_ONLY: 'Solo baja la deuda (sin clasificar)'
};

export function economicClassCardLabel(value: string | null | undefined): string {
  return (value && ECONOMIC_CLASS_CARD_LABELS[value]) || 'Sin clasificación';
}

export interface MovementFormValue {
  kind: CardMovementKind | '' | null;
  recordingMode: string | null;
  amount: unknown;
  movementDate: string | null;
  expenseId: number | null;
  reversedKind: CardMovementKind | '' | null;
}

/** Validaciones de forma del movimiento de tarjeta (el backend decide el resto). */
export function movementErrors(value: MovementFormValue, today: string = todayBogota()): string[] {
  const errors: string[] = [];
  const amount = Number(String(value.amount ?? '').replace(',', '.'));

  if (!value.kind) {
    errors.push('Elige el tipo de movimiento.');
  }
  if (!(amount > 0) || !/^\d+(\.\d{1,2})?$/.test(String(value.amount ?? '').replace(',', '.').trim())) {
    errors.push('El importe debe ser mayor que cero y tener como máximo 2 decimales.');
  }
  if (!value.movementDate) {
    errors.push('Indica la fecha del movimiento.');
  } else if (value.movementDate > today) {
    errors.push('La fecha del movimiento no puede ser futura.');
  }
  if (value.kind === 'REFUND' && !value.expenseId) {
    errors.push('Una devolución exige elegir el gasto de origen.');
  }
  if (value.kind === 'CHARGE_REVERSAL' && !value.reversedKind) {
    errors.push('Una reversión exige indicar el tipo de cargo que revierte.');
  }
  if (value.recordingMode === 'CLASSIFY_EXISTING_EXPENSE' && directionOf(value.kind) === 'CHARGE' && !value.expenseId) {
    errors.push('Para clasificar un gasto ya registrado elige ese gasto.');
  }

  return errors;
}

export const COMPONENT_LABELS: Readonly<Record<string, string>> = {
  PREVIOUS_BALANCE: 'Saldo anterior',
  PURCHASES: 'Compras',
  INSTALLMENTS: 'Cuotas',
  INTEREST: 'Intereses',
  FEES: 'Comisiones y seguros',
  OTHER_CHARGES: 'Otros cargos e impuestos',
  CREDITS: 'Créditos y devoluciones',
  PAYMENTS: 'Pagos',
  STATEMENT_TOTAL: 'Total del extracto'
};

export const COMPONENT_ORDER: readonly StatementComponent[] = [
  'PREVIOUS_BALANCE',
  'PURCHASES',
  'INSTALLMENTS',
  'INTEREST',
  'FEES',
  'OTHER_CHARGES',
  'CREDITS',
  'PAYMENTS',
  'STATEMENT_TOTAL'
];

export function componentLabel(component: string | null | undefined): string {
  return (component && COMPONENT_LABELS[component]) || 'Componente';
}

/** Lista cerrada de causas de conciliación: nunca hay una causa que «ajuste» o «cree» datos. */
export const CARD_CAUSE_LABELS: Readonly<Record<CardReconciliationCause, string>> = {
  UNRECORDED_PURCHASE: 'Compra no registrada',
  PAYMENT_NOT_REGISTERED: 'Pago no registrado',
  INTEREST_FEE_NOT_REGISTERED: 'Interés o comisión no registrados',
  INSTALLMENT_TIMING: 'Diferencia de fechas de cuotas',
  BANK_ERROR: 'Error del banco',
  ROUNDING: 'Redondeo',
  OTHER: 'Otra causa'
};

export const CARD_CAUSE_OPTIONS = Object.keys(CARD_CAUSE_LABELS) as CardReconciliationCause[];

export function cardCauseLabel(cause: string | null | undefined): string {
  return (cause && (CARD_CAUSE_LABELS as Record<string, string>)[cause]) || 'Sin causa indicada';
}

export const OPENING_STATUS_LABELS: Readonly<Record<string, string>> = {
  OK: 'La apertura de Liquidez coincide con el saldo revolvente',
  CARD_OPENING_MISMATCH: 'La apertura de Liquidez difiere del saldo revolvente',
  NOT_INITIALIZED: 'La tarjeta no tiene apertura en Liquidez',
  CARD_OPENING_COMPOSITION_MISSING: 'Falta la composición de apertura'
};

export function openingStatusLabel(status: string | null | undefined): string {
  return (status && OPENING_STATUS_LABELS[status]) || 'Sin composición de apertura';
}

export const CUT_RULE_LABELS: Readonly<Record<string, string>> = { FIXED_DAY: 'Día fijo del mes', PER_STATEMENT: 'Según cada extracto' };
export const DUE_RULE_LABELS: Readonly<Record<string, string>> = {
  DAYS_AFTER_CUT: 'Días después del corte',
  FIXED_DAY: 'Día fijo del mes',
  PER_STATEMENT: 'Según cada extracto'
};

/** Resumen en español de la regla de corte y pago de unas condiciones. */
export function termsRuleText(terms: {
  cutRule: string;
  cutDay?: number | null;
  dueRule: string;
  dueDays?: number | null;
  dueDay?: number | null;
}): string {
  const cut = terms.cutRule === 'FIXED_DAY' ? `corte el día ${terms.cutDay ?? '?'} de cada mes` : 'corte según cada extracto declarado';
  const due =
    terms.dueRule === 'DAYS_AFTER_CUT'
      ? `pago ${terms.dueDays ?? '?'} días después del corte`
      : terms.dueRule === 'FIXED_DAY'
        ? `pago el día ${terms.dueDay ?? '?'} del mes`
        : 'pago según cada extracto declarado';

  return `${cut}; ${due}`;
}

/** Avisos de forma de las condiciones (informativos, no bloquean): meses cortos, vigencia y transición de corte. */
export function termsHints(form: { cutRule: string; cutDay: number | null; dueRule: string; dueDay: number | null }, previousCutDay: number | null | undefined): string[] {
  const hints: string[] = [];

  if (form.cutRule === 'FIXED_DAY' && form.cutDay != null && form.cutDay > 28) {
    hints.push(`En meses con menos de ${form.cutDay} días el corte cae en el último día del mes (por ejemplo 28 o 29 en febrero).`);
  }
  if (form.dueRule === 'FIXED_DAY' && form.dueDay != null && form.dueDay > 28) {
    hints.push(`En meses con menos de ${form.dueDay} días el pago cae en el último día del mes.`);
  }
  if (form.cutRule === 'FIXED_DAY' && form.cutDay != null && previousCutDay != null && previousCutDay !== form.cutDay) {
    hints.push('Cambiar el día de corte genera un período de transición (más corto o más largo que un mes) con aviso; los períodos con extracto declarado no se reescriben.');
  }
  if (form.cutRule === 'PER_STATEMENT') {
    hints.push('Con corte según extracto no se estiman cortes posteriores al último extracto declarado: esas fechas serán «No estimable».');
  }

  return hints;
}

/** Permiso de escritura sobre una tarjeta: ADMIN o MEMBER titular de esa cuenta financiera, con la cuenta activa. */
export function canWriteCard(
  actor: { isAdmin: boolean; active: boolean; participantId: number | null },
  card: { ownerParticipantId?: number | null } | null | undefined
): boolean {
  if (!actor.active || !card) {
    return false;
  }

  return actor.isAdmin || (card.ownerParticipantId != null && card.ownerParticipantId === actor.participantId);
}

export function newStatementReasonValid(reason: string | null | undefined): boolean {
  const length = (reason ?? '').trim().length;

  return length >= 5 && length <= 500;
}

/** Importe no negativo con máximo 2 decimales (sin redondear en silencio). */
export function isCopAmountText(value: unknown): boolean {
  return /^\d+(\.\d{1,2})?$/.test(String(value ?? '').trim().replace(',', '.'));
}

/**
 * Aviso de coherencia (no bloquea; el banco manda): total − (anterior + compras + cuotas + intereses + comisiones + otros − créditos − pagos).
 * `null` si no se declaró ningún componente o si coincide.
 */
export function statementComponentsDifference(v: {
  previousBalance: number | null;
  purchases: number | null;
  installments: number | null;
  interest: number | null;
  fees: number | null;
  otherCharges: number | null;
  credits: number | null;
  payments: number | null;
  statementTotal: number | null;
}): number | null {
  const parts = [v.previousBalance, v.purchases, v.installments, v.interest, v.fees, v.otherCharges, v.credits, v.payments];

  if (v.statementTotal == null || parts.every((p) => p == null)) {
    return null;
  }
  const n = (x: number | null) => Number(x ?? 0);
  const expected = n(v.previousBalance) + n(v.purchases) + n(v.installments) + n(v.interest) + n(v.fees) + n(v.otherCharges) - n(v.credits) - n(v.payments);
  const diff = Math.round((Number(v.statementTotal) - expected) * 100) / 100;

  return diff === 0 ? null : diff;
}

/**
 * Tope restante de un gasto para una devolución (REFUND) o una clasificación (CLASSIFY_EXISTING_EXPENSE): importe del gasto menos lo ya registrado
 * en movimientos ACTIVOS del mismo gasto y modo. Es una ayuda: el servidor valida el tope acumulado definitivo.
 */
export function remainingForExpense(
  effective: number,
  movements: ReadonlyArray<{ expenseId?: number; kind: string; recordingMode: string; status: string; amount: number }>,
  expenseId: number,
  mode: 'REFUND' | 'CLASSIFY_EXISTING_EXPENSE'
): { effective: number; used: number; remaining: number } {
  const used = movements
    .filter((m) => m.expenseId === expenseId && m.status === 'ACTIVE' && (mode === 'REFUND' ? m.kind === 'REFUND' : m.recordingMode === 'CLASSIFY_EXISTING_EXPENSE'))
    .reduce((sum, m) => sum + m.amount, 0);

  return { effective, used, remaining: Math.max(Math.round((effective - used) * 100) / 100, 0) };
}
