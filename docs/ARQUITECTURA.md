# Arquitectura del frontend

Angular 21 standalone, sin NgModules. Punto de entrada: `src/main.ts` → `AppComponent` (`src/app/app.component.ts`), con la configuración global en `src/app/app.config.ts`.

## Estructura de carpetas

```text
src/app/
  core/      servicios singleton y estado por dominio
  features/  pantallas por funcionalidad (rutas lazy)
  shared/    piezas reutilizables sin lógica de dominio
src/environments/   environment.ts | environment.local.ts | environment.prod.ts
src/styles.scss     estilos globales y tokens de diseño
```

- `core/`: un subdirectorio por dominio (`accounts`, `expenses`, `debts`, `budgets`, `income`, `receivables`, `liquidity`, `funds`, `assets`, `projects`, `net-worth`, `cards`, `financial-flows`, `forecasts`, `alerts`, `analytics`, `imports`, `exports`, `audit`, `catalogs`, `periods`, `notes`, `automation`, `filters`) con `*-api.service.ts` y, cuando hay estado, `*.store.ts`. Además: `auth`, `http`, `guards`, `layout`, `state`, `theme`, `errors`.
- `features/`: una carpeta por área, con su `*.routes.ts` y componentes de página. Incluye `quick-actions`, `profile` y `dashboard`.
- `shared/`: `dialog` (servicio y host de diálogos, ayuda contextual, acciones con confirmación), `format` (pipes y utilidades de formato), `labels` (diccionarios de etiquetas en español), `models` (interfaces de la API, `enums.ts`) y `ui` (icono, selector múltiple, selector de periodo, utilidades de foco y scroll).

## Enrutamiento

Definido en `app/app.routes.ts`; detalle en [`frontend-guidance/routing-plan.md`](frontend-guidance/routing-plan.md).

- Rutas públicas de `features/auth` (`/login`, `/register`).
- `/app` usa `PrivateLayoutComponent` protegido por `authGuard`/`authChildGuard`.
- Las secciones de negocio cuelgan de `/app/accounts/:accountId/...` (`features/accounts/accounts.routes.ts`), todas con `accountRouteGuard` y `loadChildren`.
- Se usa `withComponentInputBinding()` (parámetros de ruta como `input`) y restauración de scroll.

## Estado

Signals en stores `providedIn: 'root'`, sin librería externa. Documento de referencia: [`frontend-guidance/state-management-plan.md`](frontend-guidance/state-management-plan.md).

- `AuthStore`: sesión, `bootstrapSession()` (se ejecuta en `provideAppInitializer`, rehidrata vía `/auth/me`) y `refreshAccessToken()`. La sesión se persiste en `localStorage` (`AuthStorageService`).
- `AccountStore`: cuentas y cuenta seleccionada (persistida).
- `PeriodStore`: configuración de ciclos; se asegura en `accountRouteGuard` y nunca bloquea la navegación.
- Stores por dominio (`ExpensesStore`, `DebtsStore`, `BudgetsStore`, etc.) con carga, errores y refresco tras mutaciones.
- `FinancialDataInvalidator`: invalida cachés dependientes tras mutaciones financieras.
- `GlobalErrorStore`: último error normalizado de la API.
- `core/filters`: filtros por feature y cuenta en `localStorage`.

## API, autenticación e interceptores

- `core/http/api-client.ts` (`ApiClient`): envoltorio de `HttpClient` que antepone `apiBaseUrl + apiPrefix` (`/api/v1`), omite parámetros vacíos y soporta `Blob`. Los `*-api.service.ts` lo usan; los tipos viven en `shared/models`.
- Interceptores (`provideHttpClient(withInterceptors([...]))`, en este orden):
  1. `correlationIdInterceptor`: cabecera `X-Correlation-Id` por petición.
  2. `authInterceptor`: `Authorization: Bearer <token>` si hay sesión.
  3. `errorInterceptor`: normaliza `ApiErrorResponse`, en un 401 intenta renovar el token una vez y reintenta; si falla, publica el error y cierra la sesión.
- `IdempotencyKeyService`: genera claves de idempotencia estables por intención del usuario (reintentos tras errores de transporte reutilizan la clave) para operaciones que lo requieren.
- Contratos: [`api/api-overview.md`](api/api-overview.md), [`api/auth-flow.md`](api/auth-flow.md), [`api/error-contract.md`](api/error-contract.md).

## Componentes compartidos relevantes

`DialogService`/`DialogHostComponent` (diálogos y confirmaciones), `guarded-action` (acciones protegidas), `HelpButtonComponent`, `MultiSelectDropdownComponent`, `PeriodSelectorComponent`, `IconComponent`, directiva `scroll-into-view`, pipes de formato en `shared/format` y diccionarios de etiquetas en `shared/labels` (enums de la API traducidos para la UI).

## Estilos y tema

- Estilos globales y sistema de diseño en `src/styles.scss`: clases base (`.panel`, `.field`, `.button`, variantes de botón) y tokens como variables CSS `--color-*` (fondo, texto, bordes, acento, marca, estados éxito/error/aviso/info, enlace, anillo de foco, superposición).
- Tema claro y oscuro: `ThemeService` (`core/theme`) fija `data-theme` en `<html>`; el valor inicial sale de `localStorage` (`easyFinance.theme`) o de `prefers-color-scheme`. `:root[data-theme='dark']` redefine los tokens. Los `.scss` de componentes usan tokens, sin colores hexadecimales fijos.
- Estilos por componente en `*.component.scss` (SCSS).

## Convenciones

- Nombres: archivos en kebab-case con sufijo de rol (`.component.ts`, `.store.ts`, `.routes.ts`, `*-api.service.ts`, `.guard.ts`, `.spec.ts`); rutas exportadas en `MAYUSCULAS_ROUTES`.
- Formularios: Reactive Forms; reglas y mensajes por pantalla en [`frontend-guidance/forms-validation-guide.md`](frontend-guidance/forms-validation-guide.md). La validación del backend es la autoridad; la UI no recalcula reglas de negocio (p. ej. conciliación) y muestra lo que devuelve el servidor.
- Textos de interfaz en español; los enums de la API se muestran mediante `shared/labels`.
- Accesibilidad: foco visible mediante `--color-focus-ring`, utilidades de foco en `shared/ui/focus.utils.ts`, atributos ARIA y regiones `aria-live`/`role="alert"` para mensajes. Los colores de texto y botones deben cumplir contraste AA en ambos temas (hay correcciones recientes de contraste en botones sólidos).
- Moneda, fechas y números: usar los pipes/utilidades de `shared/format`.
- Backend como autoridad de permisos y ownership; la UI solo oculta o deshabilita según el rol.

## Pruebas

Karma + Jasmine (`npm test`, `ng test --watch=false`). Las pruebas (`*.spec.ts`) están junto al código: interceptores, guards, stores, servicios de API, rutas, diccionarios de etiquetas y componentes compartidos. Validación manual en [`frontend-qa-smoke.md`](frontend-qa-smoke.md) y [`frontend-rc-checklist.md`](frontend-rc-checklist.md).

## Despliegue

`Dockerfile` (build Node 22, servidor Nginx 1.27) y `docker/nginx.conf` (SPA con fallback a `index.html`; `/api/` hacia `app:8080`). Configuraciones de build: `production` (por defecto) y `local` (mismo origen).
