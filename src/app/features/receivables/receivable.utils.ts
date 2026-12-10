import { AbstractControl, ValidationErrors } from '@angular/forms';

import {
  CashNoneReason,
  PartialDateView,
  RecCashEffect,
  RecDatePrecision,
  RecMovementType,
  ReceivableState
} from '../../shared/models';
import { newIdempotencyKey } from '../debts/interest-only/interest-only.utils';

export { newIdempotencyKey };

export const MAX_AMOUNT = 999_999_999_999.99;

/** Mantiene una clave de idempotencia por intento de formulario: se reutiliza en reintentos y se renueva solo al editar. */
export class IdempotencyKeyHolder {
  private value = newIdempotencyKey();

  get current(): string {
    return this.value;
  }

  renew(): void {
    this.value = newIdempotencyKey();
  }
}

/** Fecha de hoy (yyyy-MM-dd) en America/Bogota, para `max` de los selectores y para rechazar fechas futuras. */
export function todayBogota(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/**
 * Texto de una fecha parcial. Nunca convierte una precisión MONTH/YEAR en fecha exacta ni inventa una fecha.
 * UNKNOWN o ausente -> «Sin fecha».
 */
export function partialDateText(value: PartialDateView | null | undefined): string {
  const precision = value?.precision ?? 'UNKNOWN';
  const date = value?.date ?? null;

  if (precision === 'UNKNOWN' || !date) {
    return 'Sin fecha';
  }

  const [year, month] = date.split('-');
  const monthIndex = Number(month) - 1;

  if (precision === 'YEAR') {
    return `${year} (solo año)`;
  }

  if (precision === 'MONTH') {
    return `${MONTHS_ES[monthIndex] ?? month} ${year} (solo mes)`;
  }

  return date;
}

/** Texto del importe en COP, siempre con 2 decimales (nunca redondea a pesos enteros en silencio). */
export function copText(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return 'No informado';
  }

  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

/** Importe COP válido: número ≥ 0, ≤ 999.999.999.999,99 y con 2 decimales como máximo (sin redondear). */
export function isValidCopAmount(value: unknown, options: { allowZero?: boolean } = {}): boolean {
  if (value === null || value === undefined || value === '') {
    return false;
  }

  const text = String(value).trim().replace(',', '.');

  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return false;
  }

  const numeric = Number(text);

  return numeric <= MAX_AMOUNT && (options.allowZero ? numeric >= 0 : numeric > 0);
}

export function copAmountValidator(options: { allowZero?: boolean; required?: boolean } = {}) {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value;

    if (value === null || value === undefined || value === '') {
      return options.required === false ? null : { amount: true };
    }

    return isValidCopAmount(value, options) ? null : { amount: true };
  };
}

export function toAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  return Number(String(value).trim().replace(',', '.'));
}

/** Fecha opcional con precisión: UNKNOWN -> null; MONTH/YEAR se envían tal cual (el backend las normaliza). */
export function dateForPrecision(date: string | null | undefined, precision: RecDatePrecision): string | null {
  if (precision === 'UNKNOWN' || !date) {
    return null;
  }

  // Un <input type="month"> da yyyy-MM y uno numérico de año da yyyy: se completan sin inventar día/mes visible.
  if (precision === 'MONTH') {
    return /^\d{4}-\d{2}$/.test(date) ? `${date}-01` : date;
  }

  if (precision === 'YEAR') {
    return /^\d{4}$/.test(date) ? `${date}-01-01` : date;
  }

  return date;
}

export function isFutureDate(date: string | null | undefined, today: string = todayBogota()): boolean {
  if (!date) {
    return false;
  }

  const normalized = /^\d{4}-\d{2}$/.test(date) ? `${date}-01` : /^\d{4}$/.test(date) ? `${date}-01-01` : date;

  return normalized > today;
}

export interface MovementFormValue {
  capitalAmount: unknown;
  interestAmount: unknown;
  datePrecision: RecDatePrecision;
  date: string;
  cashEffect: RecCashEffect;
  cashNoneReason: CashNoneReason | '';
  paymentMethodId: string | number | null;
  participantId: string | number | null;
  notes: string;
  referenceKind: string;
  referenceId: unknown;
  referenceText: string;
}

