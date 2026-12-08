# Paperless — repo guide for Claude

## Status (as of 2026-12-08)

- **Backend and Blazor run on `.NET 11`** (`11.0.100`, C# 15) with `ANcpLua.NET.Sdk 4.0.2` and `ErrorOrX 7.1.0` (C# 15 `union` `ErrorOr<T>`).
- **Frontends follow `PaperlessUI.Angular` (1:1 mirror of `ANcpLua/Paperless-Angular`)**: `PaperlessUI.React` and `PaperlessUI.Blazor` are 1:1 copies of the Angular UI (same Bootstrap 5.3 layout, upload zone, search, document cards, dual OCR/GenAI SSE streams, theme toggle, toasts, and `data-testid` surface) so UI work is not reinvented three times. The shared Playwright contract suite in `e2e/` verifies all three UIs against the same programmable mock API.

Document management with OCR, AI summarization, and full-text search. .NET 11 backend. Frontend story: **PaperlessUI.Angular** is the reference frontend (Angular 21, 1:1 with `ANcpLua/Paperless-Angular`). **PaperlessUI.Blazor** (Interactive Server, deployed behind nginx at `/` in `compose.yaml`) and **PaperlessUI.React** (Vite 8 + React 19 + TS) mirror it 1:1 against the same `/api/*` backend. The original `PaperlessREST/wwwroot/` SPA still ships via `UseStaticFiles`.

This file is the on-disk source of truth for working in this repo. Read it before touching anything.

---

## Layout

```
Paperless.slnx                       # modern slnx; flat — NUKE 10 doesn't traverse <Folder> wrappers
├── PaperlessREST/                   # ASP.NET Core API (REST + SSE)
│   ├── wwwroot/                     # Original vanilla Bootstrap SPA (still served via UseStaticFiles); Blazor is the port that took over nginx /
│   └── sample-data/                 # XML batch fixtures (input/archive/error), mounted by compose
├── PaperlessServices/               # BackgroundService worker (OCR + GenAI)
├── PaperlessREST.Tests/             # xUnit v3 + Testcontainers
├── PaperlessServices.Tests/         # xUnit v3 + Testcontainers
├── Paperless.TestSupport/           # Shared test lib — ContainerFixtureBase (template-method) + builders + TestPdf + AsyncCleanup
├── PaperlessUI.Blazor/              # Blazor Web App (Interactive Server) — 1:1 mirror of Angular, deployed behind nginx /
├── PaperlessUI.React/               # Vite 8 + React 19 + TS + Bun — 1:1 mirror of Angular (PaperlessUI.React.esproj)
├── PaperlessUI.Angular/             # Angular 21 + Bun — reference frontend (PaperlessUI.Angular.esproj)
├── e2e/                             # Shared Playwright E2E contract suite + Bun mock API (runs Angular, React, Blazor)
├── Pipeline/                        # NUKE build (Build.csproj)
├── docker/, compose.yaml
└── docs/99_Reference/Rating-Matrix/ # course grading rubric (PDF + xlsx)
```

`PaperlessUI.Angular` is the reference frontend (1:1 with `ANcpLua/Paperless-Angular`); `PaperlessUI.React` and `PaperlessUI.Blazor` are 1:1 copies of it. Blazor is the deployed demo UI: it's in `Paperless.slnx`, compiled by the backend CI job, and its Dockerfile + `paperless-blazor` compose service sit behind nginx at `/`.

## Build & test

NUKE-based, single entry point. Targets compose via `Pipeline/Components/*.cs` (`ICompile`, `ITest`, `ICoverage`, `IReportCoverage`). `build.sh` is the only bootstrapper kept at root; the Windows `build.cmd`/`build.ps1` were retired (regenerate via NUKE setup if Windows support is ever needed).

```bash
./build.sh Compile                          # full slnx build
./build.sh UnitTests                        # MTP v2 + xUnit v3, no containers
./build.sh IntegrationTests                 # spins Testcontainers (Postgres, MinIO, RabbitMQ, ES)
./build.sh Coverage                         # Cobertura via the MTP CodeCoverage extension
./build.sh ReportCoverage --coverage-min-line 95 --coverage-min-branch 75 --coverage-format markdown --coverage-exclude-generated-param true
```

CI enforces `--coverage-min-line 95 --coverage-min-branch 75` in `.github/workflows/ci.yml` and also publishes the markdown summary and Codecov diff.

The React/Angular UIs are `esproj` and build/test via Bun, never via NUKE. Blazor is a `.csproj` in the slnx, so `./build.sh Compile` builds it like any backend project:

```bash
cd PaperlessUI.Angular && bun install --frozen-lockfile && bun run start    # reference UI
cd PaperlessUI.React   && bun install --frozen-lockfile && bun run dev      # 1:1 React copy
dotnet run --project PaperlessUI.Blazor                                     # 1:1 Blazor copy (deployed behind nginx /)
cd e2e                 && bun install --frozen-lockfile && bun run test     # shared Playwright E2E across all 3 UIs
```

## CI

`.github/workflows/ci.yml` runs four parallel jobs on every push/PR:

| job | gate | runs |
|---|---|---|
| `Build & Test (backend)` | **required** | NUKE UnitTests → IntegrationTests → Coverage → 95/75 coverage gate → Codecov upload |
| `Build & Test (PaperlessUI.Angular)` | frontend | `bun install --frozen-lockfile && bun run build && bun run test:coverage` (100% per-file Vitest gate) |
| `Build & Test (PaperlessUI.React)` | frontend | `bun install --frozen-lockfile && bun run lint && bun run build && bun run test:coverage` (100% per-file Vitest gate) |
| `E2E Contract (Angular, React, Blazor)` | frontend E2E | Shared `e2e/` Playwright suite (`bun run typecheck && bun run test`, 9 tests × 3 UIs = 27 tests against `e2e/mock-api.ts`) |

`PaperlessUI.Blazor` is a `.csproj` in the slnx, so the backend job compiles it as part of the NUKE build — there is no separate Blazor CI job; its Dockerfile + `paperless-blazor` compose service serve it behind nginx at `/`.

The workflow declares `concurrency:` (cancel-in-progress on PRs only) and least-privilege `permissions:` (read defaults; codecov/check annotations escalate as needed).

Coverage uploads to https://codecov.io/gh/ANcpLua/Paperless via tokenless OIDC. `codecov.yml` ignores host entry points, EF migrations, the pipeline, and test projects so the score reflects production surface only.

## Coverage tooling — dotcov

Coverage uses `DotCov.Nuke` (NuGet, owner `ANcpLua/dotcov`) as a NUKE component package — `Pipeline/Build.csproj:29` references it, `Pipeline/Build.cs:43` mixes the `ICoverageReport` interface into the build class. There is no `dotnet tool` CLI; the gate runs via `./build.sh ReportCoverage`. Two parameters matter on this repo:

- `--coverage-exclude-generated-param true` (the NUKE [Parameter] kebab-cased form of `--exclude-generated`) strips generators, migrations, designer files, async state-machine sequence points, `Program.cs`. With this flag, the gate metric is **99.9% line coverage (1359/1361)** — see the sequence-point note in Gotchas. Disable by passing `false` to see the raw numbers (currently 66.5% with generated code mixed in).
- `--coverage-min-line` / `--coverage-min-branch` set the gate threshold. CI passes `95 / 75`; per-file numbers and the overall summary still publish to the workflow log as markdown. Codecov-side gating is configured in `codecov.yml` (project: auto, patch: 80%).

## NUKE Cohesion (build code quality bar)

Keep build logic in pure C# fluent NUKE. Reject Bash / PS1 / Make / raw CLI in `Pipeline/`. The reusable patterns:

1. **OCP via interfaces.** `interface ICompile : INukeBuild { Target Compile => _ => _.Executes(...); }`. Compose with `.TryDependsOn<ICompile>()` so components stay decoupled.
2. **SRP per target.** One concern per target (Compile vs Pack vs Deploy). Group changes by reason.
3. **Typed inputs.** `[Parameter]` for inputs, `[Secret]` for keys, `[Solution(GenerateProjects=true)]` for project access. No magic strings.
4. **Loose dependencies.** `.TryDependsOn<T>()` lets a component opt in; `.DependsOn<T>()` is for the "knowing" side.
5. **Fluent builders.** `DotNetBuild(_ => _.SetConfiguration(c).SetVerbosity(v))` — never `SetArgument(...)`.
6. **Failure handling.** `.AssuredAfterFailure()` for cleanup, `.ProceedAfterFailure()` to continue on soft failure.

Anti-patterns that fail the self-check:

- [ ] Any inline shell in `Pipeline/`.
- [ ] Concrete class targets instead of interfaces — breaks OCP.
- [ ] Hardcoded project names instead of `Solution.GetProject("...")` — and remember `Solution.GetProject` does NOT recurse into `<Folder>` wrappers in NUKE 10's slnx parsing.

## Gotchas hit in this session — don't repeat

- **NUKE 10 + slnx + `<Folder>` wrappers**: `Solution.GetProject(name)` returns null. Keep Paperless.slnx flat (which it already is).
- **pnpm 10 `--` separator**: `pnpm run X -- --flag` passes `-- --flag` literally to the script. Drop the `--`; pass flags by editing `package.json` scripts or by setting framework-native defaults.
- **`secrets.CODECOV_TOKEN` empty for tokenless upload**: passing `token: ${{ secrets.CODECOV_TOKEN }}` when no secret exists expands to an empty string the Codecov CLI rejects as `Got unexpected extra arguments (***)`. Omit the line entirely for public repos.
- **BackgroundService race in tests**: `BackgroundService.StartAsync` returns before `ExecuteAsync` runs. Don't wait on a log predicate that's already true for an empty snapshot (`_ => true`). Signal via `TaskCompletionSource` from a mock's `DisposeAsync` or `AckAsync`, then await that.
- **Hangfire NU1107**: Hangfire + Hangfire.AspNetCore must move together. Renovate split them once and broke restore on `main` for days.
- **Gemini placeholder key**: `.env.test` ships `GEMINI__APIKEY=test-gemini-key-placeholder`. The integration test must mock `ITextSummarizer` (`FakeTextSummarizer` in `PaperlessServices.Tests/Integration/`), not hit the real API.
- **The "missing 2 lines" of coverage are sequence-point artifacts, not testable code**. Gate metric is 1359/1361 = 99.9%. The two unhit lines are the closing braces at `GenAiResultListener.cs:34` and `ReportProcessor.cs:114` — Roslyn emits sequence points on fall-through-after-catch paths that the methods cannot take. No test can reach those sequence points without breaking the design intent. Leave them; do not chase 100% by restructuring around the coverage tool.
- **NUKE 10 + `.NET 11.0.100` apphost**: `Pipeline/Build.csproj` sets `<UseAppHost>false</UseAppHost>` so `NukeBuild.GetBuildAssemblyFile()` resolves `Build.dll` instead of asserting on the native apphost path.
- **`.NET 11.0.100` Debug `StaticWebAssets` in `PaperlessREST.Tests`**: `PaperlessREST.Tests.csproj` sets `<StaticWebAssetsEnabled>false</StaticWebAssetsEnabled>` to avoid a Debug `BlazorWeb.HotReload` JSModule build error when referencing a Web SDK project.
- **C# 15 union `ErrorOr<T>` + `CA1508` / `EOE037`**: use `if (result.Value is Failure failure) return failure;` and `result.SuccessValue` rather than `result is Failure` (triggers false-positive `CA1508`) or raw `.Value` (flagged by `EOE037`).
- **Custom SDK in Dockerfiles**: PaperlessREST.csproj uses `<Project Sdk="ANcpLua.NET.Sdk.Web">` (version pinned in `global.json` msbuild-sdks). For docker builds, `global.json` + `nuget.config` + `Directory.Packages.props` + `Version.props` must be COPYed into the build context BEFORE `dotnet restore`, otherwise the SDK resolver errors with "Could not resolve SDK". All three .NET Dockerfiles do this; if you copy a Dockerfile for a new project, preserve those COPY lines.

## Rating-Matrix mapping (course grading)

[`docs/99_Reference/Rating-Matrix/`](docs/99_Reference/Rating-Matrix) is the rubric. The repo maps to it:

| Category | Where |
|---|---|
| Use Cases / REST API | `PaperlessREST/Features/DocumentManagement/Presentation/Endpoints/` |
| Web Frontend | **Angular** (`PaperlessUI.Angular/`, reference frontend, 1:1 with `ANcpLua/Paperless-Angular`), **React** (`PaperlessUI.React/`, 1:1 copy), and **Blazor** (`PaperlessUI.Blazor/`, 1:1 copy served by nginx at `/`), verified by the shared `e2e/` Playwright suite. The original `PaperlessREST/wwwroot/` SPA still ships via `UseStaticFiles`. |
| Queues | `SWEN3.Paperless.RabbitMq` consumed by REST + Services |
| Logging | `Microsoft.Extensions.Logging`; `FakeLogger` in tests |
| Validation | Mapster + DataAnnotations + FluentValidation at the boundary |
| Stability | `Microsoft.Extensions.Http.Resilience` (Polly v8) on Gemini |
| Unit Tests | `*.Tests/Unit/**` with `MockBehavior.Strict` repositories |
| Integration Tests | `*.Tests/Integration/**` on Testcontainers |
| Clean-Code | SOLID, ErrorOr result types, vertical-slice Feature folders |
| Packaging | `compose.yaml` + per-project `Dockerfile` |
| Loose Coupling | every cross-layer call is interface-mediated |
| Mapper | Mapster (`MapsterExtensions.Generator`) |
| DI | `IServiceCollection` extension methods per feature |
| DAL | EF Core 11 + repository pattern (`IDocumentRepository`) |
| BL | `DocumentService`, `OcrProcessor`, GenAI worker |
| Trunk-based / CI / Docs | `.github/workflows/ci.yml`, branch-protected `main`, this file |

## Stack pins

Inline versions drift; treat `Version.props` + `Directory.Packages.props` as the source of truth and the table below as commentary on what matters.

| | version (see `Version.props` for exact, verified 2026-12-08) |
|---|---|
| .NET SDK | 11.0.100 (`global.json`, rollForward latestFeature) + `ANcpLua.NET.Sdk` 4.0.2 |
| EF Core | 11.0.0 (`Version.props:MicrosoftEntityFrameworkCoreVersion`) |
| ErrorOrX | 7.1.0 (C# 15 union `ErrorOr<T>`) |
| Hangfire | 1.8.25 (Hangfire + Hangfire.AspNetCore share `$(HangfireVersion)` MSBuild var; Hangfire.PostgreSql 1.21.1) |
| Scalar.AspNetCore | 3.4.4 |
| xUnit | v3 4.0.4 + MTP v2 (`Version.props:XunitV3MtpV2Version`) |
| SWEN3.Paperless.RabbitMq | 2.3.1 |
| React | 19.x + Vite 8 + TypeScript 6 (Bun 1.4.5) |
| Angular | 21 (Bun 1.4.5) |
| E2E | Playwright 1.61.1 (`e2e/`, shared across Angular, React, Blazor) |
| Postgres / RabbitMQ / MinIO / Elasticsearch | 17-alpine / 4.3.0-management / RELEASE-date-pinned / 9.1.3 |

## House rules

- Commit directly to `main` after the local gate passes and push at once (no pull request required; as of 2026-12-07 GitHub branch protection on `main` blocks force-pushes and deletions, with `enforce_admins: false` and no required PR reviews or status checks).
- No "AI slop" in commit messages or PR titles/bodies. Write what the change does and why, no meta narration.
- Don't rewrite a test to pass; rewrite the production code (or the timing) to make the assertion truthful. See `OcrWorker.EmptyStream_CompletesGracefully` for the canonical fix.
