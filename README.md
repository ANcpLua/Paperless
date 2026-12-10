<div align="center">

# Paperless

**Document management with OCR, AI summarization, and full-text search.**
.NET 11 backend · Angular reference UI + 1:1 React & Blazor copies · Fallout + xUnit v3 + Testcontainers + shared Playwright E2E.

<a href="https://github.com/ANcpLua/Paperless/actions/workflows/ci.yml">
  <img src="https://github.com/ANcpLua/Paperless/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI">
</a>
<a href="https://codecov.io/gh/ANcpLua/Paperless">
  <img src="https://codecov.io/gh/ANcpLua/Paperless/graph/badge.svg?branch=main" alt="codecov">
</a>

</div>

---

## Layout

```
Paperless.slnx                          # MSBuild slnx (modern format)
├── PaperlessREST/                      # ASP.NET Core API (REST + SSE)
├── PaperlessServices/                  # Background worker (OCR + GenAI)
├── PaperlessREST.Tests/                # xUnit v3 (unit + integration via Testcontainers)
├── PaperlessServices.Tests/            # xUnit v3 (unit + integration)
├── Paperless.TestSupport/              # Shared test lib (ContainerFixtureBase + builders + TestPdf + AsyncCleanup)
├── PaperlessREST/wwwroot/              # Original vanilla Bootstrap SPA (served via UseStaticFiles); Blazor took over nginx /
├── PaperlessUI.Blazor/                 # Blazor Web App (Interactive Server) — 1:1 mirror of Angular, deployed behind nginx /
│   └── PaperlessUI.Blazor.csproj
├── PaperlessUI.React/                  # React 19 + Vite 8 + TS + Bun — 1:1 mirror of Angular
│   └── PaperlessUI.React.esproj
├── PaperlessUI.Angular/                # Angular 21 + Bun — reference frontend (1:1 with Paperless-Angular)
│   └── PaperlessUI.Angular.esproj
├── e2e/                                # Shared Playwright E2E contract suite + Bun mock API (Angular, React, Blazor)
├── Pipeline/                           # Fallout build (`dotnet fallout <Target>`)
├── docker/                             # nginx config (single file: docker/nginx.conf)
├── PaperlessREST/sample-data/          # XML batch fixtures (input/archive/error), mounted by compose
└── compose.yaml                        # Local stack (postgres, minio, rabbitmq, elastic)
```

**PaperlessUI.Angular** is the reference frontend (1:1 with `ANcpLua/Paperless-Angular`). **PaperlessUI.Blazor** (Interactive Server, served by nginx at `/` in `compose.yaml`) and **PaperlessUI.React** (Vite 8 + React 19 + TypeScript) are 1:1 copies of it against the same `/api/*` surface. The original `PaperlessREST/wwwroot/` SPA still ships via `UseStaticFiles`.

Contributor & agent conventions live in [`CLAUDE.md`](CLAUDE.md).

## Quick start

```bash
cp .env.example .env                    # local defaults; add your Gemini key for AI summaries
docker compose up -d                    # infrastructure, REST API, OCR/GenAI worker, Blazor UI at http://localhost
dotnet tool restore                     # restores the local tools: Fallout, RefTrace, jb (.config/dotnet-tools.json)
dotnet fallout Compile                  # Fallout: builds the slnx end-to-end
dotnet fallout Warnings                 # warnings gate: build + Rider's inspections (ref warnings --gate)
dotnet fallout UnitTests                # MTP v2 + xUnit v3
dotnet fallout IntegrationTests         # Testcontainers
dotnet fallout Coverage                 # Cobertura via MTP CodeCoverage
dotnet fallout ReportCoverage --coverage-min-line 95 --coverage-min-branch 75 --coverage-format markdown --coverage-exclude-generated-param true --coverage-exclude-test-code-param true --coverage-exclude-external-param true --coverage-pattern "**/coverage.cobertura.xml"
```

Builds run through the local `fallout` tool manifest (`.config/dotnet-tools.json` + `.fallout/parameters.json`) on Linux, macOS, and Windows.

### Run individual UIs

```bash
# Angular (reference frontend)
cd PaperlessUI.Angular && bun install --frozen-lockfile && bun run start

# React (1:1 mirror of Angular)
cd PaperlessUI.React   && bun install --frozen-lockfile && bun run dev

# Blazor (1:1 mirror of Angular, deployed behind nginx /; also compiled by dotnet fallout Compile)
dotnet run --project PaperlessUI.Blazor

# Shared Playwright E2E contract suite across Angular, React, and Blazor (no Docker required)
cd e2e && bun install --frozen-lockfile && bun run test
```

