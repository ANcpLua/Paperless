# Paperless — repo guide for Claude

## Status (as of 2026-12-13)

- **Backend and Blazor run on `.NET 11`** (`11.0.101`, C# 15) with `ANcpLua.NET.Sdk 6.2.1` (an additional MSBuild SDK named in the root `Directory.Build.props`) and `ErrorOrX 7.1.0` (C# 15 `union` `ErrorOr<T>`).
- **Frontends follow `PaperlessUI.Angular` (1:1 mirror of `ANcpLua/Paperless-Angular`)**: `PaperlessUI.React` and `PaperlessUI.Blazor` are 1:1 copies of the Angular UI (same Bootstrap 5.3 layout, upload zone, search, document cards, dual OCR/GenAI SSE streams, theme toggle, toasts, and `data-testid` surface) so UI work is not reinvented three times. The shared Playwright contract suite in `e2e/` verifies all three UIs against the same programmable mock API.

Document management with OCR, AI summarization, and full-text search. .NET 11 backend. Frontend story: **PaperlessUI.Angular** is the reference frontend (Angular 21, 1:1 with `ANcpLua/Paperless-Angular`). **PaperlessUI.Blazor** (Interactive Server, deployed behind nginx at `/` in `compose.yaml`) and **PaperlessUI.React** (Vite 8 + React 19 + TS) mirror it 1:1 against the same `/api/*` backend. The original `PaperlessREST/wwwroot/` SPA still ships via `UseStaticFiles`.

This file is the on-disk source of truth for working in this repo. Read it before touching anything.

---

## Layout

```
Paperless.slnx                       # modern slnx; flat layout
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
├── Pipeline/                        # Fallout build (Build.csproj)
├── docker/, compose.yaml
└── docs/99_Reference/Rating-Matrix/ # course grading rubric (PDF + xlsx)
```

`PaperlessUI.Angular` is the reference frontend (1:1 with `ANcpLua/Paperless-Angular`); `PaperlessUI.React` and `PaperlessUI.Blazor` are 1:1 copies of it. Blazor is the deployed demo UI: it's in `Paperless.slnx`, compiled by the backend CI job, and its Dockerfile + `paperless-blazor` compose service sit behind nginx at `/`.

## Build & test

Fallout-based, single entry point via the local tool manifest (`.config/dotnet-tools.json`: `fallout.globaltool 10.5.0`, and `reftrace` and `jetbrains.resharper.globaltools` for the warnings gate) and `.fallout/parameters.json`. Targets compose via `Pipeline/Components/*.cs` (`ICompile`, `IWarnings`, `ITest`, `ICoverage`, `ICoverageReport`, `IPipeline`).

```bash
dotnet tool restore                         # once per checkout
dotnet fallout Compile                      # full slnx build
dotnet fallout Warnings                     # warnings gate: build + Rider's inspections (ref warnings --gate)
dotnet fallout UnitTests                    # MTP v2 + xUnit v3, no containers
dotnet fallout IntegrationTests             # spins Testcontainers (Postgres, MinIO, RabbitMQ, ES)
dotnet fallout Coverage                     # Cobertura via the MTP CodeCoverage extension
dotnet fallout ReportCoverage --coverage-min-line 95 --coverage-min-branch 75 --coverage-format markdown --coverage-exclude-generated-param true --coverage-exclude-test-code-param true --coverage-exclude-external-param true --coverage-pattern "**/coverage.cobertura.xml"
```

CI enforces `--coverage-min-line 95 --coverage-min-branch 75` in `.github/workflows/ci.yml` and also publishes the markdown summary and Codecov diff.

The gate before a push is these commands, as CI runs them: `Warnings`, `UnitTests`, `IntegrationTests`, `Coverage` and `ReportCoverage`; `dotnet fallout Verify` with the `ReportCoverage` arguments runs the warnings gate, every test under coverage and the coverage gate in one go. A machine without a container runtime can run `Warnings` and `UnitTests` (35 s and 102 s from empty `bin` and `obj` as CI runs them, on this Mac on 2026-12-11) and leaves the Testcontainers suites to CI. Locally Fallout builds Debug and CI builds Release, where warnings are errors; `GITHUB_ACTIONS=true CI=true dotnet fallout <target>` builds on a laptop what CI builds.

The React/Angular UIs are `esproj` and build/test via Bun, never via Fallout. Blazor is a `.csproj` in the slnx, so `dotnet fallout Compile` builds it like any backend project:

```bash
cd PaperlessUI.Angular && bun install --frozen-lockfile && bun run start    # reference UI
cd PaperlessUI.React   && bun install --frozen-lockfile && bun run dev      # 1:1 React copy
dotnet run --project PaperlessUI.Blazor                                     # 1:1 Blazor copy (deployed behind nginx /)
cd e2e                 && bun install --frozen-lockfile && bun run test     # shared Playwright E2E across all 3 UIs
```

## CI

`.github/workflows/ci.yml` runs six parallel jobs on every push/PR:

| job | gate | runs |
|---|---|---|
| `Build & Test (backend)` | **required** | `dotnet tool restore` → Fallout `UnitTests` → `IntegrationTests` → `Coverage` → 95/75 `ReportCoverage` gate → Codecov upload |
| `Warnings (build + Rider)` | warnings | `dotnet tool restore` → Fallout `Warnings`: `ref warnings Paperless.slnx --gate` in Release |
| `Build & Test (PaperlessUI.Angular)` | frontend | `bun install --frozen-lockfile && bun run build && bun run test:coverage` (100% per-file Vitest gate) |
| `Build & Test (PaperlessUI.React)` | frontend | `bun install --frozen-lockfile && bun run lint && bun run build && bun run test:coverage` (100% per-file Vitest gate) |
| `E2E Contract (Angular, React, Blazor)` | frontend E2E | Shared `e2e/` Playwright suite (`bun run typecheck && bun run test`, 9 tests × 3 UIs = 27 tests against `e2e/mock-api.ts`) |
| `Container images` | images | `docker buildx build` of the three Dockerfiles compose.yaml builds (REST, Services, Blazor), no push; the only place they are built, since this Mac has no container runtime |

`PaperlessUI.Blazor` is a `.csproj` in the slnx, so the backend job compiles it as part of the Fallout build — there is no separate Blazor CI job; its Dockerfile + `paperless-blazor` compose service serve it behind nginx at `/`.

The workflow declares `concurrency:` (cancel-in-progress on PRs only) and least-privilege `permissions:` (read defaults; codecov/check annotations escalate as needed).

Coverage uploads to https://codecov.io/gh/ANcpLua/Paperless via tokenless OIDC. `codecov.yml` ignores host entry points, EF migrations, the pipeline, and test projects so the score reflects production surface only.

## Warnings

What the compiler, the .NET analyzers and Rider report as a warning comes from the shared rule set of ANcpLua.NET.Sdk (`docs/specs/shared-rule-set.md` in `ANcpLua/ANcpLua.NET.Sdk`). Since 6.0 (2026-12-11) it is an additional MSBuild SDK: every project stays on `Microsoft.NET.Sdk` or `Microsoft.NET.Sdk.Web`, the root `Directory.Build.props` names it once with `<Sdk Name="ANcpLua.NET.Sdk" />`, and `global.json` pins its version under `msbuild-sdks`. It reaches all seven C# projects, `Pipeline/Build.csproj` included, which has no `Directory.Build.props` of its own since then. The SDK also brings the two analyzers every C# project gets: ANcpLua.Ward since 6.1 (WD rules for mistakes coding agents make; `dotnet ward explain <ID>` prints a rule's fix), and since 6.2 (2026-12-13) Microsoft.CodeAnalysis.BannedApiAnalyzers, which it ships, with its banned-API list (RS0030). From 6.0 to 6.1 the repository declared that analyzer in `Directory.Packages.props` with a root `BannedSymbols.txt`; on 6.2 that list repeated 47 of the SDK's entries (RS0031) and was deleted. The SDK's list leaves out the clock reads, which Ward's WD3001 reports where TimeProvider exists. `Pipeline/Build.csproj` sets `<Ward>off</Ward>`: Ward's rules are for the product, not for a build script; the SDK's banned-API list reaches it and reports nothing there (2026-12-13). The two test projects reference AwesomeAssertions and its analyzers themselves.

- `dotnet fallout Warnings` runs `ref warnings Paperless.slnx --gate` in the build's configuration: it builds the solution, runs Rider's inspections on it and fails on each warning or error of either. It is a job of its own in `ci.yml`, and the `CI` and `Verify` targets run it before the suites. `.config/dotnet-tools.json` pins both tools: `ref` (RefTrace) and `jb`, which `ref` runs for Rider's part. On this Mac the target took 31 s of a 35 s run from empty `bin` and `obj` on 2026-12-11.
- Without `--gate`, `dotnet tool run ref -- warnings Paperless.slnx` lists each finding with its engine and a link to the rule, and `--files <file>...` limits the list to the files you changed.
- Fix a finding by a text edit where it is reported, then run again: the set holds rules whose fix is such an edit, and the second run shows whether the fix brought a new finding.
- A rule that is wrong for this repository is switched in `.editorconfig`, with the reason in a comment above the key (the set's spec, "How a repository deviates"). On 2026-12-11 the file holds no such key: its two `[*.cs]` keys are layout values (one group of usings, statements on the line of their `if`), which report nothing.
- `PaperlessREST.csproj` keeps one `NoWarn`, `AV0029;AV0030`, with its reason beside it: the two Asp.Versioning rules ask for Asp.Versioning.OpenApi and a document per API version, and two of their four lines lie in code that the ErrorOrX and OpenAPI generators emit (measured 2026-12-11). A `NoWarn` hides a line from the build and from Rider alike. `ref warnings` names the hidden IDs in its header and does not count them, so a new `NoWarn` takes a finding out of the gate. Until 5.1.13 the header also named CA1014, CS1573 and CS1591, which ANcpLua.NET.Sdk added to every project on it; 5.1.19 dropped them and the gate still passes (2026-12-11). It names SYSLIB0050 and SYSLIB0051, which `Fallout.Common` 10.5.0 adds to `Pipeline/Build.csproj`; with those two removed the project built in Release without a warning (2026-12-11).
- Fallout finds a target as an instance property, so the analyzers call a target in the build class unused (IDE0051) and ask for `static` (CA1822), which removes it from Fallout's list. Targets live in the component interfaces under `Pipeline/Components/`, where neither rule reports them.
- The set decides C# inspections only. Rider's HTML and Razor inspections run with their defaults: `Html.PathError` reported the link to `/hangfire` in `Home.razor` as a missing file until the path became a named constant.

## Coverage tooling — dotcov

Coverage uses `DotCov.Fallout` `4.7.1` (NuGet, owner `ANcpLua/dotcov`) as a Fallout component package — `Pipeline/Build.csproj` references it, `Pipeline/Build.cs` mixes `ICoverageReport` into the build class. Run the gate via `dotnet fallout ReportCoverage`:

- `--coverage-exclude-generated-param true`, `--coverage-exclude-test-code-param true`, and `--coverage-exclude-external-param true` strip generated files, test fixtures, and SourceLink `/_/` dependency frames before gating. Pass `--coverage-pattern "**/coverage.cobertura.xml"` so ReportGenerator's merged `Artifacts/coverage/Cobertura.xml` is not double-counted alongside the per-project MTP Cobertura files.
- `--coverage-min-line` / `--coverage-min-branch` set the gate threshold (DotCov.Fallout requires at least one threshold; CI passes `95 / 75`). Per-file numbers and the overall summary publish to the workflow log and `$GITHUB_STEP_SUMMARY` as markdown. Codecov-side gating is configured in `codecov.yml` (project: auto, patch: 80%).

## Fallout Cohesion (build code quality bar)

Keep build logic in pure C# fluent Fallout. Reject Bash / PS1 / Make / raw CLI in `Pipeline/`. The reusable patterns:

1. **OCP via interfaces.** `interface ICompile : IFalloutBuild { Target Compile => _ => _.Executes(...); }`. Compose with `.TryDependsOn<ICompile>()` so components stay decoupled.
2. **SRP per target.** One concern per target (Compile vs Pack vs Deploy). Group changes by reason.
3. **Typed inputs.** `[Parameter]` for inputs, `[Secret]` for keys, `[Solution(GenerateProjects=true)]` for project access. No magic strings.
4. **Loose dependencies.** `.TryDependsOn<T>()` lets a component opt in; `.DependsOn<T>()` is for the "knowing" side.
5. **Fluent builders.** `DotNetBuild(_ => _.SetConfiguration(c).SetVerbosity(v))` — never `SetArgument(...)`.
6. **Failure handling.** `.AssuredAfterFailure()` for cleanup, `.ProceedAfterFailure()` to continue on soft failure.
7. **Order is stated, not implied.** Fallout 10.5.0 orders two targets that no `DependsOn`, `Before` or `After` relates by where they are declared, not by how a third target names them: until 2026-12-10 `Verify` ran `ReportCoverage` before `Coverage`. A target that needs another one's output says `After`, or the producer says `Before`. `dotnet fallout <target> --skip` prints the plan and runs only that target's own body, so use it on targets whose body only logs (`CI`, `Verify`, `Dev`).

Anti-patterns that fail the self-check:

- [ ] Any inline shell in `Pipeline/`.
- [ ] Concrete class targets instead of interfaces — breaks OCP.
- [ ] Hardcoded project names instead of `Solution.GetProject("...")`.

## Gotchas hit in this session — don't repeat

- **Fallout version line**: Fallout's `11.0.x` packages on nuget.org are older unlisted builds; `10.5.0` is the active listed stable release for `Fallout.Common`, `Fallout.Components`, and `Fallout.GlobalTool` (checked 2026-12-08).
- **Fallout on `.NET 11.0.100`**: `Pipeline/Build.csproj` sets `<UseAppHost>false</UseAppHost>` so the Fallout host runs cleanly via `Build.dll`, and keeps `NuGet.Frameworks` in runtime assets (required by `Fallout.Tooling`'s `NuGetPackageResolver` for `GitVersion` and `ReportGenerator`).
- **`secrets.CODECOV_TOKEN` empty for tokenless upload**: passing `token: ${{ secrets.CODECOV_TOKEN }}` when no secret exists expands to an empty string the Codecov CLI rejects as `Got unexpected extra arguments (***)`. Omit the line entirely for public repos.
- **BackgroundService race in tests**: `BackgroundService.StartAsync` returns before `ExecuteAsync` runs. Don't wait on a log predicate that's already true for an empty snapshot (`_ => true`). Signal via `TaskCompletionSource` from a mock's `DisposeAsync` or `AckAsync`, then await that.
- **Hangfire NU1107**: Hangfire + Hangfire.AspNetCore must move together. Renovate split them once and broke restore on `main` for days.
- **Fallout sets `DOTNET_ROLL_FORWARD=Major`** for the build process, and every process it starts inherits it. On a GitHub runner, which has the .NET 8 and 9 runtimes beside 10 and 11, `jb inspectcode` then stopped at its start with exit 134, "Could not load file or assembly 'System.Runtime, Version=10.0.0.0'" (2026-12-11); this Mac, without runtimes below 10, passed. `IWarnings` starts `ref` without the variable; a new target that starts jb or another .NET tool does the same.
- **Gemini placeholder key**: `.env.test` ships `GEMINI__APIKEY=test-gemini-key-placeholder`. The integration test must mock `ITextSummarizer` (`FakeTextSummarizer` in `PaperlessServices.Tests/Integration/`), not hit the real API.
- **`.NET 11.0.100` Debug `StaticWebAssets` in `PaperlessREST.Tests`**: `PaperlessREST.Tests.csproj` sets `<StaticWebAssetsEnabled>false</StaticWebAssetsEnabled>` to avoid a Debug `BlazorWeb.HotReload` JSModule build error when referencing a Web SDK project.
- **C# 15 union `ErrorOr<T>` + `CA1508` / `EOE037`**: use `if (result.Value is Failure failure) return failure;` and `result.SuccessValue` rather than `result is Failure` (triggers false-positive `CA1508`) or raw `.Value` (flagged by `EOE037`).
- **ANcpLua.NET.Sdk in Dockerfiles**: the root `Directory.Build.props` names `ANcpLua.NET.Sdk` (version pinned in `global.json` msbuild-sdks) and holds the global usings the code relies on. For docker builds, `global.json` + `nuget.config` + `Directory.Build.props` + `Directory.Packages.props` + `Version.props` must be COPYed into the build context BEFORE `dotnet restore`: without `Directory.Build.props` a project builds without the SDK's defaults and the global usings, and without `global.json` the SDK resolver errors with "Could not resolve SDK". All three .NET Dockerfiles do this; if you copy a Dockerfile for a new project, preserve those COPY lines.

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
| .NET SDK | 11.0.101 (`global.json`, rollForward latestFeature; the Dockerfiles' `sdk:11.0` and `aspnet:11.0` digests carry SDK 11.0.101 and runtime 11.0.1, 2026-12-13) + `ANcpLua.NET.Sdk` 6.2.1 (`global.json` `msbuild-sdks`, named in `Directory.Build.props`) |
| Analyzers | ANcpLua.Ward (WD rules for mistakes coding agents make; ANcpLua.NET.Sdk 6.1 installs it), Microsoft.CodeAnalysis.BannedApiAnalyzers with the SDK's banned-API list (ANcpLua.NET.Sdk 6.2 ships both) |
| EF Core / .NET 11 runtime line | 11.0.1 (`Version.props:DotNetRuntimeVersion`) |
| ErrorOrX | 7.1.0 (C# 15 union `ErrorOr<T>`) |
| Hangfire | 1.8.25 (Hangfire + Hangfire.AspNetCore share `$(HangfireVersion)` MSBuild var; Hangfire.PostgreSql 1.21.1) |
| Scalar.AspNetCore | 3.4.4 |
| Fallout / DotCov.Fallout | 10.5.0 / 4.7.1 (`.config/dotnet-tools.json` + `Version.props`) |
| RefTrace / jb (JetBrains.ReSharper.GlobalTools) | 0.19.0 / 2026.3.1 (`.config/dotnet-tools.json`, both without roll-forward) |
| xUnit / AwesomeAssertions | v3 4.0.4 + MTP v2 (`Version.props:XunitV3MtpV2Version`) / 9.6.0 |
| SWEN3.Paperless.RabbitMq | 2.3.1 |
| React | 19.x + Vite 8 + TypeScript 6 (Bun 1.4.5) |
| Angular | 21 (Bun 1.4.5) |
| E2E | Playwright 1.61.1 (`e2e/`, shared across Angular, React, Blazor) |
| Postgres / RabbitMQ / MinIO / Elasticsearch | 17-alpine / 4.3.0-management / RELEASE-date-pinned / 9.1.3 |

## House rules

- Commit directly to `main` after the local gate passes and push at once (no pull request required; as of 2026-12-07 GitHub branch protection on `main` blocks force-pushes and deletions, with `enforce_admins: false` and no required PR reviews or status checks).
- No "AI slop" in commit messages or PR titles/bodies. Write what the change does and why, no meta narration.
- Don't rewrite a test to pass; rewrite the production code (or the timing) to make the assertion truthful. See `OcrWorker.EmptyStream_CompletesGracefully` for the canonical fix.
