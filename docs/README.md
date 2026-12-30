# Documentación de Easy Finance Frontend

Índice único. Este repositorio es la fuente canónica de estos documentos. Empieza por el [README del proyecto](../README.md) y por [ARQUITECTURA.md](ARQUITECTURA.md).

Backend: `http://localhost:8080`, prefijo `/api/v1`. Los endpoints protegidos exigen `Authorization: Bearer <accessToken>`; son públicos `POST /auth/register` y `POST /auth/login`. Ningún documento contiene secretos ni tokens reales.

## Arquitectura

- [ARQUITECTURA.md](ARQUITECTURA.md): estructura, rutas, estado, HTTP, estilos, convenciones y pruebas.

## API (`api/`)

- [api-overview.md](api/api-overview.md): visión general de endpoints.
- [auth-flow.md](api/auth-flow.md): autenticación y renovación de sesión.
- [error-contract.md](api/error-contract.md): contrato de errores.
- [openapi.json](api/openapi.json): OpenAPI. Aviso: está desfasado (solo cubre las primeras áreas: cuentas, catálogos, gastos, deudas, presupuestos, ingresos, analytics e importaciones). Tomar `api-overview.md` y el código de `src/app/core` como referencia vigente.
- [postman-collection.json](api/postman-collection.json) y [postman-environment.json](api/postman-environment.json).

## Negocio (`business/`)

- [business-rules.md](business/business-rules.md), [roles-and-permissions.md](business/roles-and-permissions.md), [entity-lifecycle.md](business/entity-lifecycle.md), [smoke-flow.md](business/smoke-flow.md).

## Modelos (`models/`)

- [dto-reference.md](models/dto-reference.md), [enums.md](models/enums.md), [request-examples.md](models/request-examples.md), [response-examples.md](models/response-examples.md).

## Guías de frontend (`frontend-guidance/`)

- [angular-architecture.md](frontend-guidance/angular-architecture.md): forma recomendada original (la estructura real está en ARQUITECTURA.md).
- [routing-plan.md](frontend-guidance/routing-plan.md): rutas y guards vigentes.
- [state-management-plan.md](frontend-guidance/state-management-plan.md): estado, filtros y nota de conciliación (EF-03).
- [forms-validation-guide.md](frontend-guidance/forms-validation-guide.md): validaciones por formulario.
- [ui-pages-map.md](frontend-guidance/ui-pages-map.md): mapa de páginas.
- [environment-example.md](frontend-guidance/environment-example.md): entornos.
- [implementation-roadmap.md](frontend-guidance/implementation-roadmap.md): hoja de ruta histórica por fases.

## Calidad

- [frontend-qa-smoke.md](frontend-qa-smoke.md): smoke manual frontend/backend.
- [frontend-rc-checklist.md](frontend-rc-checklist.md): checklist de release candidate.
