// Modo LOCAL (docker compose --env-file .env.local): el navegador llama a /api en el mismo origen
// (localhost:4300) y Nginx lo reenvía al backend; no depende de DNS público, Cloudflare ni VPN.
export const environment = {
  production: true,
  appName: 'Easy Finance',
  apiBaseUrl: '',
  apiPrefix: '/api/v1'
} as const;
