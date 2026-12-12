import { IdempotencyKeyHolder, copText, newIdempotencyKey, todayBogota } from '../liquidity/liquidity.utils';
import {
  FundKind,
  FundMovementType,
  FundMovementView,
  FundScope,
  FundState,
  FundSuggestedContribution,
  FundTarget,
  FundView
} from './funds.models';

export { IdempotencyKeyHolder, copText, newIdempotencyKey, todayBogota };

export const KIND_LABELS: Readonly<Record<string, string>> = {
  FUTURE_EXPENSE: 'Gasto futuro',
  RECURRING: 'Periódico',
  CONTINGENCY: 'Imprevistos'
};
export const SCOPE_LABELS: Readonly<Record<string, string>> = { FAMILY: 'Familiar', INDIVIDUAL: 'Individual' };
export const STATE_LABELS: Readonly<Record<string, string>> = { ACTIVE: 'Activo', CLOSED: 'Cerrado', ARCHIVED: 'Archivado' };
export const MOVEMENT_TYPE_LABELS: Readonly<Record<string, string>> = {
  OPENING_BALANCE: 'Saldo inicial declarado',
  CONTRIBUTION: 'Aporte',
  WITHDRAWAL: 'Retiro',
  UTILIZATION: 'Utilización'
};
export const FUNDING_MODE_LABELS: Readonly<Record<string, string>> = {
  VIRTUAL: 'Reserva virtual (no mueve dinero)',
  TRANSFERRED: 'Transferido (referencia una transferencia)'
};
export const PRECISION_LABELS: Readonly<Record<string, string>> = { EXACT: 'Fecha exacta', MONTH: 'Solo mes', NONE: 'Sin fecha' };
export const HISTORY_CHANGE_LABELS: Readonly<Record<string, string>> = { RENEWAL: 'Renovación', ADJUSTMENT: 'Ajuste de objetivo', CREATION: 'Creación' };

export const VIRTUAL_NOTICE = 'Reserva virtual: no es una transferencia de dinero. Solo aparta saldo de tu liquidez para este fondo.';
export const RESERVED_NOTICE = 'Reserva: no es dinero disponible.';

export function kindLabel(value: string | null | undefined): string {
  return (value && KIND_LABELS[value]) || 'Fondo';
}
export function scopeLabel(value: string | null | undefined): string {
  return (value && SCOPE_LABELS[value]) || 'Alcance desconocido';
}
export function stateLabel(value: string | null | undefined): string {
  return (value && STATE_LABELS[value]) || 'Estado desconocido';
}
export function movementTypeLabel(value: string | null | undefined): string {
  return (value && MOVEMENT_TYPE_LABELS[value]) || 'Movimiento';
}

/** Cobertura (0..n) como porcentaje; sin tope: más de 100 % indica fondo sobrefinanciado. */
export function coverageText(coverage: number | null | undefined): string {
  return coverage == null ? 'Sin objetivo' : `${Math.round(coverage * 1000) / 10} %`.replace('.', ',');
}

export function targetText(target: FundTarget | null | undefined): string {
  return target?.amount == null ? 'Sin objetivo' : copText(target.amount);
}

export function targetDateText(target: FundTarget | null | undefined): string {
  if (!target?.date) {
    return 'Sin fecha';
  }

  return target.datePrecision === 'MONTH' ? `${target.date.slice(0, 7)} (mes aproximado)` : target.date;
}

/** Nota del ciclo operativo (EF-07) usado en la sugerencia: etiqueta, fechas, origen (cuenta u override) y ciclo corto de transición. */
export function cycleNote(c: { currentCycleLabel?: string; currentCycleStart?: string; currentCycleEnd?: string; cycleSource?: string; cycleTransition?: boolean } | null | undefined): string | null {
  if (!c?.currentCycleLabel) {
    return null;
  }
  const range = c.currentCycleStart && c.currentCycleEnd ? ` (${c.currentCycleStart} a ${c.currentCycleEnd})` : '';
  const source = c.cycleSource === 'OVERRIDE' ? ' · ciclo elegido manualmente' : c.cycleSource === 'ACCOUNT_CONFIG' ? ' · ciclo configurado en la cuenta' : '';

  return `Ciclo vigente: ${c.currentCycleLabel}${range}${source}.`;
}