/** Errores de cliente de un movimiento (mismo criterio que el contrato; el servidor decide siempre). */
export function movementErrors(value: MovementFormValue, type: RecMovementType, today: string = todayBogota()): string[] {
  const errors: string[] = [];
  const isCollection = type === 'COLLECTION';
  const capital = value.capitalAmount;
  const interest = value.interestAmount;

  if (isCollection) {
    if (!isValidCopAmount(capital, { allowZero: true }) || !isValidCopAmount(interest, { allowZero: true })) {
      errors.push('Indica capital e interés con un máximo de 2 decimales (puedes poner 0 en uno de ellos).');
    } else if (toAmount(capital) === 0 && toAmount(interest) === 0) {
      errors.push('El cobro debe tener capital o interés mayor que cero.');
    }
  } else if (!isValidCopAmount(capital)) {
    errors.push('El capital debe ser mayor que cero, con un máximo de 2 decimales.');
  }

  if (value.datePrecision !== 'UNKNOWN') {
    if (!value.date) {
      errors.push(value.datePrecision === 'EXACT' ? 'Indica la fecha exacta, o elige «Sin fecha».' : 'Indica el mes o el año, o elige «Sin fecha».');
    } else if (isFutureDate(value.date, today)) {
      errors.push('La fecha no puede ser futura.');
    }
  }

  if (type === 'OPENING_BALANCE') {
    return errors;
  }

  if (value.cashEffect === 'NONE') {
    if (!value.cashNoneReason) {
      errors.push('Indica por qué no hay efecto de caja.');
    }

    if (value.cashNoneReason === 'NON_CASH' && value.notes.trim().length < 5) {
      errors.push('Si no fue en efectivo, justifícalo en las notas (mínimo 5 caracteres).');
    }

    if (value.cashNoneReason === 'ALREADY_RECORDED_ELSEWHERE') {
      if (!value.referenceKind) {
        errors.push('Indica la referencia: gasto, ingreso o documento externo.');
      } else if (value.referenceKind === 'EXTERNAL_DOCUMENT') {
        const length = value.referenceText.trim().length;
        if (length < 5 || length > 200) {
          errors.push('La descripción del documento externo debe tener entre 5 y 200 caracteres.');
        }
      } else if (!/^\d+$/.test(String(value.referenceId ?? '').trim()) || Number(value.referenceId) <= 0) {
        errors.push('Indica el número del gasto o ingreso de Easy Finance.');
      }
    }
  } else {
    if (value.datePrecision !== 'EXACT') {
      errors.push('Un movimiento con efecto de caja necesita fecha exacta.');
    }

    if (!value.paymentMethodId) {
      errors.push('Elige el medio de pago.');
    }

    if (!value.participantId) {
      errors.push('Elige el participante.');
    }
  }

  return errors;
}

export function stateLabel(state: ReceivableState | null | undefined): string {
  switch (state) {
    case 'ACTIVE':
      return 'Activa';
    case 'PAID':
      return 'Saldada';
    case 'CANCELLED':
      return 'Anulada';
    default:
      return '';
  }
}

export const MOVEMENT_TYPE_LABELS: Readonly<Record<string, string>> = {
  OPENING_BALANCE: 'Saldo de apertura',
  DISBURSEMENT: 'Desembolso',
  COLLECTION: 'Cobro'
};

export const CASH_EFFECT_LABELS: Readonly<Record<string, string>> = {
  NONE: 'Sin efecto de caja',
  CASH_OUTFLOW: 'Sale de caja',
  CASH_INFLOW: 'Entra a caja'
};

export const CASH_NONE_REASON_LABELS: Readonly<Record<string, string>> = {
  ALREADY_RECORDED_ELSEWHERE: 'Ya registrado en otro lugar',
  NON_CASH: 'No fue en efectivo',
  HISTORICAL_PRE_REGISTRATION: 'Histórico anterior al registro'
};

export const CASH_REFERENCE_LABELS: Readonly<Record<string, string>> = {
  EF_EXPENSE: 'Gasto de Easy Finance',
  EF_INCOME: 'Ingreso de Easy Finance',
  EXTERNAL_DOCUMENT: 'Documento externo'
};

export const CASH_GENERAL_FLOW_NOTICE =
  'El efecto de caja queda registrado en este movimiento, pero todavía NO se incluye en el flujo de caja general ni en los resúmenes mensuales.';

export const NOT_LIQUIDITY_NOTICE = 'Las cuentas por cobrar no son liquidez, dinero disponible ni saldo bancario, y no se compensan con tus deudas.';
