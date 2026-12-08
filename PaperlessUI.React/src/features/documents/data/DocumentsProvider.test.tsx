import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '@/core/api/api-client';
import { HttpError, NetworkError } from '@/core/api/http-error';
import { useNotifications } from '@/core/notifications/notification-context';
import { NotificationProvider } from '@/core/notifications/NotificationProvider';
import type { DocumentSummary } from './document-models';
import { OCR_RECONNECT_MS, SUMMARY_RECONNECT_MS, useDocuments } from './documents-context';
import { DocumentsProvider } from './DocumentsProvider';

class FakeEventSource {
  readonly url: string;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  private listeners = new Map<string, Array<() => void>>();

  constructor(url: string) {
    this.url = url;
  }

  addEventListener(type: string, cb: () => void) {
    const arr = this.listeners.get(type) ?? [];
    arr.push(cb);
    this.listeners.set(type, arr);
  }

  emit(type: string) {
    for (const cb of this.listeners.get(type) ?? []) cb();
  }

  close() {
    this.closed = true;
  }
}

function makeDoc(id: string, fileName: string, content: string | null = null): DocumentSummary {
  return {
    id,
    fileName,
    status: 'Completed',
    createdAt: '2026-06-24T10:00:00Z',
    processedAt: null,
    content,
    summary: null,
    summaryGeneratedAt: null,
  };
}

function setup(overrides: Partial<ApiClient> = {}) {
  const streams: FakeEventSource[] = [];
  const apiClient: ApiClient = {
    baseUrl: 'https://paperless.test/',
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    ...overrides,
  };
  const openEventSource = (url: string) => {
    const es = new FakeEventSource(url);
    streams.push(es);
    return es as unknown as EventSource;
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NotificationProvider>
      <DocumentsProvider apiClient={apiClient} openEventSource={openEventSource}>
        {children}
      </DocumentsProvider>
    </NotificationProvider>
  );
  const hook = renderHook(() => ({ docs: useDocuments(), notify: useNotifications() }), { wrapper });
  return { ...hook, apiClient, streams };
}

