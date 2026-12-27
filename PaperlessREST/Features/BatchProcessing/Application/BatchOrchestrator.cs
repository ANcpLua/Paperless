namespace PaperlessREST.Features.BatchProcessing.Application;

public interface IReportProcessor
{
	Task<ErrorOr<ProcessingResult>> ProcessAsync(string path, CancellationToken ct);
}

public sealed record ProcessingResult(
	int ProcessedCount,
	int SkippedCount);

public sealed class BatchOrchestrator(
	IOptions<BatchOptions> options,
	IFileSystem fs,
	TimeProvider time,
	IReportProcessor processor,
	ILogger<BatchOrchestrator> logger)
{
	private const string ProcessingExt = ".processing";
	private const string FailedExt = ".failed";
	private readonly BatchOptions _opts = options.Value;

	[DisableConcurrentExecution(3600)]
	[AutomaticRetry(Attempts = 3, DelaysInSeconds = [20, 60, 300])]
	public async Task ProcessAsync(IJobCancellationToken token)
	{
		logger.LogInformation(
			"Batch job '{JobId}' started. Pattern: '{Pattern}', Input: '{InputPath}'",
			BatchOptions.JobId, _opts.FilePattern, _opts.InputPath);

		var paths = ClaimFiles();
		int processed = 0, quarantined = 0;

		if (paths.Count == 0)
		{
			logger.LogDebug("Batch job '{JobId}' found no files", BatchOptions.JobId);
		}
		else
		{
			logger.LogDebug("Batch job '{JobId}' processing {Count} file(s)", BatchOptions.JobId, paths.Count);
		}

		foreach (var path in paths)
		{
			token.ThrowIfCancellationRequested();

			if (await ProcessFileAsync(path, token.ShutdownToken))
			{
				processed++;
				continue;
			}

			quarantined++;
		}

		logger.LogInformation(
			"Batch job '{JobId}' completed: {Processed} processed, {Quarantined} quarantined",
			BatchOptions.JobId, processed, quarantined);
	}

	private List<string> ClaimFiles()
	{
		var inputDir = fs.DirectoryInfo.New(_opts.InputPath);
		inputDir.Create();

		List<string> claimed = [];

		ReclaimOrphanedFiles(inputDir, claimed);
		ClaimNewFiles(inputDir, claimed);

		return claimed;
	}

	private void ReclaimOrphanedFiles(IDirectoryInfo inputDir, List<string> claimed)
	{
		foreach (var orphan in inputDir.EnumerateFiles($"*{ProcessingExt}"))
		{
			logger.LogInformation("Reclaiming orphaned file: {File}", orphan.Name);
			claimed.Add(orphan.FullName);
		}
	}

	private void ClaimNewFiles(IDirectoryInfo inputDir, List<string> claimed)
	{
		foreach (var file in inputDir.EnumerateFiles(_opts.FilePattern))
		{
			if (file.Name.EndsWith(ProcessingExt, StringComparison.OrdinalIgnoreCase))
			{
				continue;
			}

			var claimedPath = $"{file.FullName}{ProcessingExt}";

			try
			{
				fs.File.Move(file.FullName, claimedPath, false);
				logger.LogInformation("Claimed file: {File}", file.Name);
				claimed.Add(claimedPath);
			}
			catch (IOException ex)
			{
				logger.LogWarning(ex, "Could not claim '{File}'", file.Name);
			}
		}
	}

	private async Task<bool> ProcessFileAsync(string path, CancellationToken ct)
	{
		var fileName = Path.GetFileName(path);
		var originalName = fileName[..^ProcessingExt.Length];

		logger.LogInformation("Processing file: {File}", originalName);

		var result = await processor.ProcessAsync(path, ct);

		return result switch
		{
			Failure failure => QuarantineFile(path, originalName, failure),
			Success<ProcessingResult>(var processed) => ArchiveFile(path, originalName, processed),
		};
	}

	private bool QuarantineFile(string path, string originalName, Failure failure)
	{
		var first = failure.Errors[0];
		logger.LogError(
			"File {File} quarantined: [{Code}] {Description}",
			originalName, first.Code, first.Description);

		MoveFileOrThrow(path, _opts.ErrorPath, originalName, FailedExt);
		return false;
	}

	private bool ArchiveFile(string path, string originalName, ProcessingResult processed)
	{
		MoveFileOrThrow(path, _opts.ArchivePath, originalName);

		logger.LogInformation(
			"Successfully processed {File}: {Processed} processed, {Skipped} skipped",
			originalName, processed.ProcessedCount, processed.SkippedCount);

		return true;
	}

	private void MoveFileOrThrow(string sourcePath, string destinationDir, string originalName,
		string statusSuffix = "")
	{
		fs.DirectoryInfo.New(destinationDir).Create();

		var timestamp = time.GetUtcNow().UtcDateTime;
		var destFileName = $"{originalName}.{timestamp:yyyyMMdd_HHmmss_fffffff}_{Guid.NewGuid():N}{statusSuffix}";
		var destPath = fs.Path.Combine(destinationDir, destFileName);

		if (!fs.File.Exists(sourcePath))
		{
			logger.LogWarning("Source file no longer exists: {File}", sourcePath);
			return;
		}

		try
		{
			fs.File.Move(sourcePath, destPath);
			logger.LogInformation("Moved file to: {Destination}", destPath);
		}

		catch (Exception ex)
		{
			var message = $"Infrastructure error moving file '{sourcePath}' to '{destPath}'";
			logger.LogError(ex, "{Message} - Hangfire will retry", message);
			throw new IOException(message, ex);
		}
	}
}
