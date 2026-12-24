import { copText, newIdempotencyKey, IdempotencyKeyHolder, todayBogota } from '../liquidity/liquidity.utils';
import { Basis, CardMovementKind, CardReconciliationCause, DateBasis, DateValue, OverdueKind, PeriodStatus, StatementComponent } from './cards.models';
import { BASIS_LABELS, CARD_CAUSE_LABELS, COMPONENT_LABELS, ECONOMIC_CLASS_CARD_LABELS, MOVEMENT_KIND_LABELS, OPENING_STATUS_LABELS, OVERDUE_KIND_LABELS, OVERDUE_KIND_TEXTS, PERIOD_STATUS_LABELS } from '../../shared/labels/domains/cards.labels';

export { IdempotencyKeyHolder, copText, newIdempotencyKey, todayBogota };

/** Leyenda obligatoria de las insignias de origen de cada cifra. */
export const BASIS_LEGEND =
  'Calculado: derivado de los movimientos registrados. Declarado: lo que tú o el banco declararon (condiciones, extractos). Estimado: calculado con un supuesto (aplicación FIFO de pagos o fechas por regla).';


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


export function periodStatusLabel(status: PeriodStatus | string | null | undefined): string {
  return (status && PERIOD_STATUS_LABELS[status]) || 'Sin estado';
}


export function overdueKindText(kind: OverdueKind | string | null | undefined): string | null {
  return kind ? OVERDUE_KIND_TEXTS[kind] ?? null : null;
}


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


export const CARD_CAUSE_OPTIONS = Object.keys(CARD_CAUSE_LABELS) as CardReconciliationCause[];

export function cardCauseLabel(cause: string | null | undefined): string {
  return (cause && (CARD_CAUSE_LABELS as Record<string, string>)[cause]) || 'Sin causa indicada';
}


export function openingStatusLabel(status: string | null | undefined): string {
  return (status && OPENING_STATUS_LABELS[status]) || 'Sin composición de apertura';
}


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

/** Imágenes de plástico de las tarjetas conocidas (public/cards). Se elige por el nombre; sin coincidencia no se muestra imagen. */
const CARD_ART: ReadonlyArray<{ pattern: RegExp; file: string; label: string }> = [
  { pattern: /american\s*express.*platinum|amex.*platinum/, file: 'amex-platinum', label: 'American Express Platinum' },
  { pattern: /master\s*card.*black/, file: 'mastercard-black', label: 'Mastercard Black' },
  { pattern: /visa.*infinite/, file: 'visa-infinite', label: 'Visa Infinite' },
  { pattern: /visa.*cl[aá]sica|visa.*classic/, file: 'visa-clasica', label: 'Visa Clásica' }
];

export interface CardArt { src: string; alt: string }

export function cardArtFor(name: string | null | undefined): CardArt | null {
  const normalized = (name ?? '').toLowerCase();
  const found = CARD_ART.find(entry => entry.pattern.test(normalized));
  return found ? { src: `cards/${found.file}.png`, alt: `Imagen de la tarjeta ${found.label}` } : null;
}
