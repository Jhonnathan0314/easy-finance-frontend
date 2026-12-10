# State Management Plan

## Auth State

Fields:

- `accessToken`
- `expiresAt`
- `user`
- `isAuthenticated`

Actions:

- register
- login
- logout
- load current user
- handle token expired

## Selected Account State

Fields:

- `accounts`
- `selectedAccountId`
- `selectedAccount`
- `currentUserRole`

Persist selected account ID in local storage only as a convenience. Always validate by refetching account/list after login.

## Catalog Cache

Cache active categories and payment methods by account:

- expense categories
- income categories
- payment methods

Invalidate after create/update/deactivate.

## Feature Filter State

Filters are persisted per feature and per account in `localStorage` through a shared `FeatureFilterStorageService`
(`getFilters`/`setFilters`/`clearFilters`), under the key `easyFinance.filters.<feature>.<accountId>`:

- expenses filters
- debt filters
- budget year/month
- income filters
- analytics date ranges
- import batch ID/status

This makes filters durable across reloads/navigation for the same browser, but they are not currently shareable
through the URL (no query params are read or written for these filters). Using query params for shareable table
filters remains a possible future improvement, not the current behavior.

## Loading And Errors

Use a small global HTTP pending indicator and feature-level loading states.

Map backend errors by `code` first, status second.


## EF-03: conciliación de gastos con pagos de deuda (nota)

Base: `/api/v1/accounts/{a}/debts/{d}/payments`. Tipos en `shared/models/reconciliation.models.ts`; llamadas en `DebtsApiService`/`DebtsStore`.

- `GET /{p}/reconciliation-candidates?from&to` — candidatos para un pago existente.
- `GET /reconciliation-candidates?paymentDate&capitalAmount[&interestAmount&paymentType&participantId&from&to]` — candidatos para un pago **aún no registrado** (`paymentDate` y `capitalAmount` obligatorios). Misma respuesta. La UI **no** calcula elegibilidad ni diferencias: muestra lo que devuelve el servidor (`eligible`, `blockingReasons`, diferencias). La ventana ±10 días es solo la búsqueda inicial; el usuario puede editar `from/to` o pulsar «Ampliar rango». Sin tolerancias automáticas de importe.
- `POST /{p}/reconciliation-preview` y `POST /reconciliation-preview` (con `proposedPayment`) — preview con `previewFingerprint`. Si el tratamiento es obligatorio y no se ha elegido, importes e impacto son provisionales.
- `PUT /{p}/reconciled-expense` — confirma (`reason` 5–500, `acknowledgedDifferences` = `requiredAcknowledgements`, `previewFingerprint`). 409 `RECONCILIATION_PREVIEW_STALE`: descartar confirmaciones y repetir el preview.
- `GET /{p}/reconciled-expense` — vínculo vigente.
- `POST /{p}/reconciled-expense/unlink` — body `{reason, expenseId, reconciledAt}`: `expenseId` y `reconciledAt` salen del vínculo que el usuario está viendo (se envía el string tal cual). 409 `RECONCILIATION_LINK_STALE`: «La conciliación cambió mientras la revisabas; vuelve a abrirla» y se recarga el detalle.
- `GET /duplicate-check?paymentDate&amount` — advertencia informativa, nunca bloquea.
- Analíticas: `reconciliation` en resúmenes mensual y de flujo de caja; los cinco campos son informativos y no necesariamente acumulables. Vincular/desvincular invalida la caché de analíticas.
