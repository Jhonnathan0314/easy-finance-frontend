# Enums

Use these exact string values.

## Global Roles

- `USER`
- `SUPER_ADMIN`

## Account Roles

- `ACCOUNT_ADMIN`
- `ACCOUNT_MEMBER`

## Account Status

- `ACTIVE`
- `INACTIVE`
- `ARCHIVED`

## Account Participant Status

- `ACTIVE`
- `INACTIVE`

## Catalog Status

- `ACTIVE`
- `INACTIVE`

## Category Type

- `EXPENSE`
- `INCOME`

## Payment Method Type

- `CASH`
- `BANK_ACCOUNT`
- `CREDIT_CARD`
- `DEBIT_CARD`
- `DIGITAL_WALLET`
- `OTHER`

## Expense Payment State

- `PENDING`
- `PARTIAL`
- `PAID`

## Expense Status

- `ACTIVE`
- `CANCELLED`

## Expense Type

- `SIMPLE`
- `INSTALLMENT`

## Expense Source Type

- `MANUAL`
- `IMPORT`
- `DEBT_PAYMENT`

## Debt State

- `ACTIVE`
- `PAID`
- `CANCELLED`

## Debt Source Type

- `MANUAL`
- `INSTALLMENT_EXPENSE`

## Debt Payment Type

- `INSTALLMENT`
- `CAPITAL_PAYMENT`

## Debt Payment Status

- `ACTIVE`
- `CANCELLED`

## Budget Status

- `ACTIVE`
- `CLOSED`
- `ARCHIVED`

## SubBudget Status

- `ACTIVE`
- `INACTIVE`

## SubBudget Source Type

- `MANUAL`
- `DEBT_DERIVED`

## BudgetImpact Status

- `ACTIVE`
- `PAID`
- `CANCELLED`

## BudgetImpact Source Type

- `DEBT_INSTALLMENT`

## Income Status

- `ACTIVE`
- `CANCELLED`

## Expense Import Batch Status

- `PREVIEW`
- `CONFIRMED`
- `CANCELLED`

## Import Row Error Codes

- `REQUIRED`
- `INVALID_DATE`
- `INVALID_AMOUNT`
- `CATEGORY_NOT_FOUND`
- `CATEGORY_INACTIVE`
- `CATEGORY_INVALID_TYPE`
- `PAYMENT_METHOD_NOT_FOUND`
- `PAYMENT_METHOD_INACTIVE`
- `INVALID_PAYMENT_STATE`
- `IMPORT_DEBT_PAYMENT_DEBT_REQUIRED`
- `IMPORT_DEBT_PAYMENT_TYPE_REQUIRED`
- `IMPORT_DEBT_PAYMENT_FIELDS_NOT_ALLOWED`
- `IMPORT_DEBT_NOT_FOUND`
- `IMPORT_DEBT_NOT_ACTIVE`
- `IMPORT_DEBT_PAYMENT_EXCEEDS_REMAINING_BALANCE`
- `IMPORT_DEBT_PAYMENT_TYPE_INVALID`
- `IMPORT_DEBT_PAYMENT_FLAG_INVALID`

## EF-04 installment purchase states

Four different concepts: record status (`status`: ACTIVE/CANCELLED), registered payment state (`paymentState`: historic value stored on the expense), derived financial state (`financialState`, read-only, calculated from the linked debt) and debt state (`installmentDebt.debtState`).

`ExpenseFinancialState`: `PENDING` (Pendiente), `PARTIALLY_PAID` (Parcialmente pagada), `SETTLED` (Liquidada), `NO_ACTIVE_OBLIGATION` (Sin obligación vigente), `REQUIRES_REVIEW` (Requiere revisión). Optional: older backends do not send it.

## EF-05 interest-only debts

`RepaymentMode`: `STANDARD` (Estándar: cuotas o sin cuotas) and `INTEREST_ONLY` (Interés periódico sin plazo). `STANDARD` replaces the earlier working value `SCHEDULED_INSTALLMENTS`; the frontend reads the old value (and a missing `repaymentMode`) as `STANDARD` but never sends it.

`CapitalMovementType`: `INITIAL_PRINCIPAL`, `ADDITIONAL_DISBURSEMENT`. `CapitalMovementStatus`: `ACTIVE`, `CANCELLED`. `DatePrecision`: `EXACT`, `APPROXIMATE`, `UNKNOWN`. `DebtPaymentKind` (derived): `INTEREST_ONLY`, `CAPITAL_ONLY`, `MIXED`.

`POST /accounts/{id}/debts/{debtId}/capital-movements` REQUIRES `idempotencyKey` (8-100 characters; a missing key returns 400 `VALIDATION_ERROR` with field `idempotencyKey`): same key and same content returns 200 with the existing movement; same key with different content returns 409 `CAPITAL_MOVEMENT_IDEMPOTENCY_CONFLICT`.

Capital movement `cashEffect` is restricted to `NONE` in EF-05 (the database CHECK also enforces it); EF-09 will extend it for cash inflows. Debt analytics (`monthly-summary`, `debt-summary`, `debt-analytics`) report CURRENT balances and states at `generatedAt`, not the balance at the close of the queried period.
