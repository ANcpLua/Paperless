namespace PaperlessServices.Features.OcrProcessing.Application;

/// <summary>
///     Application service that orchestrates OCR document processing workflow.
///     Coordinates: Download from storage → Extract text via OCR → Index in search
/// </summary>
public class OcrProcessor(
	IStorageService storageService,
	IPdfExtractor pdfExtractor,
	ISearchIndexService searchService,
	TimeProvider timeProvider,
	ILogger<OcrProcessor> logger
) : IOcrProcessor
{
	public async Task<ErrorOr<OcrEvent>> ProcessDocumentAsync(
		OcrCommand command,
		CancellationToken cancellationToken = default)
	{
		// Step 1: Download PDF from storage
		return await DownloadAsync(command.FilePath, cancellationToken) switch
		{
			Failure streamFailure => streamFailure,
			Success<Stream>(var stream) => await ExtractAndIndexAsync(command, stream, cancellationToken),
		};
	}

	private async Task<ErrorOr<OcrEvent>> ExtractAndIndexAsync(
		OcrCommand command,
		Stream stream,
		CancellationToken cancellationToken)
	{
		await using Stream ownedStream = stream;

		// Step 2: Extract text using OCR
		return await pdfExtractor.ExtractTextAsync(ownedStream, cancellationToken) switch
		{
			Failure textFailure => textFailure,
			Success<string>(var text) => await IndexAndCompleteAsync(command, text, cancellationToken),
		};
	}

	private async Task<ErrorOr<OcrEvent>> IndexAndCompleteAsync(
		OcrCommand command,
		string text,
		CancellationToken cancellationToken)
	{
		// Step 3: Index document in search engine
		await searchService.IndexDocumentAsync(
			command.JobId,
			command.FileName,
			text,
			command.CreatedAt,
			cancellationToken
		);

		logger.LogInformation("Successfully processed OCR job {JobId}", command.JobId);

		return new OcrEvent(command.JobId, "Completed", text, timeProvider.GetUtcNow());
	}

	private async Task<ErrorOr<Stream>> DownloadAsync(string filePath, CancellationToken cancellationToken)
	{
		try
		{
			Stream stream = await storageService.DownloadAsync(filePath, cancellationToken);
			return stream;
		}
		catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
		{
			throw;
		}
		catch (Exception ex)
		{
			logger.LogError(ex, "Failed to download file: {FilePath}", filePath);
			return OcrErrors.DownloadFailed(filePath);
		}
	}
}
