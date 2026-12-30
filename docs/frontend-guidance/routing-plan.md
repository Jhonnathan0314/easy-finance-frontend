# Enrutamiento

Estado real en `src/app/app.routes.ts` y `src/app/features/accounts/accounts.routes.ts` (todas las features son lazy con `loadChildren`).

```text
/login, /register                      (features/auth, públicas)
/app                                   (PrivateLayoutComponent, authGuard + authChildGuard)
/app/accounts                          listado/selección de cuentas
/app/dashboard, /app/profile
/app/accounts/:accountId/<sección>     (accountRouteGuard)
```

Secciones por cuenta: `quick-actions`, `dashboard`, `expenses`, `debts`, `receivables`, `liquidity`, `funds`, `assets`, `projects`, `net-worth`, `cards`, `financial-flows`, `forecasts`, `alerts`, `budgets`, `income`, `imports`, `exports`, `audit`, `catalogs`, `settings` y `settings/members`.

`/app/expenses|debts|budgets|income|imports` redirigen a `/app/accounts`; cualquier ruta desconocida redirige a `app/accounts`.

## Guards

- `core/guards/auth.guard.ts`: exige sesión en `/app/**`.
- `core/guards/account-route.guard.ts`: valida `accountId` numérico, selecciona la cuenta vía `AccountStore.selectAccountById` y carga la configuración de ciclos (`PeriodStore`) antes de montar la pantalla. Si la cuenta no existe o falla la carga, redirige a `/app/accounts`.