export const CYCLE_TRANSITION_NOTE = 'Ciclo corto de transición: este ciclo es más corto de lo normal porque cambió el ciclo de la cuenta; el aporte sugerido se reparte igual por etiqueta de ciclo.';

/** Texto del aporte sugerido por ciclo; rango cuando la fecha objetivo es mensual (aproximada). Nunca inventa cifras. */
export function suggestionText(s: FundSuggestedContribution | null | undefined): string {
  if (!s) {
    return 'Sin sugerencia';
  }
  switch (s.status) {
    case 'NO_TARGET':
      return 'Sin objetivo: no hay aporte sugerido.';
    case 'NO_TARGET_DATE':
      return 'El objetivo no tiene fecha: no se puede sugerir un aporte por ciclo.';
    case 'FUNDED':
      return 'Objetivo cubierto: no necesitas aportar más.';
    case 'OVERDUE':
      return `La fecha objetivo ya venció${s.shortfall != null ? ` y faltan ${copText(s.shortfall)}` : ''}. Renueva el fondo con una nueva fecha para recalcular el aporte.`;
    case 'OK': {
      const cycles = s.remainingCycles ?? 0;
      const per = s.approximate && s.rangeMin != null && s.rangeMax != null ? `entre ${copText(s.rangeMin)} y ${copText(s.rangeMax)}` : copText(s.perCycle);
      const cyclesText = s.approximate && s.remainingCyclesMax != null && s.remainingCyclesMax !== cycles ? `${cycles} a ${s.remainingCyclesMax} ciclos` : `${cycles} ${cycles === 1 ? 'ciclo' : 'ciclos'}`;

      return `Aporte sugerido por ciclo: ${per} (${cyclesText} restantes${s.approximate ? ', fecha aproximada' : ''}).`;
    }
    default:
      return 'Sin sugerencia';
  }
}

export function isFutureDate(date: string | null | undefined, today: string = todayBogota()): boolean {
  return !!date && date > today;
}

/** Misma regla del backend: monto > 0 con a lo sumo 2 decimales. */
export function isValidAmount(value: unknown): boolean {
  const text = String(value ?? '').trim();

  return /^\d+(\.\d{1,2})?$/.test(text) && Number(text) > 0 && Number(text) <= 999_999_999_999.99;
}

export function isValidIdempotencyKey(key: string): boolean {
  return key.length >= 8 && key.length <= 100;
}

export interface FundActor {
  isAdmin: boolean;
  active: boolean;
  participantId: number | null;
}

/** ADMIN: todo. MEMBER: solo sus fondos INDIVIDUAL. Cuenta archivada: solo lectura. */
export function canManageFund(actor: FundActor, fund: Pick<FundView, 'scope' | 'ownerParticipantId'>): boolean {
  if (!actor.active) {
    return false;
  }

  return actor.isAdmin || (fund.scope === 'INDIVIDUAL' && actor.participantId != null && fund.ownerParticipantId === actor.participantId);
}

export function canCreateScope(actor: FundActor, scope: FundScope): boolean {
  return actor.active && (actor.isAdmin || scope === 'INDIVIDUAL');
}

/** Aportar: ADMIN, el titular en su individual, y cualquier miembro (como sí mismo) en los familiares. */
export function canContribute(actor: FundActor, fund: Pick<FundView, 'scope' | 'ownerParticipantId'>): boolean {
  return actor.active && (fund.scope === 'FAMILY' || canManageFund(actor, fund));
}

/** Retirar, utilizar, saldo inicial y anular/reemplazar: misma regla que gestionar el fondo. */
export function canOperateFund(actor: FundActor, fund: Pick<FundView, 'scope' | 'ownerParticipantId'>): boolean {
  return canManageFund(actor, fund);
}

/**
 * Anular/reemplazar un movimiento. ADMIN: todo. MEMBER: cualquier movimiento de su fondo INDIVIDUAL; en un fondo FAMILY solo sus
 * propios aportes (CONTRIBUTION con su participantId). Ajenos o que no son aportes: ocultos (el backend responde 403).
 */
export function canCancelOrReplaceMovement(
  actor: FundActor,
  fund: Pick<FundView, 'scope' | 'ownerParticipantId'>,
  movement: Pick<FundMovementView, 'movementType' | 'participantId'>
): boolean {
  if (!actor.active) {
    return false;
  }
  if (actor.isAdmin || canManageFund(actor, fund)) {
    return true;
  }

  return fund.scope === 'FAMILY' && movement.movementType === 'CONTRIBUTION' && actor.participantId != null && movement.participantId === actor.participantId;
}

