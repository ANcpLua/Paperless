using Fallout.Common;
using Fallout.Common.Tooling;

namespace Build.Components;

/// <summary>
///     The warnings gate: every warning or error of the build and of Rider's inspections fails the run.
/// </summary>
/// <remarks>
///     <c>ref warnings --gate</c> (RefTrace) restores and builds the solution itself, rebuilds it into a folder of
///     its own with warnings left as warnings, runs <c>jb inspectcode</c> on it and prints one line per finding.
///     Both tools are pinned in <c>.config/dotnet-tools.json</c>; the rules come from the shared rule set of
///     ANcpLua.NET.Sdk and the keys in <c>.editorconfig</c>.
/// </remarks>
internal interface IWarnings : ICompile
{
	// No DependsOn on Compile: where the configuration treats warnings as errors, Compile stops at the first
	// project with a warning, and this target lists the warnings of every project. In a run with the suites it
	// comes before them, so a finding fails the run in its first minute.
	Target Warnings => d => d
		.Description("Fail on every warning or error of the build and of Rider's inspections (ref warnings --gate)")
		.After<ICompile>(x => x.Clean)
		.Before<ICompile>(x => x.Compile)
		.Executes(() =>
		{
			IProcess process = ProcessTasks.StartProcess(
				ToolPathResolver.GetPathExecutable("dotnet"),
				$"tool run ref -- warnings \"{GetSolutionPath()}\" --gate --configuration {Configuration}",
				RootDirectory,
				logOutput: true);

			process.AssertZeroExitCode();
		});
}
