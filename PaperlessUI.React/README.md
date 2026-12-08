# PaperlessUI.React

1:1 React 19 + Vite 8 + TypeScript 6 mirror of [`PaperlessUI.Angular`](../PaperlessUI.Angular),
sharing the same Bootstrap 5.3 UI, DTO contract, SSE live updates (OCR + GenAI), theme toggle,
toasts, and `data-testid` surface. Consumes `PaperlessREST` via `/api/*` (proxied to
`http://localhost:5057` in dev, served same-origin behind nginx in production via `compose.yaml`).

```bash
bun install --frozen-lockfile
bun run dev             # Vite dev server (http://localhost:5173)
bun run lint            # ESLint
bun run build           # tsc --noEmit && vite build
bun run test:coverage   # Vitest unit tests with 100% per-file coverage gate
```

Override the API base for `bun run dev` via `.env`: `VITE_API_URL=http://...`
(see `.env.example`). Production ignores the variable; nginx routes `/api/*`.

For repo-wide context (architecture, build commands, stack pins, CI):
see the root [`README.md`](../README.md) and [`CLAUDE.md`](../CLAUDE.md).
