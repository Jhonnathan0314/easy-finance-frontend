import { UNRECOGNIZED_TEXT } from '../labels/labels';

const ENUM_LABELS: Record<string, string> = {
  ACTIVE: 'Activo',
  INACTIVE: 'Inactivo',
  CANCELLED: 'Cancelado',
  ARCHIVED: 'Archivada',
  CLOSED: 'Cerrado',
  PAID: 'Pagado',
  PENDING: 'Pendiente',
  PARTIAL: 'Parcial',
  IN_POCKET: 'En bolsillo',
  PARTIALLY_PAID: 'Parcialmente pagada',
  SETTLED: 'Liquidada',
  NO_ACTIVE_OBLIGATION: 'Sin obligación vigente',
  REQUIRES_REVIEW: 'Requiere revisión',
  SIMPLE: 'Simple',
  INSTALLMENT: 'En cuotas',
  ACCOUNT_ADMIN: 'Administrador',
  ACCOUNT_MEMBER: 'Miembro',
  MANUAL: 'Manual',
  IMPORT: 'Importado',
  DEBT_PAYMENT: 'Pago de deuda',
  DEBT_DERIVED: 'Derivado de deuda',
  INSTALLMENT_EXPENSE: 'Gasto en cuotas',
  DEBT_INSTALLMENT: 'Cuota de deuda',
  CAPITAL_PAYMENT: 'Abono a capital',
  STANDARD: 'Estándar (cuotas o sin cuotas)',
  SCHEDULED_INSTALLMENTS: 'Estándar (cuotas o sin cuotas)',
  INTEREST_ONLY: 'Interés periódico sin plazo',
  CAPITAL_ONLY: 'Abono a capital',
  MIXED: 'Mixto',
  INITIAL_PRINCIPAL: 'Capital inicial',
  ADDITIONAL_DISBURSEMENT: 'Ampliación de capital',
  EXACT: 'Exacta',
  APPROXIMATE: 'Aproximada',
  UNKNOWN: 'Desconocida',
  EXPENSE: 'Gasto',
  INCOME: 'Ingreso',
  PREVIEW: 'Previsualización',
  CONFIRMED: 'Confirmado',
  USER: 'Usuario',
  SUPER_ADMIN: 'Super administrador',
  CASH: 'Efectivo',
  BANK_ACCOUNT: 'Cuenta bancaria',
  CREDIT_CARD: 'Tarjeta de crédito',
  DEBIT_CARD: 'Tarjeta débito',
  DIGITAL_WALLET: 'Billetera digital',
  OTHER: 'Otro',
  DAY: 'Día',
  WEEK: 'Semana',
  MONTH: 'Mes',
  YEAR: 'Año'
};

export function enumLabel(value: string | null | undefined): string {
  if (!value) {
    return '';
  }

  const label = ENUM_LABELS[value];
  if (label) {
    return label;
  }

  // Un código con guion bajo (`ON_HOLD`) es técnico: nunca se muestra crudo.
  if (/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/.test(value)) {
    return UNRECOGNIZED_TEXT;
  }

  return value;
}
