import { CapitalMovementResponse, DebtPaymentResponseDto, DebtResponseDto } from '../../../shared/models';

/** Fixtures sintéticos de EF-05 (30 M + 20 M, 50 M pendientes, tasa mensual 1 %). */
export const interestOnlyDebt: DebtResponseDto = {
  id: 5,
  accountId: 1,
  participantId: 7,
  originExpenseId: null,
  sourceType: 'MANUAL',
  name: 'Prestamo sintetico',
  description: null,
  totalAmount: 50000000,
  totalCurrency: 'COP',
  scheduledTotalAmount: 50000000,
  remainingAmount: 50000000,
  remainingCurrency: 'COP',
  installmentCount: null,
  installmentAmount: null,
  installmentCurrency: null,
  startDate: '2026-02-28',
  endDate: null,
  state: 'ACTIVE',
  notes: null,
  createdAt: '',
  updatedAt: '',
  repaymentMode: 'INTEREST_ONLY',
  periodicInterestRate: 0.01,
  interestPeriod: 'MONTHLY',
  originatedOn: null,
  interest: {
    expectedInterestPerPeriod: 500000,
    nominalAnnualRate: 0.12,
    effectiveAnnualRate: 0.126825,
    interestPaidTotal: 6100000,
    interestPaymentsCount: 15,
    lastInterestPaymentDate: '2026-12-01'
  },
  capital: {
    initialPrincipal: 30000000,
    additionalDisbursementsTotal: 20000000,
    totalDisbursed: 50000000,
    capitalAmortized: 0,
    pendingCapital: 50000000,
    consistent: true
  }
};

export const initialMovement: CapitalMovementResponse = {
  id: 1,
  debtId: 5,
  movementType: 'INITIAL_PRINCIPAL',
  amount: 30000000,
  currency: 'COP',
  movementDate: null,
  datePrecision: 'UNKNOWN',
  cashEffect: 'NONE',
  status: 'ACTIVE',
  notes: 'Mediados de 2024',
  createdAt: ''
};

export const additionalMovement: CapitalMovementResponse = {
  id: 2,
  debtId: 5,
  movementType: 'ADDITIONAL_DISBURSEMENT',
  amount: 20000000,
  currency: 'COP',
  movementDate: '2025-12-01',
  datePrecision: 'APPROXIMATE',
  cashEffect: 'NONE',
  status: 'ACTIVE',
  notes: 'Diciembre 2025',
  createdAt: ''
};

export const interestPayment: DebtPaymentResponseDto = {
  id: 11,
  accountId: 1,
  debtId: 5,
  participantId: 7,
  paymentType: 'INSTALLMENT',
  amount: 500000,
  capitalAmount: 0,
  interestAmount: 500000,
  currency: 'COP',
  paymentDate: '2026-12-01',
  notes: null,
  status: 'ACTIVE',
  createdAt: '',
  updatedAt: '',
  paymentKind: 'INTEREST_ONLY'
};
