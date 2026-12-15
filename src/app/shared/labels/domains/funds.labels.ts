/* Diccionarios de texto del dominio: único lugar donde se redactan los nombres, estados y avisos visibles. */

export const KIND_LABELS: Readonly<Record<string, string>> = {
  FUTURE_EXPENSE: 'Gasto futuro',
  RECURRING: 'Periódico',
  CONTINGENCY: 'Imprevistos'
};

export { SCOPE_LABELS } from './common.labels';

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

/** Textos de las advertencias de datos de fondos. */
export const FUND_WARNING_TEXTS: Readonly<Record<string, string>> = {
  RESERVE_RELEASED_BY_CLOSE:
    'Fondo cerrado con saldo: su dinero dejó de estar reservado y cuenta como libre. El saldo y los movimientos se conservan; si reabres el fondo, la reserva se restaura.',
  OVER_RESERVED:
    'Sobre-reserva: lo reservado en fondos supera el dinero líquido. No se bloquea ni se ajusta nada; puede que parte del dinero se haya gastado sin pasar por el fondo.',
  FUND_REFERENCE_EXCEEDS_RECORD: 'Las utilizaciones o aportes que referencian un gasto o una transferencia suman más que el importe del registro. Los datos no se modificaron; revísalos.',
  FUND_REFERENCE_RECORD_UNAVAILABLE: 'Un movimiento del fondo referencia un gasto o una transferencia que ya no está activa. Los datos no se modificaron; revísalos.'
};

