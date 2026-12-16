FROM node:22-alpine AS build
WORKDIR /workspace
ENV NODE_OPTIONS=--max-old-space-size=4096

COPY package*.json ./
RUN npm ci

COPY . .
# production (por defecto) = API pública; local = misma origen (/api, proxied por Nginx hacia el backend)
ARG ANGULAR_CONFIGURATION=production
RUN npm run build -- --configuration ${ANGULAR_CONFIGURATION}

FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/dist/easy-finance-frontend/browser /usr/share/nginx/html

EXPOSE 80
