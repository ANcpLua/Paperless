using DotCov.Fallout;
using Fallout.Common;
using Serilog;

namespace Build.Components;

/// <summary>
///     Pipeline targets: each one orders targets of the other components and adds no build step of its own.
/// </summary>
/// <remarks>
///     Fallout finds a target as an instance property. In the build class these were private properties without
///     instance data, which the analyzers report as unused (IDE0051) and as candidates for <c>static</c>
///     (CA1822); a static one is no target any more. As members of a component they are neither.
/// </remarks>
internal interface IPipeline : ICoverage, IWarnings
{
	/// <summary>Print build info at start.</summary>
	Target Print => d => d
		.Unlisted()
		.Before<ICompile>(x => x.Clean)
		.Executes(() =>
		{
			var gitVersion = GitVersion;

			Log.Information("═══════════════════════════════════════════════════════════════");
			Log.Information("  Configuration : {Configuration}", Configuration);
			Log.Information("  Version       : {Version}", gitVersion?.FullSemVer ?? "N/A");
			Log.Information("  Branch        : {Branch}", gitVersion?.BranchName ?? "N/A");
			Log.Information("  Commit        : {Sha}", gitVersion?.Sha?[..8] ?? "N/A");
			Log.Information("  Solution      : {Solution}", Solution.FileName);
			Log.Information("  IsServerBuild : {IsServer}", IsServerBuild);
			Log.Information("═══════════════════════════════════════════════════════════════");
		});

	/// <summary>Full CI pipeline: Clean → Warnings → Compile → Test → Coverage.</summary>
	Target CI => d => d
		.Description("Full CI pipeline")
		.DependsOn<ICompile>(x => x.Clean)
		.DependsOn<IWarnings>(x => x.Warnings)
		.DependsOn<ICoverage>(x => x.Coverage)
		.Executes(() =>
		{
			Log.Information("CI pipeline completed successfully");
		});

	/// <summary>
	///     One-shot local verify: Clean → Warnings → Compile → all tests with Cobertura → DotCov gate.
	///     Mirrors what CI runs end-to-end; ideal for the coverage push iterator loop.
	/// </summary>
	/// <remarks>
	///     Threshold overrides flow through as usual, e.g.
	///     <c>dotnet fallout Verify --coverage-min-line 95 --coverage-min-branch 75 --coverage-exclude-generated-param true --coverage-pattern "**/coverage.cobertura.xml"</c>.
	///     DotCov.Fallout requires at least one of <c>--coverage-min-line</c> or <c>--coverage-min-branch</c>.
	/// </remarks>
	Target Verify => d => d
		.Description("Warnings gate + all tests + Cobertura + DotCov gate in one run")
		.DependsOn<ICompile>(x => x.Clean)
		.DependsOn<IWarnings>(x => x.Warnings)
		.DependsOn<ICoverage>(x => x.Coverage)
		.DependsOn<ICoverageReport>(x => x.ReportCoverage)
		.Executes(() =>
		{
			Log.Information("Verify completed — artifacts in Artifacts/coverage/");
		});

	/// <summary>Start full stack for development.</summary>
	Target Dev => d => d
		.Description("Start development environment (Docker + compile)")
		.DependsOn<IDockerCompose>(x => x.DockerUp)
		.DependsOn<ICompile>(x => x.Compile)
		.Executes(() =>
		{
			Log.Information("Development environment ready");
			Log.Information("  Dashboard: http://localhost:18888");
			Log.Information("  API:       http://localhost:8080");
		});
}
