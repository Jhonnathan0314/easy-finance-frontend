import { newIdempotencyKey, IdempotencyKeyHolder, copText, todayBogota } from '../../features/receivables/receivable.utils';
import {
  FinancialAccountKind,
  FinancialAccountView,
  LinkView,
  LiquidityWarning,
  ReconciliationCause,
  TransferKind,
  UnassignedView
} from './liquidity.models';

export { IdempotencyKeyHolder, copText, newIdempotencyKey, todayBogota };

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

/** `PENDING_EF09` ya no se ofrece (los préstamos y cobros entran a la liquidez); se conserva su rótulo para conciliaciones anteriores. */
export const CAUSE_OPTIONS: ReconciliationCause[] = ['UNREGISTERED_MOVEMENT', 'TIMING', 'BANK_FEE', 'DATA_ERROR', 'OTHER'];

export function kindLabel(kind: string | null | undefined): string {
  return (kind && KIND_LABELS[kind]) || 'Cuenta';
}

export function sourceTypeLabel(type: string | null | undefined): string {
  return (type && SOURCE_TYPE_LABELS[type]) || 'Movimiento';
}

export function causeLabel(cause: string | null | undefined): string {
  return (cause && (CAUSE_LABELS as Record<string, string>)[cause]) || 'Sin causa indicada';
}

export function reconciliationStatusLabel(status: string | null | undefined): string {
  return (status && RECONCILIATION_STATUS_LABELS[status]) || 'Estado desconocido';
}

export function isLiquidKind(kind: FinancialAccountKind | string | null | undefined): boolean {
  return kind === 'CASH' || kind === 'BANK_ACCOUNT' || kind === 'DIGITAL_WALLET';
}

/** Tipo de transferencia derivado del destino (igual que el backend): hacia tarjeta es pago de pasivo; si no, entre activos. */
export function deriveTransferKind(from: Pick<FinancialAccountView, 'kind'> | null, to: Pick<FinancialAccountView, 'kind'> | null): { kind: TransferKind; subtype: 'CASH_WITHDRAWAL' | null } | null {
  if (!from || !to) {
    return null;
  }
  if (to.kind === 'CREDIT_CARD') {
    return { kind: 'LIABILITY_PAYMENT', subtype: null };
  }

  return { kind: 'ASSET_TRANSFER', subtype: to.kind === 'CASH' && from.kind !== 'CASH' ? 'CASH_WITHDRAWAL' : null };
}

/** MEMBER: solo entre cuentas financieras de las que es titular. ADMIN: cualquier par. */
export function canTransferBetween(
  role: string | null | undefined,
  participantId: number | null | undefined,
  from: Pick<FinancialAccountView, 'ownerParticipantId'> | null,
  to: Pick<FinancialAccountView, 'ownerParticipantId'> | null
): boolean {
  if (!from || !to) {
    return false;
  }
  if (role === 'ACCOUNT_ADMIN') {
    return true;
  }

  return participantId != null && from.ownerParticipantId === participantId && to.ownerParticipantId === participantId;
}

/** Compatibilidad medio de pago -> cuenta financiera (el backend valida; la UI solo ayuda a elegir). */
export function compatibleKinds(paymentMethodType: string | null | undefined): FinancialAccountKind[] | null {
  switch (paymentMethodType) {
    case 'CASH':
      return ['CASH'];
    case 'DEBIT_CARD':
    case 'DIGITAL_WALLET':
    case 'BANK_ACCOUNT':
      return ['BANK_ACCOUNT', 'DIGITAL_WALLET'];
    case 'CREDIT_CARD':
      return ['CREDIT_CARD'];
    default:
      return null;
  }
}

/** Avisos estructurales: solo si el backend trae `structuralWarnings` (EF-09 ya no declara «pendiente»). Nunca depende de los avisos de datos. */
export function hasStructuralWarning(structural: LiquidityWarning[] | null | undefined): boolean {
  return (structural?.length ?? 0) > 0;
}

/** Aviso de datos: solo por movimientos sin cuenta (conteo > 0 o `dataWarnings`). Nunca depende del aviso estructural. */
export function hasDataWarning(unassigned: UnassignedView | null | undefined, data: LiquidityWarning[] | null | undefined): boolean {
  return (unassigned?.count ?? 0) > 0 || (data?.length ?? 0) > 0;
}

export function unassignedText(unassigned: UnassignedView | null | undefined): string {
  const count = unassigned?.count ?? 0;
  const noun = count === 1 ? 'movimiento sin cuenta asignada' : 'movimientos sin cuenta asignada';

  return `${count} ${noun} por ${copText(Math.abs(unassigned?.amount ?? 0))}`;
}

export function ownerLabel(ownerParticipantId: number | null | undefined, names: ReadonlyMap<number, string>): string {
  if (ownerParticipantId == null) {
    return 'Hogar (compartida)';
  }

  return names.get(ownerParticipantId) ?? `Participante ${ownerParticipantId}`;
}

/** Cuenta financiera vinculada al medio de pago en `date` (vínculo ACTIVE vigente: desde ≤ fecha ≤ hasta o sin fin); `null` si no hay. */
export function resolveLinkedAccountId(history: readonly LinkView[], date: string): number | null {
  const link = history.find((item) => item.status === 'ACTIVE' && date >= item.effectiveFrom && (item.effectiveTo == null || date <= item.effectiveTo));

  return link?.financialAccountId ?? null;
}
