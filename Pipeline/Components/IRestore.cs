using Fallout.Common;
using Fallout.Common.Tools.DotNet;
using Serilog;
using static Fallout.Common.Tools.DotNet.DotNetTasks;

namespace Build.Components;

/// <summary>
///     NuGet package restore component.
/// </summary>
internal interface IRestore : IHasSolution
{
	Target Restore => d => d
		.Description("Restore NuGet packages")
		.Executes(() =>
		{
			DotNetRestore(s => s
				.SetProjectFile(GetSolutionPath()));

			Log.Information("Restored: {Solution}", Solution.FileName);
		});
}
