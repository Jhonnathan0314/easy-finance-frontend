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
export type BudgetStatus = 'ACTIVE' | 'CLOSED' | 'ARCHIVED';
export type SubBudgetStatus = 'ACTIVE' | 'INACTIVE';
export type SubBudgetSourceType = 'MANUAL' | 'DEBT_DERIVED';
export type BudgetImpactStatus = 'ACTIVE' | 'PAID' | 'CANCELLED';
export type BudgetImpactSourceType = 'DEBT_INSTALLMENT';
export type IncomeStatus = 'ACTIVE' | 'CANCELLED';
export type ExpenseImportStatus = 'PREVIEW' | 'CONFIRMED' | 'CANCELLED';
