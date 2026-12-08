using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.AspNetCore.Components.Forms;
using PaperlessUI.Blazor.Models;
using Polly.Timeout;

namespace PaperlessUI.Blazor.Services;

/// <summary>Result of a document upload call, distinguishing HTTP ProblemDetails from network faults.</summary>
public sealed record UploadOutcome(CreateDocumentResponse? Document, string? ProblemDetail, bool IsNetworkError);

/// <summary>Result of a document delete call, distinguishing HTTP status failures from network faults.</summary>
public sealed record DeleteOutcome(bool Succeeded, bool IsNetworkError);

/// <summary>REST calls to PaperlessREST's document API. One instance per request (transient typed client).</summary>
public sealed class PaperlessApiClient(HttpClient http)
{
    public const int PageSize = 50;
    public const long MaxUploadBytes = 50L * 1024 * 1024; // matches nginx client_max_body_size 50m

    private static readonly JsonSerializerOptions s_json = new(JsonSerializerDefaults.Web);

    public async Task<IReadOnlyList<DocumentDto>> GetDocumentsAsync(CancellationToken ct = default)
    {
        var page = await http.GetFromJsonAsync<PaginatedDocumentsResponse>(
            $"/api/v1/documents?PageSize={PageSize}", s_json, ct);
        return page?.Items ?? [];
    }

    public async Task<IReadOnlyList<DocumentDto>> SearchAsync(
        string query, int limit = PageSize, CancellationToken ct = default)
    {
        var url = $"/api/v1/documents/search?Query={Uri.EscapeDataString(query)}&Limit={limit}";
        var hits = await http.GetFromJsonAsync<List<DocumentSearchResultDto>>(url, s_json, ct);
        return hits?.ConvertAll(static h => new DocumentDto
        {
            Id = h.Id,
            FileName = h.FileName,
            Status = h.Status,
            CreatedAt = h.CreatedAt,
            Content = h.Content,
            Summary = h.Summary
        }) ?? [];
    }

    public async Task<UploadOutcome> UploadAsync(IBrowserFile file, CancellationToken ct = default)
    {
        try
        {
            using var content = new MultipartFormDataContent();
            await using var stream = file.OpenReadStream(MaxUploadBytes, ct);
            using var fileContent = new StreamContent(stream);
            fileContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
            content.Add(fileContent, "File", file.Name);

            using var resp = await http.PostAsync("/api/v1/documents", content, ct);
            if (resp.IsSuccessStatusCode)
            {
                var created = await resp.Content.ReadFromJsonAsync<CreateDocumentResponse>(s_json, ct);
                return new UploadOutcome(created, ProblemDetail: null, IsNetworkError: false);
            }

            var detail = await TryReadProblemDetailAsync(resp, ct) ?? "upload failed";
            return new UploadOutcome(Document: null, detail, IsNetworkError: false);
        }
        catch (HttpRequestException)
        {
            return new UploadOutcome(Document: null, ProblemDetail: null, IsNetworkError: true);
        }
        catch (TimeoutRejectedException)
        {
            return new UploadOutcome(Document: null, ProblemDetail: null, IsNetworkError: true);
        }
    }

    public async Task<DeleteOutcome> DeleteAsync(Guid id, CancellationToken ct = default)
    {
        try
        {
            using var resp = await http.DeleteAsync($"/api/v1/documents/{id}", ct);
            return new DeleteOutcome(resp.IsSuccessStatusCode, IsNetworkError: false);
        }
        catch (HttpRequestException)
        {
            return new DeleteOutcome(Succeeded: false, IsNetworkError: true);
        }
        catch (TimeoutRejectedException)
        {
            return new DeleteOutcome(Succeeded: false, IsNetworkError: true);
        }
    }

    private static async Task<string?> TryReadProblemDetailAsync(HttpResponseMessage resp, CancellationToken ct)
    {
        var body = await resp.Content.ReadAsStringAsync(ct);
        if (string.IsNullOrWhiteSpace(body)) return null;

        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.ValueKind == JsonValueKind.Object &&
                doc.RootElement.TryGetProperty("detail", out var detailProp) &&
                detailProp.ValueKind == JsonValueKind.String)
            {
                var detail = detailProp.GetString();
                return string.IsNullOrEmpty(detail) ? null : detail;
            }
        }
        catch (JsonException)
        {
            // Non-JSON error payload — fall back to generic message.
        }

        return null;
    }
}
