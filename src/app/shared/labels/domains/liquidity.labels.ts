/* Diccionarios de texto del dominio: único lugar donde se redactan los nombres, estados y avisos visibles. */
import { ReconciliationCause } from '../../../core/liquidity/liquidity.models';

export const KIND_LABELS: Readonly<Record<string, string>> = {
  CASH: 'Efectivo',
  BANK_ACCOUNT: 'Cuenta bancaria',
  DIGITAL_WALLET: 'Billetera digital',
  CREDIT_CARD: 'Tarjeta de crédito (pasivo)'
};

export const TRANSFER_KIND_LABELS: Readonly<Record<string, string>> = {
  ASSET_TRANSFER: 'Transferencia entre cuentas',
  LIABILITY_PAYMENT: 'Pago de tarjeta (pasivo)'
};

export const SOURCE_TYPE_LABELS: Readonly<Record<string, string>> = {
  INCOME: 'Ingreso',
  EXPENSE: 'Gasto',
  DEBT_PAYMENT: 'Pago de deuda',
  TRANSFER_OUT: 'Transferencia enviada',
  TRANSFER_IN: 'Transferencia recibida',
  EXPENSE_CHARGE: 'Compra con tarjeta',
  CARD_PAYMENT: 'Pago de tarjeta',
  // EF-09: préstamos recibidos, dinero prestado y cobros entran a la liquidez
  LOAN_DISBURSEMENT: 'Préstamo recibido',
  RECEIVABLE_DISBURSEMENT: 'Dinero prestado',
  RECEIVABLE_COLLECTION: 'Cobro de dinero prestado',
  DEBT_PAYMENT_CHARGE: 'Pago de deuda con tarjeta',
  RECEIVABLE_DISBURSEMENT_CHARGE: 'Dinero prestado con tarjeta',
  LOAN_DISBURSEMENT_PAYMENT: 'Préstamo recibido en tarjeta (reduce la deuda)',
  RECEIVABLE_COLLECTION_PAYMENT: 'Cobro recibido en tarjeta (reduce la deuda)'
};

export const RECONCILIATION_STATUS_LABELS: Readonly<Record<string, string>> = {
  MATCHED: 'Cuadra',
  DIFFERENCE_OPEN: 'Diferencia abierta',
  DIFFERENCE_EXPLAINED: 'Diferencia explicada',
  CANCELLED: 'Anulada'
};

export const CAUSE_LABELS: Readonly<Record<ReconciliationCause, string>> = {
  UNREGISTERED_MOVEMENT: 'Movimiento no registrado',
  TIMING: 'Diferencia de fechas (tránsito)',
  BANK_FEE: 'Comisión o cargo bancario',
  PENDING_EF09: 'Préstamos o cobros no registrados (causa heredada)',
  DATA_ERROR: 'Error en los datos',
  OTHER: 'Otra causa'
};

