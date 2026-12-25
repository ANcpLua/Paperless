using DotCov.Fallout;
using Fallout.Common;
using Fallout.Common.IO;
using Fallout.Common.Tools.ReportGenerator;
using Fallout.Solutions;
using Serilog;
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using static Fallout.Common.Tools.ReportGenerator.ReportGeneratorTasks;

namespace Build.Components;

/// <summary>
///     Code coverage component with ReportGenerator integration.
/// </summary>
internal interface ICoverage : ITest
{
	private static readonly JsonSerializerOptions JsonOptions = new()
	{
		WriteIndented = true,
		PropertyNamingPolicy = JsonNamingPolicy.CamelCase
	};

	// The report reads what this target writes, so it runs after it. Without TryBefore, Fallout 10.5.0 ordered the
	// two by where they are declared and not by how Verify names them: `dotnet fallout Verify` ran ReportCoverage
	// first, on the files of an earlier run or on none (its plan, read on 2026-12-10).
	Target Coverage => d => d
		.Description("Run tests with code coverage")
		.DependsOn<ICompile>(x => x.Compile)
		.TryBefore<ICoverageReport>(x => x.ReportCoverage)
		.Produces(CoverageDirectory / "**")
		.Executes(() =>
		{
			CoverageDirectory.CreateOrCleanDirectory();
			TestResultsDirectory.CreateOrCleanDirectory();

			foreach (var project in TestProjects)
			{
				var coverageFile = CoverageDirectory / project.Name / "coverage.cobertura.xml";
				coverageFile.Parent.CreateDirectory();
				RunTestWithCoverage(project, coverageFile);
			}

			GenerateCoverageReports();
			GenerateAiCoverageSummary();
		});

	private void RunTestWithCoverage(Project project, AbsolutePath coverageOutput)
	{
		Log.Information("Running tests with coverage: {Project}", project.Name);

		var mtp = MtpExtensions.Mtp()
			.ReportTrx($"{project.Name}.trx")
			.IgnoreExitCode(8)
			.CoverageCobertura(coverageOutput);

		if (StopOnFail == true)
			mtp.StopOnFail();

		if (LiveOutput == true || IsLocalBuild)
			mtp.ShowLiveOutput();

		ExecuteMtpTestInternal(project, mtp);
	}

	private void GenerateCoverageReports()
	{
		IReadOnlyCollection<AbsolutePath>? coverageFiles = CoverageDirectory.GlobFiles("**/coverage.cobertura.xml");

		if (coverageFiles.Count is 0)
		{
			Log.Warning("No coverage files found in {Directory}", CoverageDirectory);
			return;
		}

		Log.Information("Generating coverage reports from {Count} file(s)", coverageFiles.Count);

		var settings = new ReportGeneratorSettings()
			.SetReports(coverageFiles.Select(f => f.ToString()))
			.SetTargetDirectory(CoverageDirectory)
			.SetReportTypes(
				ReportTypes.Html,
				ReportTypes.Cobertura,
				ReportTypes.TextSummary,
				ReportTypes.Badges)
			// "-*.Tests" does not match Paperless.TestSupport, so the shared fixtures were
			// reported as product code until [assembly: ExcludeFromCodeCoverage] was added
			// there. That attribute is the mechanism; this pattern is the backstop.
			.SetAssemblyFilters("-Microsoft.*", "-System.*", "-xunit.*", "-*.Tests", "-*.TestSupport")
			.SetClassFilters("-*.Migrations.*", "-*.Generated.*", "-*+<*>d__*");

		if (IsServerBuild && GitVersion is not null)
		{
			settings = settings.SetTag(GitVersion.FullSemVer);
		}

		ReportGenerator(settings);

		Log.Information("Coverage reports generated: {Directory}", CoverageDirectory);
	}

	private void GenerateAiCoverageSummary()
	{
		var summaryFile = CoverageDirectory / "Summary.txt";
		var jsonOutput = CoverageDirectory / "coverage.summary.json";

		if (!summaryFile.FileExists())
		{
			Log.Warning("Summary.txt not found, skipping AI summary generation");
			return;
		}

		try
		{
			var lines = File.ReadAllLines(summaryFile);
			var summary = ParseCoverageSummary(lines);
			File.WriteAllText(jsonOutput, JsonSerializer.Serialize(summary, JsonOptions));
			Log.Information("AI coverage summary: {Path}", jsonOutput);
		}
		catch (Exception ex)
		{
			Log.Warning(ex, "Failed to generate AI coverage summary");
		}
	}

	private static Dictionary<string, object> ParseCoverageSummary(string[] lines)
	{
		Dictionary<string, object> metrics = new();

		foreach (var line in lines)
		{
			if (line.Contains("Line coverage:"))
				metrics["lineCoverage"] = ExtractPercentage(line);
			else if (line.Contains("Branch coverage:"))
				metrics["branchCoverage"] = ExtractPercentage(line);
			else if (line.Contains("Method coverage:"))
				metrics["methodCoverage"] = ExtractPercentage(line);
			else if (line.Contains("Coverable lines:"))
				metrics["coverableLines"] = ExtractNumber(line);
			else if (line.Contains("Covered lines:"))
				metrics["coveredLines"] = ExtractNumber(line);
		}

		return new Dictionary<string, object>
		{
			["generatedAt"] = DateTime.UtcNow.ToString("O"),
			["metrics"] = metrics
		};
	}

	private static double ExtractPercentage(ReadOnlySpan<char> line)
	{
		var colonIdx = line.IndexOf(':');
		var percentIdx = line.IndexOf('%');
		if (colonIdx < 0 || percentIdx <= colonIdx) return 0;
		return double.TryParse(line[(colonIdx + 1)..percentIdx].Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var result)
			? result
			: 0;
	}

	private static int ExtractNumber(ReadOnlySpan<char> line)
	{
		var colonIdx = line.IndexOf(':');
		if (colonIdx < 0) return 0;
		return int.TryParse(line[(colonIdx + 1)..].Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var result)
			? result
			: 0;
	}
}
