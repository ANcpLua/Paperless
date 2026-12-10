using Build.Components;
using DotCov.Fallout;
using Fallout.Common;
using Fallout.Common.IO;

namespace Build;

/// <summary>
///     Fallout Build composition root.
///     All targets are inherited from interface-based build components.
/// </summary>
/// <remarks>
///     Components:
///     - IHasSolution: Shared Solution, paths
///     - IRestore: NuGet package restore
///     - ICompile: Build with GitVersion
///     - IWarnings: ref warnings gate over the build and Rider's inspections
///     - ITest: xUnit v3 / MTP testing
///     - ICoverage: Code coverage with ReportGenerator
///     - ICoverageReport (DotCov.Fallout): Cobertura aggregation, gating, and Markdown summary
///     - IChangelog: Git-based changelog generation
///     - IDockerBuild: Application image builds
///     - IDockerCompose: Docker Compose orchestration
///     - IPipeline: CI, Verify, Dev and Print, which order targets of the components above
///
/// CI is hand-authored at .github/workflows/ci.yml.
/// </remarks>
internal sealed class Build : FalloutBuild,
	// Core build pipeline
	IRestore,
	ICompile,
	IWarnings,
	IChangelog,
	// Testing
	ITest,
	ICoverage,
	ICoverageReport,
	// Docker
	IDockerBuild,
	IDockerCompose,
	// Pipelines over the components above
	IPipeline
{
	// DotCov.Fallout scans this directory for Cobertura XML reports.
	// Point it at the same per-project subdirs ICoverage writes to.
	AbsolutePath ICoverageReport.CoverageSearchDirectory => ((IHasSolution)this).CoverageDirectory;

	/// <summary>Entry point - default target is Test.</summary>
	public static int Main() => Execute<Build>(x => ((ITest)x).Test);
}
