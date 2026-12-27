<div align="center">

# Paperless

**Document management with OCR, AI summarization, and full-text search.**
.NET 11 backend · one OpenAPI contract, four UIs (Angular, React, Blazor, plain JavaScript) · Fallout + xUnit v3 + Testcontainers + Playwright contract tests.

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
├── openapi/paperless.json              # The API contract, written by the PaperlessREST build
├── PaperlessUI.Angular/                # Angular 22 + Bun: the reference UI, deployed behind nginx at /
├── PaperlessUI.React/                  # React 19 + Vite 8 + TypeScript + Bun
├── PaperlessUI.Blazor/                 # Blazor Web App (Interactive Server)
├── PaperlessUI.Vanilla/                # Plain HTML, CSS and JavaScript on the ASP.NET Core Empty template
├── e2e/                                # Playwright contract tests for all four UIs + the fake API they run against
├── Pipeline/                           # Fallout build (`dotnet fallout <Target>`)
├── docker/                             # nginx config (docker/nginx.conf), baked into the Angular image
├── PaperlessREST/sample-data/          # XML batch fixtures (input/archive/error), mounted by compose
└── compose.yaml                        # Local stack (postgres, minio, rabbitmq, elastic)
```

## One contract, four UIs

`dotnet build` of PaperlessREST writes the API contract to [`openapi/paperless.json`](openapi/paperless.json)
(OpenAPI 3.2, the .NET 11 default; .NET 10 writes 3.1). The four UIs show the same page and call the same
`/api/v1/*` endpoints and event streams, each in its own way. The two streams are part of the contract too: each
event's data is an `OcrEvent` or `GenAIEvent` (`SWEN3.Paperless.RabbitMq`, pinned in `Version.props` as `SwenPaperlessRabbitMqVersion`).

| UI | How it talks to the API |
|---|---|
| **PaperlessUI.Angular** (reference, deployed) | `HttpClient` services typed with the DTOs [openapi-typescript](https://openapi-ts.dev) generates from the contract (`bun run generate:types`) |
| **PaperlessUI.React** | `fetch`, typed with the same generated DTOs copied from `PaperlessUI.Angular` (`bun run generate:types`, after Angular generates them) |
| **PaperlessUI.Blazor** | the client [Kiota](https://learn.microsoft.com/openapi/kiota/) generates from the contract into `Api/` (`dotnet kiota update -o Api`), wrapped by `Services/PaperlessApiClient.cs` on the server |
| **PaperlessUI.Vanilla** | plain `fetch` in `wwwroot/js/api-client.js`, one function per operation the page calls |

[`e2e/`](e2e) holds the acceptance tests every UI passes: Playwright drives each UI against
`e2e/fake-api.ts`, a fake of the backend whose responses are typed with the generated DTOs (synced
from `PaperlessUI.Angular` via `bun run generate:types`), so a contract change the fake no longer
matches fails `bun run typecheck` before a test runs. Each test file covers one feature and names
the operation it exercises (`Upload: UploadDocument (POST /api/v1/documents)`).

Sources, as checked on 2026-12-14:

- Build-time OpenAPI documents, 3.2 by default in .NET 11 and 3.1 in .NET 10:
  [Generate OpenAPI documents](https://learn.microsoft.com/aspnet/core/fundamentals/openapi/aspnetcore-openapi?view=aspnetcore-11.0)
  (Microsoft Learn; package `Microsoft.Extensions.ApiDescription.Server` 11.0.1)
- Event streams in the contract (`SseItem<T>` becomes an OpenAPI 3.2 `itemSchema`):
  [Describe Server-Sent Events responses](https://learn.microsoft.com/aspnet/core/fundamentals/openapi/include-metadata?view=aspnetcore-11.0)
  (Microsoft Learn)
- TypeScript types from the contract: [openapi-typescript](https://openapi-ts.dev) 7.13.0 (npm, published
  2026-02-11). It reads OpenAPI 3.2 documents but not yet `itemSchema`; that support is
  [pull request 2683](https://github.com/openapi-ts/openapi-typescript/pull/2683), open since 2026-03-13.
- C# client from the contract: [Kiota](https://learn.microsoft.com/openapi/kiota/quickstarts/dotnet) 1.40.0 (local tool;
  quick start page updated 2026-03-11) with `Microsoft.Kiota.Bundle` 2.2.0. It reads OpenAPI 3.2; client generation
  for event streams is [issue 7435](https://github.com/microsoft/kiota/issues/7435), open since 2026-03-02, so Blazor reads
  the two streams itself (`Services/DocumentEventStream.cs`).
- Serving `index.html` for `/` next to `MapStaticAssets`:
  [Serve default documents](https://learn.microsoft.com/aspnet/core/fundamentals/static-files?view=aspnetcore-11.0#serve-default-documents)
  (Microsoft Learn)
- The vanilla UI's reverse proxy: [Yarp.ReverseProxy](https://www.nuget.org/packages/Yarp.ReverseProxy/2.3.0) 2.3.0 (NuGet)
- Support windows: .NET 10 (LTS) and .NET 11 (STS) are both supported until 2028-11-14
  ([Releases and support for .NET](https://learn.microsoft.com/dotnet/core/releases-and-support), Microsoft Learn)

Contributor & agent conventions live in [`CLAUDE.md`](CLAUDE.md).

## Quick start

```bash
cp .env.example .env                    # local defaults; add your Gemini key for AI summaries
docker compose up -d                    # infrastructure, REST API, OCR/GenAI worker, Angular UI at http://localhost
docker compose down -v                  # only after a Postgres major update: resets the local data volume
dotnet tool restore                     # restores the local tools: Fallout, RefTrace, jb, ward, Kiota (.config/dotnet-tools.json)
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
# Angular (reference UI)
cd PaperlessUI.Angular && bun install --frozen-lockfile && bun run start

# React
cd PaperlessUI.React   && bun install --frozen-lockfile && bun run dev

# Blazor
dotnet run --project PaperlessUI.Blazor

# Plain HTML, CSS and JavaScript
dotnet run --project PaperlessUI.Vanilla

# Contract tests for all four UIs against the fake API (no Docker required)
cd e2e && bun install --frozen-lockfile && bun run test
```

## Architecture

```mermaid
%%{init: {'theme':'dark'}}%%
flowchart LR
    subgraph Clients
      Angular[PaperlessUI.Angular<br/>reference UI — nginx /]
      React[PaperlessUI.React]
      Blazor[PaperlessUI.Blazor]
      Vanilla[PaperlessUI.Vanilla<br/>plain JavaScript]
    end
    Angular & React & Blazor & Vanilla -->|HTTP / SSE<br/>openapi/paperless.json| REST[PaperlessREST<br/>ASP.NET Core]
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

`Build & Test (backend)` (gate): backend unit + integration + 95/75 coverage gate + Codecov upload, and checks that the committed `openapi/paperless.json` and `PaperlessUI.Blazor/Api/` match what the build and Kiota write (it also compiles `PaperlessUI.Blazor` and `PaperlessUI.Vanilla`, which are in the slnx).
`Warnings (build + Rider)` runs `ref warnings --gate` in Release; `PaperlessUI.Angular` verifies its `openapi-typescript` output against `openapi/paperless.json`, runs `bun run check:renovate-caps`, builds, and runs unit tests with 100% coverage; `PaperlessUI.React` and `e2e` verify byte-equality against `PaperlessUI.Angular`'s generated `api-types.ts`; `PaperlessUI.React` runs `bun run lint` (invoking `bun lint --no-script`) and builds; `E2E Contract` builds `PaperlessUI.Blazor` and `PaperlessUI.Vanilla`, runs `bun run typecheck` in `e2e/`, and runs the Playwright contract tests (`e2e/`) for all four UIs against the fake API; and `Container images` builds all three Dockerfiles.

Coverage uploads to https://codecov.io/gh/ANcpLua/Paperless via tokenless OIDC.
`codecov.yml` ignores host entry points, EF migrations, test projects, generated files (`*.Designer.cs`, `GlobalUsings.cs`), and the build pipeline so the score reflects production surface only.

## Rating-Matrix mapping

The course rubric in [`docs/99_Reference/Rating-Matrix/`](docs/99_Reference/Rating-Matrix) maps to:

| Category | Where it lives |
|---|---|
| **Use Cases / REST API** | `PaperlessREST/Features/DocumentManagement/Presentation/Endpoints/DocumentEndpoints.cs` |
| **Web Frontend** | `PaperlessUI.Angular/` (reference, deployed behind nginx at `/`), with `PaperlessUI.React/`, `PaperlessUI.Blazor/` and `PaperlessUI.Vanilla/` against the same contract (`openapi/paperless.json`), all verified by the `e2e/` Playwright contract tests |
| **Queues** | `SWEN3.Paperless.RabbitMq` package consumed by REST + Services |
| **Logging** | `Microsoft.Extensions.Logging` everywhere; `FakeLogger` in tests |
| **Validation** | DataAnnotations + boundary endpoint checks |
| **Stability** | `Microsoft.Extensions.Http.Resilience` (Polly v8) for Gemini |
| **Unit Tests** | `*.Tests/Unit/**` with `MockBehavior.Strict` repositories |
| **Integration Tests** | `*.Tests/Integration/**` on Testcontainers |
| **Clean-Code** | SOLID, ErrorOr result types, vertical-slice Feature folders |
| **Packaging** | `compose.yaml` + Dockerfiles for REST, Services, and the Angular nginx image |
| **Loose Coupling** | every cross-layer call is interface-mediated |
| **Mapper** | Mapster (`MapsterExtensions.Generator`) |
| **DI** | `IServiceCollection` extension methods in `PaperlessREST/Host/Extensions/ServiceCollectionExtensions.cs` and `PaperlessServices/Host/Extensions/ServiceCollectionExtensions.cs` |
| **DAL** | EF Core 11 + repository pattern (`IDocumentRepository`) |
| **BL** | `DocumentService`, `OcrProcessor`, GenAI worker |
| **GitFlow / Issues / CI / Docs** | this README + `.github/workflows/ci.yml` + branch-protected `main` |

## Stack

| Backend | Frontends | Infra |
|---|---|---|
| .NET 11 (C# 15), ASP.NET Core 11 with build-time OpenAPI 3.2, EF Core 11, Mapster, ErrorOrX 7, Hangfire 1.8, Scalar, Polly | Angular 22 + Bun 1.5.0 (reference, deployed), React 19 + Vite 8 + TypeScript 7.1, Blazor Web App (Interactive Server), plain JavaScript on ASP.NET Core + YARP, openapi-typescript, Playwright contract tests (`e2e/`) | PostgreSQL, RabbitMQ, MinIO, Elasticsearch and nginx, pinned by digest (`.env.example`, `PaperlessUI.Angular/Dockerfile`) |
| xUnit v3 4.0.4, MTP v2, Testcontainers, AwesomeAssertions, Moq | – | OrbStack / Docker Compose |

(Exact pin values live in `Version.props`, `Directory.Packages.props`, `global.json`, `.config/dotnet-tools.json`, `package.json`/`bun.lock` under `PaperlessUI.Angular/`, `PaperlessUI.React/`, and `e2e/`, `.github/workflows/ci.yml`, `PaperlessREST/Dockerfile`, `PaperlessServices/Dockerfile`, `PaperlessUI.Angular/Dockerfile`, `compose.yaml`, `.env.example`, `.env.test`, and `Paperless.TestSupport/TestContainers.cs` — see `CLAUDE.md`, "Stack pins".)
