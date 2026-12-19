# The Angular UI and the reverse proxy in one image: nginx serves the built app at / and forwards
# /api, /hangfire, /docs and /openapi to paperless-rest (docker/nginx.conf).

FROM oven/bun:1.5.0@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8 AS build
WORKDIR /src
COPY ["PaperlessUI.Angular/package.json", "PaperlessUI.Angular/bun.lock", "./"]
RUN bun install --frozen-lockfile
COPY ["PaperlessUI.Angular/", "./"]
RUN bun run build

FROM nginx:1.31-alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8 AS final
COPY ["docker/nginx.conf", "/etc/nginx/nginx.conf"]
COPY --from=build ["/src/dist/PaperlessUI.Angular/browser/", "/usr/share/nginx/html/"]
EXPOSE 80
