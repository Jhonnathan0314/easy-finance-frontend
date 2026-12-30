# Environments

Archivos en `src/environments/` (la configuración de Angular sustituye el archivo por `fileReplacements`):

| Archivo | Uso | `apiBaseUrl` |
|---|---|---|
| `environment.ts` | `npm start` (desarrollo) | `http://localhost:8080` |
| `environment.local.ts` | build `--configuration local` (Docker local) | `''` (mismo origen; Nginx proxifica `/api/`) |
| `environment.prod.ts` | build de producción (por defecto) | URL pública de la API |

`apiPrefix` es `/api/v1` en todos; `ApiClient` construye `{apiBaseUrl}{apiPrefix}/...`.

No se guardan secretos en el frontend; solo el token de acceso devuelto por login/register.
