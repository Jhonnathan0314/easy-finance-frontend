/* Diccionarios de texto del dominio: único lugar donde se redactan los nombres, estados y avisos visibles. */
import { CARD_WARNING_TEXTS } from './cards.labels';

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

export const COMPLETENESS_LABELS: Readonly<Record<string, string>> = {
  COMPLETE: 'Cobertura completa',
  PARTIAL: 'Cobertura parcial',
  PARTIAL_EF09_PENDING: 'Cobertura parcial (registro anterior a la actualización de flujos financieros)'
};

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

export const CASH_SECTION_LABELS: Readonly<Record<string, string>> = {
  OPERATING: 'Operativo',
  FINANCING: 'Financiación',
  LENDING: 'Préstamos otorgados',
  FINANCIAL_INCOME: 'Ingreso financiero',
  TRANSFER: 'Transferencias',
  NONE: 'Sin caja'
};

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

export const EXPLANATION_LABELS: Readonly<Record<string, string>> = {
  UNASSIGNED_MOVEMENTS: 'Movimientos sin cuenta financiera asignada',
  MOVEMENTS_NOT_COVERED_BY_BALANCES: 'Movimientos que los saldos no cubren (sin fecha exacta o anteriores a la apertura)',
  NON_CASH_MOVEMENTS: 'Movimientos sin efecto de caja'
};

export const COVERAGE_LABELS: Readonly<Record<string, string>> = {
  FULL_RANGE: 'todo el rango',
  FROM_CUTOFF: 'desde el corte de saldos de apertura',
  NONE: 'sin cobertura (ninguna cuenta con apertura)',
  AVAILABLE: 'disponible',
  UNAVAILABLE: 'no disponible',
  EXACT_DATED_CHANGES_ONLY: 'solo cambios con fecha exacta'
};

