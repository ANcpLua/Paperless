import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { createApiClient, type ApiClient } from '@/core/api/api-client';
import { isNetworkError, problemDetail } from '@/core/api/http-error';
import { useNotifications } from '@/core/notifications/notification-context';
import { defaultEventSourceFactory, type EventSourceFactory } from '@/core/sse/event-source';
import {
  toSummary,
  type DocumentSearchResult,
  type DocumentSummary,
  type PaginatedDocumentsResponse,
  type UploadedDocument,
} from './document-models';
import {
  DocumentsContext,
  OCR_RECONNECT_MS,
  PAGE_SIZE,
  SUMMARY_RECONNECT_MS,
} from './documents-context';

export interface DocumentsProviderProps {
  children: ReactNode;
  apiClient?: ApiClient;
  openEventSource?: EventSourceFactory;
}

export function DocumentsProvider({
  children,
  apiClient,
  openEventSource = defaultEventSourceFactory,
}: DocumentsProviderProps) {
  const { show: notifyShow } = useNotifications();
  const api = useMemo(() => apiClient ?? createApiClient(), [apiClient]);

  const [documents, setDocuments] = useState<readonly DocumentSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [currentSearch, setCurrentSearch] = useState('');
  const [liveDisconnected, setLiveDisconnected] = useState(false);

  const ocrStreamRef = useRef<EventSource | null>(null);
  const summaryStreamRef = useRef<EventSource | null>(null);
  const ocrTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const summaryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const visible = useMemo(() => {
    const query = currentSearch.toLowerCase();
    if (!query) return documents;
    return documents.filter(
      (d) =>
        d.fileName.toLowerCase().includes(query) ||
        (d.content?.toLowerCase().includes(query) ?? false),
    );
  }, [currentSearch, documents]);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await api.get<PaginatedDocumentsResponse>(
        `api/v1/documents?PageSize=${PAGE_SIZE}`,
      );
      setDocuments(res.items);
      setLoading(false);
    } catch {
      setFailed(true);
      setLoading(false);
      notifyShow('Failed to load documents', 'danger');
    }
  }, [api, notifyShow]);

  const upload = useCallback(
    async (file: File) => {
      if (file.type !== 'application/pdf') {
        notifyShow(`${file.name} is not a PDF`, 'warning');
        return;
      }
      const form = new FormData();
      form.append('File', file);
      try {
        const doc = await api.post<FormData, UploadedDocument>('api/v1/documents', form);
        setDocuments((list) => [...list.filter((d) => d.id !== doc.id), toSummary(doc)]);
        notifyShow(`Uploaded ${file.name}`, 'success');
      } catch (err) {
        notifyShow(
          isNetworkError(err)
            ? `Error uploading ${file.name}`
            : `Failed: ${problemDetail(err, 'upload failed')}`,
          'danger',
        );
      }
    },
    [api, notifyShow],
  );

  const remove = useCallback(
    async (id: string) => {
      if (!confirm('Delete this document?')) return;
      try {
        await api.delete(`api/v1/documents/${id}`);
        setDocuments((list) => list.filter((d) => d.id !== id));
        notifyShow('Document deleted', 'success');
      } catch (err) {
        notifyShow(isNetworkError(err) ? 'Error deleting document' : 'Delete failed', 'danger');
      }
    },
    [api, notifyShow],
  );

  const clearSearch = useCallback(async () => {
    setCurrentSearch('');
    await load();
  }, [load]);

  const search = useCallback(
    async (rawQuery: string) => {
      const query = rawQuery.trim();
      if (!query) {
        await clearSearch();
        return;
      }
      try {
        const results = await api.get<DocumentSearchResult[]>(
          `api/v1/documents/search?Query=${encodeURIComponent(query)}&Limit=${PAGE_SIZE}`,
        );
        setDocuments(results.map(toSummary));
        setCurrentSearch(query);
        notifyShow(`Found ${results.length} result(s)`, 'info');
      } catch {
        notifyShow('Search failed', 'danger');
      }
    },
    [api, clearSearch, notifyShow],
  );

  const connectStreams = useCallback(() => {
    const streamUrl = (path: string) => new URL(path, api.baseUrl).toString();

    const connectOcr = () => {
      ocrStreamRef.current?.close();
      const es = openEventSource(streamUrl('api/v1/ocr-results'));
      ocrStreamRef.current = es;
      es.onopen = () => setLiveDisconnected(false);
      es.onerror = () => {
        setLiveDisconnected(true);
        es.close();
        ocrTimerRef.current = setTimeout(connectOcr, OCR_RECONNECT_MS);
      };
      es.addEventListener('ocr-completed', () => {
        void load();
        notifyShow('OCR completed', 'success');
      });
      es.addEventListener('ocr-failed', () => {
        void load();
        notifyShow('OCR failed', 'danger');
      });
    };

    const connectSummary = () => {
      summaryStreamRef.current?.close();
      const es = openEventSource(streamUrl('api/v1/events/genai'));
      summaryStreamRef.current = es;
      es.onopen = () => setLiveDisconnected(false);
      es.onerror = () => {
        setLiveDisconnected(true);
        es.close();
        summaryTimerRef.current = setTimeout(connectSummary, SUMMARY_RECONNECT_MS);
      };
      es.addEventListener('genai-completed', () => {
        void load();
        notifyShow('Summary generated', 'success');
      });
      es.addEventListener('genai-failed', () => {
        void load();
        notifyShow('Summary generation failed', 'danger');
      });
    };

    connectOcr();
    connectSummary();
  }, [api.baseUrl, load, notifyShow, openEventSource]);

  const disconnectStreams = useCallback(() => {
    ocrStreamRef.current?.close();
    summaryStreamRef.current?.close();
    if (ocrTimerRef.current) clearTimeout(ocrTimerRef.current);
    if (summaryTimerRef.current) clearTimeout(summaryTimerRef.current);
  }, []);

  const value = useMemo(
    () => ({
      documents,
      visible,
      loading,
      failed,
      currentSearch,
      liveDisconnected,
      load,
      upload,
      remove,
      search,
      clearSearch,
      connectStreams,
      disconnectStreams,
    }),
    [
      documents,
      visible,
      loading,
      failed,
      currentSearch,
      liveDisconnected,
      load,
      upload,
      remove,
      search,
      clearSearch,
      connectStreams,
      disconnectStreams,
    ],
  );

  return <DocumentsContext.Provider value={value}>{children}</DocumentsContext.Provider>;
}
