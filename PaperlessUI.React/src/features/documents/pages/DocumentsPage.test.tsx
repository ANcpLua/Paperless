import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '@/core/api/api-client';
import { NotificationProvider } from '@/core/notifications/NotificationProvider';
import { Notifications } from '@/core/notifications/Notifications';
import type { DocumentSummary } from '../data/document-models';
import { DocumentsProvider } from '../data/DocumentsProvider';
import { DocumentsPage } from './DocumentsPage';

function makeDoc(over: Partial<DocumentSummary> = {}): DocumentSummary {
  return {
    id: '1',
    fileName: 'invoice.pdf',
    status: 'Completed',
    createdAt: '2026-06-24T10:00:00Z',
    processedAt: null,
    content: 'invoice content',
    summary: null,
    summaryGeneratedAt: null,
    ...over,
  };
}

function renderPage(apiClient: ApiClient) {
  const openEventSource = () =>
    ({
      onopen: null,
      onerror: null,
      addEventListener: vi.fn(),
      close: vi.fn(),
    }) as unknown as EventSource;

  return render(
    <NotificationProvider>
      <DocumentsProvider apiClient={apiClient} openEventSource={openEventSource}>
        <DocumentsPage />
        <Notifications />
      </DocumentsProvider>
    </NotificationProvider>,
  );
}

describe('DocumentsPage', () => {
  it('renders loading spinner then empty state, uploads multiple files, searches, clears, refreshes, and deletes', async () => {
    let resolveInitial!: (v: unknown) => void;
    const apiClient: ApiClient = {
      baseUrl: 'https://paperless.test/',
      get: vi.fn().mockImplementationOnce(() => new Promise((r) => (resolveInitial = r))),
      post: vi.fn().mockResolvedValue({
        id: 'u1',
        fileName: 'uploaded.pdf',
        status: 'Pending',
        createdAt: '2026-06-24T10:00:00Z',
      }),
      put: vi.fn(),
      delete: vi.fn().mockResolvedValue(undefined),
    };

    const { unmount } = renderPage(apiClient);
    expect(screen.getByRole('status')).toBeInTheDocument();

    resolveInitial({ items: [], nextCursor: null, hasMore: false, count: 0 });
    await waitFor(() =>
      expect(screen.getByTestId('empty-state')).toHaveTextContent('No documents uploaded yet'),
    );

    // Upload files
    const pdf = new File(['%PDF'], 'uploaded.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByTestId('file-input'), { target: { files: [pdf] } });
    await waitFor(() =>
      expect(screen.getByTestId('doc-filename')).toHaveTextContent('uploaded.pdf'),
    );

    // Delete document
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true);
    fireEvent.click(screen.getByTestId('doc-delete'));
    await waitFor(() => expect(screen.queryByTestId('document-card')).not.toBeInTheDocument());

    // Search via Enter with empty results -> search empty state
    vi.mocked(apiClient.get).mockResolvedValueOnce([]);
    const searchInput = screen.getByTestId('search-input');
    fireEvent.change(searchInput, { target: { value: 'missing' } });
    fireEvent.keyUp(searchInput, { key: 'a' });
    fireEvent.keyUp(searchInput, { key: 'Enter' });
    await waitFor(() =>
      expect(screen.getByTestId('empty-state')).toHaveTextContent(
        'No documents match your search',
      ),
    );

    // Clear search
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      items: [makeDoc()],
      nextCursor: null,
      hasMore: false,
      count: 1,
    });
    fireEvent.click(screen.getByTestId('clear-btn'));
    await waitFor(() =>
      expect(screen.getByTestId('doc-filename')).toHaveTextContent('invoice.pdf'),
    );

    // Refresh
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      items: [makeDoc()],
      nextCursor: null,
      hasMore: false,
      count: 1,
    });
    fireEvent.click(screen.getByTestId('refresh-btn'));
    await waitFor(() => expect(apiClient.get).toHaveBeenCalledTimes(4));

    unmount();
  });
});
