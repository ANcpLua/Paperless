namespace PaperlessUI.Blazor.Models;

/// <summary>
///     The document as the page shows it. <see cref="Services.PaperlessApiClient" /> fills it from the DTOs that
///     Kiota generates from openapi/paperless.json (<c>Api/Models</c>), as Angular's DocumentSummary does.
/// </summary>
public sealed record DocumentSummary
{
    public required Guid Id { get; init; }
    public required string FileName { get; init; }
    public required string Status { get; init; }
    public DateTimeOffset? CreatedAt { get; init; }
    public DateTimeOffset? ProcessedAt { get; init; }
    public string? Content { get; init; }
    public string? Summary { get; init; }
    public DateTimeOffset? SummaryGeneratedAt { get; init; }
}
