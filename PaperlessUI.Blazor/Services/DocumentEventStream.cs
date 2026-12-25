using System.Net.ServerSentEvents;

namespace PaperlessUI.Blazor.Services;

/// <summary>Event payload raised when an SSE message arrives or connection state changes.</summary>
public sealed class DocumentStreamEventArgs(string? eventType, bool isConnectionChange) : EventArgs
{
    public string? EventType { get; } = eventType;
    public bool IsConnectionChange { get; } = isConnectionChange;
}

/// <summary>
///     Consumes PaperlessREST's two SSE streams server-side with the .NET BCL <see cref="SseParser"/> —
///     mirroring PaperlessUI.Angular's OCR (5s reconnect) and GenAI (10s reconnect) live streams.
///     Scoped per Interactive Server circuit; raises <see cref="OnEvent"/> on every stream event or
///     connection transition.
/// </summary>
public sealed class DocumentEventStream(IHttpClientFactory factory, ILogger<DocumentEventStream> logger)
    : IAsyncDisposable
{
    public event EventHandler<DocumentStreamEventArgs>? OnEvent;

    /// <summary>True when neither stream is in a disconnected retry backoff state.</summary>
    public bool Connected
    {
        get
        {
            lock (_stateLock) return _ocrConnected && _genAiConnected;
        }
    }

    private readonly Lock _stateLock = new();
    private bool _ocrConnected = true;
    private bool _genAiConnected = true;
    private CancellationTokenSource? _cts;
    private Task _ocrTask = Task.CompletedTask;
    private Task _genAiTask = Task.CompletedTask;

    public void Start()
    {
        if (_cts is not null) return;
        _cts = new CancellationTokenSource();
        _ocrTask   = ConsumeAsync("/api/v1/ocr-results",  TimeSpan.FromSeconds(5),  isOcr: true,  _cts.Token);
        _genAiTask = ConsumeAsync("/api/v1/events/genai", TimeSpan.FromSeconds(10), isOcr: false, _cts.Token);
    }

    private async Task ConsumeAsync(string path, TimeSpan retry, bool isOcr, CancellationToken ct)
    {
        var client = factory.CreateClient("paperless");
        while (!ct.IsCancellationRequested)
        {
            try
            {
                // Mark connected at the start of the attempt: these SSE endpoints withhold response
                // headers until the first event is published, so gating "connected" on GetAsync
                // returning would falsely show the disconnect banner while idle. A real transport
                // failure flips it back to false in the catch handlers below.
                SetStreamConnected(isOcr, true);

                using var resp = await client.GetAsync(path, HttpCompletionOption.ResponseHeadersRead, ct);
                resp.EnsureSuccessStatusCode();

                await using var stream = await resp.Content.ReadAsStreamAsync(ct);
                var parser = SseParser.Create(stream);
                await foreach (SseItem<string> item in parser.EnumerateAsync(ct))
                {
                    logger.LogInformation("SSE {Event} on {Path}", item.EventType, path);
                    OnEvent?.Invoke(this, new DocumentStreamEventArgs(item.EventType, isConnectionChange: false));
                }

                // Server closed the SSE response cleanly (EOF); back off before reconnecting to avoid a busy loop.
                if (await ReconnectAfterAsync(ex: null)) break;
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                break;
            }
            catch (HttpRequestException ex) { if (await ReconnectAfterAsync(ex)) break; }
            catch (IOException ex) { if (await ReconnectAfterAsync(ex)) break; }
        }

        return;

        async Task<bool> ReconnectAfterAsync(Exception? ex)
        {
            SetStreamConnected(isOcr, false);
            if (ex is null)
                logger.LogWarning("SSE {Path} closed cleanly; reconnecting in {Seconds}s", path, retry.TotalSeconds);
            else
                logger.LogWarning(ex, "SSE {Path} dropped; reconnecting in {Seconds}s", path, retry.TotalSeconds);
            try { await Task.Delay(retry, ct); return false; }
            catch (OperationCanceledException) { return true; }
        }
    }

    private void SetStreamConnected(bool isOcr, bool value)
    {
        bool changed;
        lock (_stateLock)
        {
            var previous = _ocrConnected && _genAiConnected;
            if (isOcr)
                _ocrConnected = value;
            else
                _genAiConnected = value;
            changed = (_ocrConnected && _genAiConnected) != previous;
        }

        if (!changed) return;
        OnEvent?.Invoke(this, new DocumentStreamEventArgs(eventType: null, isConnectionChange: true));
    }

    public async ValueTask DisposeAsync()
    {
        if (_cts is null) return;
        await _cts.CancelAsync();
        await Task.WhenAll(_ocrTask, _genAiTask);
        _cts.Dispose();
        _cts = null;
    }
}
