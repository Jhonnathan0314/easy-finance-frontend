/* Diccionarios de texto del dominio: único lugar donde se redactan los nombres, estados y avisos visibles. */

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


export const RELATIONSHIP_LABELS: Record<string, string> = { FAMILY: 'Familiar', FRIEND: 'Amistad', OTHER: 'Otro' };

export const POLICY_LABELS: Record<string, string> = {
  UNKNOWN: 'Política de intereses desconocida',
  NONE: 'Sin intereses',
  FORGIVEN_FUTURE: 'Intereses futuros condonados'
};