## Architecture

```mermaid
%%{init: {'theme':'dark'}}%%
flowchart LR
    subgraph Clients
      Blazor[PaperlessUI.Blazor<br/>1:1 copy — nginx /]
      React[PaperlessUI.React<br/>1:1 copy]
      Angular[PaperlessUI.Angular<br/>reference UI]
      wwwroot[PaperlessREST/wwwroot<br/>original SPA — UseStaticFiles]
    end
    Blazor & React & Angular & wwwroot -->|HTTPS / SSE| REST[PaperlessREST<br/>ASP.NET Core]
    REST -->|EF Core| PG[(PostgreSQL)]
    REST -->|S3| MIN[(MinIO)]
    REST -->|HTTP| ES[(Elasticsearch)]
    REST -->|AMQP| RMQ((RabbitMQ))
    RMQ --> WORK[PaperlessServices<br/>BackgroundService]
    WORK -->|S3| MIN
    WORK -->|HTTP| ES
    WORK -->|HTTPS| GEM[(Google Gemini)]
    WORK -->|AMQP| RMQ
```

## CI + Coverage

`Build & Test` (gate): backend unit + integration + 95/75 coverage gate + Codecov upload (also compiles `PaperlessUI.Blazor`, which is in the slnx).
Two parallel Bun jobs build and run 100%-coverage unit tests for `PaperlessUI.Angular` and `PaperlessUI.React` (plus ESLint on React), and `E2E Contract` runs the shared Playwright suite (`e2e/`) across all three UIs against a local mock API.

Coverage uploads to https://codecov.io/gh/ANcpLua/Paperless via tokenless OIDC.
`codecov.yml` ignores host entry points, EF migrations, and the build pipeline so the score reflects production surface only.

## Rating-Matrix mapping

The course rubric in [`docs/99_Reference/Rating-Matrix/`](docs/99_Reference/Rating-Matrix) maps to:

| Category | Where it lives |
|---|---|
| **Use Cases / REST API** | `PaperlessREST/Features/DocumentManagement/Presentation/Endpoints/DocumentEndpoints.cs` |
| **Web Frontend** | `PaperlessUI.Angular/` (reference frontend, 1:1 with `ANcpLua/Paperless-Angular`) + 1:1 copies in `PaperlessUI.React/` and `PaperlessUI.Blazor/` (Interactive Server, deployed behind nginx at `/`), verified by the shared `e2e/` Playwright contract suite. The original `PaperlessREST/wwwroot/` SPA still ships via `UseStaticFiles`. |
| **Queues** | `SWEN3.Paperless.RabbitMq` package consumed by REST + Services |
| **Logging** | `Microsoft.Extensions.Logging` everywhere; `FakeLogger` in tests |
| **Validation** | Mapster + DataAnnotations + FluentValidation at the boundary |
| **Stability** | `Microsoft.Extensions.Http.Resilience` (Polly v8) for Gemini |
| **Unit Tests** | `*.Tests/Unit/**` with `MockBehavior.Strict` repositories |
| **Integration Tests** | `*.Tests/Integration/**` on Testcontainers |
| **Clean-Code** | SOLID, ErrorOr result types, vertical-slice Feature folders |
| **Packaging** | `compose.yaml` + per-project `Dockerfile` |
| **Loose Coupling** | every cross-layer call is interface-mediated |
| **Mapper** | Mapster (`MapsterExtensions.Generator`) |
| **DI** | `IServiceCollection` extension methods per feature |
| **DAL** | EF Core 11 + repository pattern (`IDocumentRepository`) |
| **BL** | `DocumentService`, `OcrProcessor`, GenAI worker |
| **GitFlow / Issues / CI / Docs** | this README + `.github/workflows/ci.yml` + branch-protected `main` |

## Stack

| Backend | Frontends | Infra |
|---|---|---|
| .NET 11 (C# 15), ASP.NET Core 11, EF Core 11, Mapster, ErrorOrX 7.1, Hangfire 1.8.25, Scalar 3.4.4, Polly | Angular 21 + Bun 1.4.5 (reference), React 19 + Vite 8 + TypeScript 6 + Bun (1:1 copy), Blazor Web App / Interactive Server (1:1 copy, deployed behind nginx), shared Playwright E2E (`e2e/`) | PostgreSQL 17, RabbitMQ 4.3, MinIO (date-pinned), Elasticsearch 9.1, nginx |
| xUnit v3 4.0.4, MTP v2, Testcontainers, AwesomeAssertions, Moq | – | OrbStack / Docker Compose |

(Exact pin values live in `Version.props` and `Directory.Packages.props` — the table is commentary.)