export function allowedMovementTypes(actor: FundActor, fund: Pick<FundView, 'scope' | 'ownerParticipantId' | 'state'>): FundMovementType[] {
  if (fund.state !== 'ACTIVE' || !actor.active) {
    return [];
  }
  const all: FundMovementType[] = ['CONTRIBUTION', 'WITHDRAWAL', 'UTILIZATION', 'OPENING_BALANCE'];

  return all.filter((type) => (type === 'CONTRIBUTION' ? canContribute(actor, fund) : canOperateFund(actor, fund)));
}

/** MEMBER con cuenta financiera retenida ajena: no puede operar el fondo (el backend responde 403). */
export function heldAccountForeign(actor: FundActor, fund: Pick<FundView, 'heldFinancialAccountId' | 'held'>, ownerOf: (accountId: number) => number | null | undefined): boolean {
  if (actor.isAdmin || fund.heldFinancialAccountId == null) {
    return false;
  }
  const owner = fund.held?.ownerParticipantId ?? ownerOf(fund.heldFinancialAccountId);

  return owner == null || owner !== actor.participantId;
}

export function movementIsActive(movement: Pick<FundMovementView, 'status'>): boolean {
  return movement.status === 'ACTIVE';
}

export function stateBadgeClass(state: FundState | string): string {
  return state === 'ACTIVE' ? 'badge ok' : state === 'CLOSED' ? 'badge warn' : 'badge muted';
}

export interface TargetFormValue {
  targetAmount: string | number | null;
  precision: string;
  date: string;
  expectedAmount: string | number | null;
  recurrenceMonths: string | number | null;
}

export interface TargetPayload {
  targetAmount: number | null;
  targetDate: string | null;
  targetDatePrecision: 'EXACT' | 'MONTH' | 'NONE';
  expectedAmount: number | null;
  recurrenceMonths: number | null;
}

const present = (value: unknown): boolean => String(value ?? '').trim() !== '';

/**
 * Arma el objetivo como lo espera el backend: RECURRING no envía `targetAmount` (el objetivo es el monto esperado) y exige monto esperado,
 * meses (1-120) y próxima fecha; el resto de tipos no admiten monto esperado ni meses. Fecha mensual -> primer día del mes. Sin fechas pasadas.
 */
export function buildTargetPayload(value: TargetFormValue, kind: FundKind | string, today: string = todayBogota(), checkPast = true): { payload: TargetPayload | null; errors: string[] } {
  const errors: string[] = [];
  const precision = (value.precision || 'NONE') as 'EXACT' | 'MONTH' | 'NONE';
  const recurring = kind === 'RECURRING';
  let targetDate: string | null = null;

  if (precision !== 'NONE') {
    if (!value.date) {
      errors.push('Indica la fecha objetivo o elige «Sin fecha».');
    } else {
      targetDate = precision === 'MONTH' ? `${value.date.slice(0, 7)}-01` : value.date;
      const floor = precision === 'MONTH' ? `${today.slice(0, 7)}-01` : today;
      if (checkPast && targetDate < floor) {
        errors.push('La fecha objetivo no puede estar en el pasado.');
      }
    }
  }
  if (recurring) {
    if (!isValidAmount(value.expectedAmount)) {
      errors.push('El monto esperado debe ser mayor que cero y tener como máximo 2 decimales.');
    }
    const months = Number(value.recurrenceMonths);
    if (!Number.isInteger(months) || months < 1 || months > 120) {
      errors.push('La recurrencia debe ser de 1 a 120 meses.');
    }
    if (precision === 'NONE') {
      errors.push('Un fondo periódico necesita la fecha de su próximo vencimiento.');
    }
  } else if (present(value.targetAmount) && !isValidAmount(value.targetAmount)) {
    errors.push('El objetivo debe ser mayor que cero y tener como máximo 2 decimales.');
  }
  if (errors.length) {
    return { payload: null, errors };
  }

  return {
    errors,
    payload: {
      targetAmount: !recurring && present(value.targetAmount) ? Number(value.targetAmount) : null,
      targetDate,
      targetDatePrecision: precision,
      expectedAmount: recurring ? Number(value.expectedAmount) : null,
      recurrenceMonths: recurring ? Number(value.recurrenceMonths) : null
    }
  };
}
