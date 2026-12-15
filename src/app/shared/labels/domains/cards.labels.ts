/* Diccionarios de texto del dominio: único lugar donde se redactan los nombres, estados y avisos visibles. */
import { CardReconciliationCause } from '../../../core/cards/cards.models';

export const BASIS_LABELS: Readonly<Record<string, string>> = {
  CALCULATED: 'Calculado',
  DECLARED: 'Declarado',
  ESTIMATED: 'Estimado',
  NOT_ESTIMABLE: 'No estimable'
};

export const PERIOD_STATUS_LABELS: Readonly<Record<string, string>> = {
  OPEN: 'Abierto (por facturar)',
  BILLED: 'Facturado',
  PARTIALLY_PAID: 'Pagado parcialmente',
  PAID: 'Pagado',
  OVERDUE: 'Con fecha límite vencida'
};

/** Textos de `overdueKind`: informan un saldo facturado sin pagar tras la fecha límite; NO afirman mora bancaria ni calculan interés. */
export const OVERDUE_KIND_TEXTS: Readonly<Record<string, string>> = {
  BELOW_MINIMUM: 'Los pagos aplicados no cubren el pago mínimo declarado y la fecha límite ya pasó (según la aplicación estimada de pagos).',
  ABOVE_MINIMUM_BELOW_TOTAL:
    'El pago mínimo declarado está cubierto pero no el pago total facturado. No es mora; el banco podría cobrar intereses (esta aplicación no los calcula).',
  MINIMUM_UNKNOWN: 'Hay saldo facturado sin pagar tras la fecha límite. No hay pago mínimo declarado, por eso no se puede decir si el mínimo está cubierto (estimado).'
};

export const OVERDUE_KIND_LABELS: Readonly<Record<string, string>> = {
  BELOW_MINIMUM: 'Por debajo del mínimo declarado',
  ABOVE_MINIMUM_BELOW_TOTAL: 'Mínimo cubierto, total sin cubrir',
  MINIMUM_UNKNOWN: 'Mínimo no declarado'
};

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

export const OPENING_STATUS_LABELS: Readonly<Record<string, string>> = {
  OK: 'La apertura en Cuentas financieras coincide con el saldo revolvente',
  CARD_OPENING_MISMATCH: 'La apertura en Cuentas financieras difiere del saldo revolvente',
  NOT_INITIALIZED: 'La tarjeta no tiene apertura en Cuentas financieras',
  CARD_OPENING_COMPOSITION_MISSING: 'Falta la composición de apertura'
};

export const CUT_RULE_LABELS: Readonly<Record<string, string>> = { FIXED_DAY: 'Día fijo del mes', PER_STATEMENT: 'Según cada extracto' };

export const DUE_RULE_LABELS: Readonly<Record<string, string>> = {
  DAYS_AFTER_CUT: 'Días después del corte',
  FIXED_DAY: 'Día fijo del mes',
  PER_STATEMENT: 'Según cada extracto'
};

export const LINK_COUNT_LABELS: ReadonlyArray<readonly [string, string]> = [
  ['expenses', 'gastos'],
  ['installmentDebts', 'deudas a cuotas'],
  ['cardMovements', 'movimientos de tarjeta'],
  ['statements', 'extractos'],
  ['openingCompositions', 'composiciones de apertura']
];

/** Textos de las advertencias (avisos de datos y limitaciones) de tarjetas. Ninguno afirma mora bancaria ni calcula intereses. */
export const CARD_WARNING_TEXTS: Readonly<Record<string, string>> = {
  CARD_TERMS_MISSING: 'No hay condiciones declaradas: no se pueden estimar fechas de corte y pago ni el cupo. Solo se muestran extractos declarados y cifras calculadas.',
  CARD_OPENING_COMPOSITION_MISSING: 'Falta la composición de apertura: el capital de las compras a cuotas podría contarse dos veces. Decláralo para separar capital de cuotas y saldo revolvente.',
  CARD_OPENING_MISMATCH: 'La apertura de la tarjeta en Cuentas financieras debería ser el saldo revolvente de la composición y difiere. No se ajusta nada automáticamente.',
  INSTALLMENT_CAPITAL_EXCEEDS_DECLARED_TOTAL: 'El capital de cuotas supera el total declarado de la apertura: revisa las deudas ligadas a la tarjeta o su medio de pago.',
  INACTIVE_CARD_WITH_BALANCE: 'Tarjeta inactiva con deuda residual: sigue contando en el pasivo, la posición y las obligaciones.',
  STATEMENT_COMPONENTS_INCONSISTENT: 'Los componentes declarados no suman el total del extracto. No se rechaza (manda el banco): revisa si digitaste bien algún componente.',
  STATEMENT_BEFORE_OPENING: 'El extracto empieza antes de la apertura de la tarjeta: es un extracto declarado de solo lectura y no se puede conciliar.',
  STATEMENT_CANCELLED: 'El extracto está anulado.',
  OVER_LIMIT: 'El utilizado estimado supera el cupo declarado.',
  TRANSITION_BILLING_PERIOD: 'Período de transición: cambió el día de corte, por eso este período no dura un mes completo.',
  SHORT_BILLING_PERIOD: 'Período de facturación corto (menos de 20 días).',
  LONG_BILLING_PERIOD: 'Período de facturación largo (más de 35 días).',
  CUT_DATE_DIFFERS_FROM_RULE: 'El corte declarado difiere del que da la regla de condiciones (informativo; prevalece la fecha declarada).',
  UNCLASSIFIED_CARD_CREDIT: 'Crédito de tarjeta sin clasificar: baja la deuda sin ser ingreso ni consumo.',
  CARD_CHARGE_CLASSIFICATION_PENDING: 'Cargo sin clasificar con precisión: se trata como consumo no financiero hasta que lo reclasifiques.',
  ACCOUNT_NOT_INITIALIZED: 'La tarjeta no tiene saldo de apertura: no se puede calcular nada.',
  CLOSING_OVERLAPS_STATEMENT: 'El rango de este cierre se cruza con un extracto declarado. El cierre solo cambia el estado de pago de los gastos: no crea pagos ni modifica la deuda de la tarjeta.',
  UNASSIGNED_MOVEMENTS: 'Hay movimientos sin cuenta financiera asignada.'
};

