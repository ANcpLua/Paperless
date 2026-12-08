import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('redirects root to /documents and renders shell + notifications', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ items: [], nextCursor: null, hasMore: false, count: 0 }), {
        status: 200,
      }),
    );
    vi.stubGlobal(
      'EventSource',
      vi.fn(function (this: Record<string, unknown>) {
        this.onopen = null;
        this.onerror = null;
        this.addEventListener = vi.fn();
        this.close = vi.fn();
      }),
    );

    window.history.pushState({}, '', '/');
    render(<App />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /Paperless OCR System/ })).toBeInTheDocument(),
    );
    expect(screen.getByTestId('notifications')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/documents');
  });
});
