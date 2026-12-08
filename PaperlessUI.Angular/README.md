# PaperlessUI.Angular

Reference Paperless frontend (1:1 mirror of `ANcpLua/Paperless-Angular`). Angular 21 + Bun.
`PaperlessUI.React` and `PaperlessUI.Blazor` mirror this UI's features, layout, DTO contract, and
`data-testid` surface. Consumes `PaperlessREST` via `/api/*` (proxied per `proxy.conf.json` to
`http://localhost:5057` in dev; nginx routes same-origin in production via `compose.yaml`).

```bash
bun install --frozen-lockfile
bun run start           # ng serve (http://localhost:4200)
bun run build           # ng build (production by default)
bun run test:coverage   # Vitest unit tests with 100% per-file coverage gate
```

For repo-wide context (architecture, build commands, stack pins, CI):
see the root [`README.md`](../README.md) and [`CLAUDE.md`](../CLAUDE.md).
