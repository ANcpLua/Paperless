using System.Net;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Kiota.Abstractions;
using Microsoft.Kiota.Abstractions.Authentication;
using Microsoft.Kiota.Http.HttpClientLibrary;
using PaperlessUI.Blazor.Api;
using PaperlessUI.Blazor.Models;
using Polly.Timeout;
using ApiModels = PaperlessUI.Blazor.Api.Models;

namespace PaperlessUI.Blazor.Services;

/// <summary>Result of a document upload call, distinguishing HTTP ProblemDetails from network faults.</summary>
public sealed record UploadOutcome(DocumentSummary? Document, string? ProblemDetail, bool IsNetworkError);

/// <summary>Result of a document delete call, distinguishing HTTP status failures from network faults.</summary>
public sealed record DeleteOutcome(bool Succeeded, bool IsNetworkError);

/// <summary>
///     The page's calls to PaperlessREST, made with <see cref="PaperlessRestClient" />, the client Kiota generates from
///     openapi/paperless.json into <c>Api/</c> (<c>dotnet kiota update -o Api</c>). It maps the generated DTOs to
///     <see cref="DocumentSummary" /> and turns an HTTP error into the exceptions and outcomes the page handles.
/// </summary>
public sealed class PaperlessApiClient : IDisposable
{
    public const string ReadClientName = "paperless-read";
    public const string WriteClientName = "paperless-write";
    public const int PageSize = 50;
    public const long MaxUploadBytes = 10L * 1024 * 1024; // matches PaperlessREST FileUploadConstraints.MaxFileSizeBytes

    private readonly HttpClient _readHttp;
    private readonly HttpClient _writeHttp;
    private readonly HttpClientRequestAdapter _readAdapter;
    private readonly HttpClientRequestAdapter _writeAdapter;
    private readonly PaperlessRestClient _readApi;
    private readonly PaperlessRestClient _writeApi;

    public PaperlessApiClient(IHttpClientFactory factory)
    {
        // Safe reads use the resilient client; unsafe writes (POST/DELETE) use the non-retrying client.
        _readHttp = factory.CreateClient(ReadClientName);
        _writeHttp = factory.CreateClient(WriteClientName);
        _readAdapter = new HttpClientRequestAdapter(new AnonymousAuthenticationProvider(), httpClient: _readHttp)
        {
            BaseUrl = _readHttp.BaseAddress?.ToString().TrimEnd('/')
        };
        _writeAdapter = new HttpClientRequestAdapter(new AnonymousAuthenticationProvider(), httpClient: _writeHttp)
        {
            BaseUrl = _writeHttp.BaseAddress?.ToString().TrimEnd('/')
        };
        _readApi = new PaperlessRestClient(_readAdapter);
        _writeApi = new PaperlessRestClient(_writeAdapter);
    }

    public void Dispose()
    {
        _readAdapter.Dispose();
        _writeAdapter.Dispose();
        _readHttp.Dispose();
        _writeHttp.Dispose();
    }

    /// <summary>GetDocuments: GET /api/v1/documents.</summary>
    public async Task<IReadOnlyList<DocumentSummary>> GetDocumentsAsync(CancellationToken ct = default)
    {
        var page = await Call(() => _readApi.Api.V1.Documents.GetAsync(
            static request => request.QueryParameters.PageSize = PageSize, ct));
        return page?.Items?.ConvertAll(ToSummary) ?? [];
    }

    /// <summary>SearchDocuments: GET /api/v1/documents/search.</summary>
    public async Task<IReadOnlyList<DocumentSummary>> SearchAsync(
        string query, int limit = PageSize, CancellationToken ct = default)
    {
        var hits = await Call(() => _readApi.Api.V1.Documents.Search.GetAsync(request =>
        {
            request.QueryParameters.Query = query;
            request.QueryParameters.Limit = limit;
        }, ct));
        return hits?.ConvertAll(static hit => new DocumentSummary
        {
            Id = hit.Id ?? Guid.Empty,
            FileName = hit.FileName ?? string.Empty,
            Status = hit.Status ?? string.Empty,
            CreatedAt = hit.CreatedAt,
            Content = hit.Content,
            Summary = hit.Summary
        }) ?? [];
    }

