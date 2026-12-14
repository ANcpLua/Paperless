# The Angular UI and the reverse proxy in one image: nginx serves the built app at / and forwards
# /api, /hangfire, /docs and /openapi to paperless-rest (docker/nginx.conf).

FROM oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18 AS build
WORKDIR /src
COPY ["PaperlessUI.Angular/package.json", "PaperlessUI.Angular/bun.lock", "./"]
RUN bun install --frozen-lockfile
COPY ["PaperlessUI.Angular/", "./"]
RUN bun run build

FROM nginx:1.31-alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8 AS final
COPY ["docker/nginx.conf", "/etc/nginx/nginx.conf"]
COPY --from=build ["/src/dist/PaperlessUI.Angular/browser/", "/usr/share/nginx/html/"]
EXPOSE 80
