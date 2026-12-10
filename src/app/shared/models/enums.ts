export type GlobalRole = 'USER' | 'SUPER_ADMIN';
export type AccountRole = 'ACCOUNT_ADMIN' | 'ACCOUNT_MEMBER';
export type AccountStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
export type AccountParticipantStatus = 'ACTIVE' | 'INACTIVE';
export type CatalogStatus = 'ACTIVE' | 'INACTIVE';
export type CategoryType = 'EXPENSE' | 'INCOME';
export type PaymentMethodType = 'CASH' | 'BANK_ACCOUNT' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'DIGITAL_WALLET' | 'OTHER';
export type ExpensePaymentState = 'PENDING' | 'PARTIAL' | 'IN_POCKET' | 'PAID';
export type ExpenseStatus = 'ACTIVE' | 'CANCELLED';
/** UI filter for the record state: ALL = includeCancelled=true (no status). */
export type ExpenseRecordState = ExpenseStatus | 'ALL';
/** EF-04: estado financiero derivado de una compra a cuotas (no se persiste ni se edita). */
export type ExpenseFinancialState = 'PENDING' | 'PARTIALLY_PAID' | 'SETTLED' | 'NO_ACTIVE_OBLIGATION' | 'REQUIRES_REVIEW';
export type ExpenseType = 'SIMPLE' | 'INSTALLMENT';
export type ExpenseSourceType = 'MANUAL' | 'IMPORT' | 'DEBT_PAYMENT';
export type DebtState = 'ACTIVE' | 'PAID' | 'CANCELLED';
export type DebtSourceType = 'MANUAL' | 'INSTALLMENT_EXPENSE';
export type DebtPaymentType = 'INSTALLMENT' | 'CAPITAL_PAYMENT';
export type DebtPaymentStatus = 'ACTIVE' | 'CANCELLED';
/** EF-05: modalidad de pago de una deuda. Ausente = STANDARD. */
export type RepaymentMode = 'STANDARD' | 'INTEREST_ONLY';
/** Valor histórico (renombrado a STANDARD). Solo se tolera al leer respuestas; nunca se envía. */
export type LegacyRepaymentMode = 'SCHEDULED_INSTALLMENTS';
export type InterestPeriod = 'MONTHLY';
export type DebtPaymentKind = 'INTEREST_ONLY' | 'CAPITAL_ONLY' | 'MIXED';
export type CapitalMovementType = 'INITIAL_PRINCIPAL' | 'ADDITIONAL_DISBURSEMENT';
export type CapitalMovementStatus = 'ACTIVE' | 'CANCELLED';
export type DatePrecision = 'EXACT' | 'APPROXIMATE' | 'UNKNOWN';
export type CapitalCashEffect = 'NONE' | 'CASH_INFLOW';
export type BudgetStatus = 'ACTIVE' | 'CLOSED' | 'ARCHIVED';
export type SubBudgetStatus = 'ACTIVE' | 'INACTIVE';
export type SubBudgetSourceType = 'MANUAL' | 'DEBT_DERIVED';
export type BudgetImpactStatus = 'ACTIVE' | 'PAID' | 'CANCELLED';
export type BudgetImpactSourceType = 'DEBT_INSTALLMENT';
export type IncomeStatus = 'ACTIVE' | 'CANCELLED';
export type ExpenseImportStatus = 'PREVIEW' | 'CONFIRMED' | 'CANCELLED';