    /// <summary>UploadDocument: POST /api/v1/documents, the PDF as multipart/form-data.</summary>
    public async Task<UploadOutcome> UploadAsync(IBrowserFile file, CancellationToken ct = default)
    {
        if (file.Size > MaxUploadBytes)
        {
            return new UploadOutcome(
                Document: null,
                ProblemDetail: "File size cannot exceed 10 MB",
                IsNetworkError: false);
        }

        try
        {
            // The browser's file stream reads only asynchronously and Kiota writes multipart parts synchronously,
            // so the file is copied into memory first (at most MaxUploadBytes).
            await using var browserStream = file.OpenReadStream(MaxUploadBytes, ct);
            using var buffer = new MemoryStream();
            await browserStream.CopyToAsync(buffer, ct);
            buffer.Position = 0;

            var body = new MultipartBody();
            body.AddOrReplacePart("file", "application/pdf", buffer, file.Name);

            var created = await _writeApi.Api.V1.Documents.PostAsync(body, cancellationToken: ct);
            return new UploadOutcome(created is null ? null : ToSummary(created), ProblemDetail: null, IsNetworkError: false);
        }
        catch (IOException)
        {
            return new UploadOutcome(Document: null, "File could not be read or exceeds 10 MB", IsNetworkError: false);
        }
        catch (ApiModels.HttpValidationProblemDetails problem)
        {
            return new UploadOutcome(Document: null, problem.Detail ?? "upload failed", IsNetworkError: false);
        }
        catch (ApiModels.ProblemDetails problem)
        {
            return new UploadOutcome(Document: null, problem.Detail ?? "upload failed", IsNetworkError: false);
        }
        catch (ApiException)
        {
            return new UploadOutcome(Document: null, "upload failed", IsNetworkError: false);
        }
        catch (HttpRequestException)
        {
            return new UploadOutcome(Document: null, ProblemDetail: null, IsNetworkError: true);
        }
        catch (TimeoutRejectedException)
        {
            return new UploadOutcome(Document: null, ProblemDetail: null, IsNetworkError: true);
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            return new UploadOutcome(Document: null, ProblemDetail: null, IsNetworkError: true);
        }
    }

    /// <summary>DeleteDocument: DELETE /api/v1/documents/{id}.</summary>
    public async Task<DeleteOutcome> DeleteAsync(Guid id, CancellationToken ct = default)
    {
        try
        {
            await _writeApi.Api.V1.Documents[id].DeleteAsync(cancellationToken: ct);
            return new DeleteOutcome(Succeeded: true, IsNetworkError: false);
        }
        catch (ApiException)
        {
            return new DeleteOutcome(Succeeded: false, IsNetworkError: false);
        }
        catch (HttpRequestException)
        {
            return new DeleteOutcome(Succeeded: false, IsNetworkError: true);
        }
        catch (TimeoutRejectedException)
        {
            return new DeleteOutcome(Succeeded: false, IsNetworkError: true);
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            return new DeleteOutcome(Succeeded: false, IsNetworkError: true);
        }
    }

    // An HTTP error status arrives from Kiota as ApiException (or the generated ProblemDetails); the page treats it
    // like a failed request, as it did with HttpClient's GetFromJsonAsync.
    private static async Task<T?> Call<T>(Func<Task<T?>> request)
    {
        try
        {
            return await request();
        }
        catch (ApiException error)
        {
            throw new HttpRequestException(error.Message, error, (HttpStatusCode)error.ResponseStatusCode);
        }
    }

    private static DocumentSummary ToSummary(ApiModels.DocumentDto dto) => new()
    {
        Id = dto.Id ?? Guid.Empty,
        FileName = dto.FileName ?? string.Empty,
        Status = dto.Status ?? string.Empty,
        CreatedAt = dto.CreatedAt,
        ProcessedAt = dto.ProcessedAt,
        Content = dto.Content,
        Summary = dto.Summary,
        SummaryGeneratedAt = dto.SummaryGeneratedAt
    };

    private static DocumentSummary ToSummary(ApiModels.CreateDocumentResponse created) => new()
    {
        Id = created.Id ?? Guid.Empty,
        FileName = created.FileName ?? string.Empty,
        Status = created.Status ?? string.Empty,
        CreatedAt = created.CreatedAt
    };
}