describe('DocumentsProvider', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('loads documents and handles load failure', async () => {
    const { result, apiClient } = setup();
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      items: [makeDoc('1', 'a.pdf')],
      nextCursor: null,
      hasMore: false,
      count: 1,
    });

    await act(async () => {
      await result.current.docs.load();
    });
    expect(result.current.docs.documents).toHaveLength(1);
    expect(result.current.docs.failed).toBe(false);

    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error('boom'));
    await act(async () => {
      await result.current.docs.load();
    });
    expect(result.current.docs.failed).toBe(true);
    expect(result.current.notify.notifications.at(-1)).toMatchObject({
      message: 'Failed to load documents',
      type: 'danger',
    });
  });

  it('uploads PDFs, deduplicates by id, rejects non-PDFs, and reports HTTP vs network errors', async () => {
    const { result, apiClient } = setup();
    const txt = new File(['hi'], 'note.txt', { type: 'text/plain' });

    await act(async () => {
      await result.current.docs.upload(txt);
    });
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(result.current.notify.notifications.at(-1)).toMatchObject({
      message: 'note.txt is not a PDF',
      type: 'warning',
    });

    const pdf = new File(['%PDF'], 'a.pdf', { type: 'application/pdf' });
    vi.mocked(apiClient.post).mockResolvedValue({
      id: 'd1',
      fileName: 'a.pdf',
      status: 'Pending',
      createdAt: '2026-06-24T10:00:00Z',
    });

    await act(async () => {
      await result.current.docs.upload(pdf);
      await result.current.docs.upload(pdf);
    });
    expect(result.current.docs.documents).toHaveLength(1);
    expect(result.current.notify.notifications.at(-1)).toMatchObject({
      message: 'Uploaded a.pdf',
      type: 'success',
    });

    vi.mocked(apiClient.post).mockRejectedValueOnce(new NetworkError('offline'));
    await act(async () => {
      await result.current.docs.upload(pdf);
    });
    expect(result.current.notify.notifications.at(-1)).toMatchObject({
      message: 'Error uploading a.pdf',
      type: 'danger',
    });

    vi.mocked(apiClient.post).mockRejectedValueOnce(
      new HttpError(400, 'HTTP 400', { detail: 'File too large' }),
    );
    await act(async () => {
      await result.current.docs.upload(pdf);
    });
    expect(result.current.notify.notifications.at(-1)).toMatchObject({
      message: 'Failed: File too large',
      type: 'danger',
    });
  });

  it('deletes only after confirm and reports HTTP vs network errors', async () => {
    const { result, apiClient } = setup();
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      items: [makeDoc('1', 'a.pdf'), makeDoc('2', 'b.pdf')],
      nextCursor: null,
      hasMore: false,
      count: 2,
    });
    await act(async () => {
      await result.current.docs.load();
    });

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    await act(async () => {
      await result.current.docs.remove('1');
    });
    expect(apiClient.delete).not.toHaveBeenCalled();

    confirmSpy.mockReturnValue(true);
    vi.mocked(apiClient.delete).mockResolvedValueOnce(undefined);
    await act(async () => {
      await result.current.docs.remove('1');
    });
    expect(result.current.docs.documents.map((d) => d.id)).toEqual(['2']);
    expect(result.current.notify.notifications.at(-1)).toMatchObject({
      message: 'Document deleted',
      type: 'success',
    });

    vi.mocked(apiClient.delete).mockRejectedValueOnce(new NetworkError('down'));
    await act(async () => {
      await result.current.docs.remove('2');
    });
    expect(result.current.notify.notifications.at(-1)).toMatchObject({
      message: 'Error deleting document',
      type: 'danger',
    });

    vi.mocked(apiClient.delete).mockRejectedValueOnce(new HttpError(500, 'HTTP 500'));
    await act(async () => {
      await result.current.docs.remove('2');
    });
    expect(result.current.notify.notifications.at(-1)).toMatchObject({
      message: 'Delete failed',
      type: 'danger',
    });
  });

  it('searches, filters visible list by fileName and content, handles whitespace/clear and failure', async () => {
    const { result, apiClient } = setup();
    vi.mocked(apiClient.get)
      .mockResolvedValueOnce({ items: [], nextCursor: null, hasMore: false, count: 0 })
      .mockResolvedValueOnce([
        makeDoc('1', 'invoice.pdf', null),
        makeDoc('2', 'other.pdf', 'contains INVOICE keyword'),
        makeDoc('3', 'unrelated.pdf', 'nothing'),
        makeDoc('4', 'no-content.pdf', null),
      ])
      .mockRejectedValueOnce(new Error('search failed'));

    await act(async () => {
      await result.current.docs.search('   ');
    });
    expect(apiClient.get).toHaveBeenCalledWith('api/v1/documents?PageSize=50');

    await act(async () => {
      await result.current.docs.search('invoice');
    });
    expect(result.current.docs.visible.map((d) => d.id)).toEqual(['1', '2']);
    expect(result.current.notify.notifications.at(-1)).toMatchObject({
      message: 'Found 4 result(s)',
      type: 'info',
    });

    await act(async () => {
      await result.current.docs.search('boom');
    });
    expect(result.current.notify.notifications.at(-1)).toMatchObject({
      message: 'Search failed',
      type: 'danger',
    });
  });

  it('manages OCR and GenAI SSE streams, events, reconnect backoff, and disconnect cleanup', async () => {
    vi.useFakeTimers();
    const { result, apiClient, streams } = setup();
    vi.mocked(apiClient.get).mockResolvedValue({
      items: [],
      nextCursor: null,
      hasMore: false,
      count: 0,
    });

    act(() => {
      result.current.docs.connectStreams();
    });
    expect(streams.map((s) => s.url)).toEqual([
      'https://paperless.test/api/v1/ocr-results',
      'https://paperless.test/api/v1/events/genai',
    ]);

    const [ocr, summary] = streams;
    act(() => {
      ocr.onerror?.();
    });
    expect(result.current.docs.liveDisconnected).toBe(true);
    expect(ocr.closed).toBe(true);

    act(() => {
      vi.advanceTimersByTime(OCR_RECONNECT_MS);
    });
    expect(streams).toHaveLength(3);
    act(() => {
      streams[2].onopen?.();
    });
    expect(result.current.docs.liveDisconnected).toBe(false);

    act(() => {
      summary.onerror?.();
    });
    expect(result.current.docs.liveDisconnected).toBe(true);
    act(() => {
      vi.advanceTimersByTime(SUMMARY_RECONNECT_MS);
    });
    expect(streams).toHaveLength(4);
    act(() => {
      streams[3].onopen?.();
    });
    expect(result.current.docs.liveDisconnected).toBe(false);

    await act(async () => {
      streams[2].emit('ocr-completed');
      streams[2].emit('ocr-failed');
      streams[3].emit('genai-completed');
      streams[3].emit('genai-failed');
    });
    expect(result.current.notify.notifications.map((n) => n.message)).toEqual([
      'OCR completed',
      'OCR failed',
      'Summary generated',
      'Summary generation failed',
    ]);

    // Queue pending reconnect timers then disconnectStreams to verify both timers & streams clear.
    act(() => {
      streams[2].onerror?.();
      streams[3].onerror?.();
      result.current.docs.disconnectStreams();
    });
    const countAfterDisconnect = streams.length;
    act(() => {
      vi.advanceTimersByTime(SUMMARY_RECONNECT_MS * 2);
    });
    expect(streams).toHaveLength(countAfterDisconnect);
  });

  it('throws when useDocuments is called outside DocumentsProvider', () => {
    expect(() => renderHook(() => useDocuments())).toThrow(
      'useDocuments must be used within DocumentsProvider',
    );
  });
});
