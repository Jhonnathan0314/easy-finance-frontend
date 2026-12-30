# Easy Finance Frontend

Aplicación web de Easy Finance: finanzas personales y compartidas por cuenta (gastos, ingresos, deudas, presupuestos, cuentas por cobrar, liquidez, fondos, activos, proyectos, patrimonio, tarjetas, flujos, pronósticos, alertas, importaciones/exportaciones y auditoría). Consume la API REST del backend `easy-finance-backend`.

## Stack

- Angular 21.2 (componentes standalone, rutas lazy, signals) y TypeScript ~5.9 en modo estricto.
- RxJS ~7.8, `HttpClient` con interceptores y Reactive Forms.
- Pruebas con Karma + Jasmine (`@angular/build:karma`).
- Node `^20.19.0 || ^22.12.0 || >=24.0.0`.
- Despliegue: imagen Docker (build Node 22 + Nginx 1.27).

## Ejecución

```bash
npm install
npm start                    # http://localhost:4200, API en http://localhost:8080/api/v1
npm run build                # build de producción (dist/easy-finance-frontend/browser)
npm run build -- --configuration local   # build para Docker local (mismo origen)
```

Requiere el backend en `http://localhost:8080`. Los entornos están en `src/environments/` (ver `docs/frontend-guidance/environment-example.md`):

| Modo | Archivo | Origen de la API |
|---|---|---|
| Desarrollo | `environment.ts` | `http://localhost:8080` |
| Local (Docker) | `environment.local.ts` | mismo origen; Nginx proxifica `/api/` al backend |
| Producción | `environment.prod.ts` | URL pública de la API |

### Docker y Nginx

El `Dockerfile` de este repositorio compila la aplicación (`ARG ANGULAR_CONFIGURATION`, por defecto `production`) y la sirve con Nginx usando `docker/nginx.conf` (fallback a `index.html` y proxy de `/api/` hacia `app:8080`). La imagen se construye desde el compose del backend, que levanta todo el stack:

```bash
cd ../easy-finance-backend
docker compose up -d         # el frontend queda en http://localhost:4300 (FRONTEND_PORT)
```

## Pruebas

```bash
npm test                     # ng test --watch=false (Karma/Jasmine, Chrome headless según configuración)
```

Las pruebas unitarias conviven con el código (`*.spec.ts`). Para la validación manual contra el backend real, ver `docs/frontend-qa-smoke.md` y `docs/frontend-rc-checklist.md`.

## Documentación

Punto de entrada: [`docs/README.md`](docs/README.md) (índice único). Este repositorio es la fuente canónica de la documentación de contrato y de guía de frontend.

- [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md): estructura, enrutamiento, estado, HTTP, estilos, convenciones y pruebas.
- `docs/api/`: contrato REST, errores, autenticación, OpenAPI y Postman.
- `docs/business/`: reglas de negocio, roles y ciclos de vida.
- `docs/models/`: DTOs, enums y ejemplos.
- `docs/frontend-guidance/`: guías de Angular, rutas, estado, formularios y páginas.

## Seguridad

- El JWT se agrega por interceptor; no se versionan tokens, secretos ni URLs absolutas fuera de `src/environments/`.
- El backend es la autoridad para permisos, pertenencia, cuentas archivadas y validaciones de negocio.
