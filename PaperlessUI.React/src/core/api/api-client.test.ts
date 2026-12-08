import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from './api-client';
import { HttpError, NetworkError } from './http-error';

describe('createApiClient', () => {
  it('issues GET, POST (JSON + FormData), PUT, and DELETE against baseUrl', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = createApiClient('https://paperless.test/', fetchMock);

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    await expect(client.get<{ ok: boolean }>('api/v1/documents')).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenLastCalledWith('https://paperless.test/api/v1/documents', {
      method: 'GET',
    });

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: '1' }), { status: 201 }));
    await expect(client.post('api/v1/items', { a: 1 })).resolves.toEqual({ id: '1' });
    expect(fetchMock).toHaveBeenLastCalledWith('https://paperless.test/api/v1/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ a: 1 }),
    });

    const form = new FormData();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: '2' }), { status: 202 }));
    await expect(client.post('api/v1/documents', form)).resolves.toEqual({ id: '2' });
    expect(fetchMock).toHaveBeenLastCalledWith('https://paperless.test/api/v1/documents', {
      method: 'POST',
      body: form,
    });

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ updated: true }), { status: 200 }));
    await expect(client.put('api/v1/items/1', { a: 2 })).resolves.toEqual({ updated: true });

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(client.delete('api/v1/documents/1')).resolves.toBeUndefined();
  });

  it('defaults to window.location.origin and globalThis.fetch', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('', { status: 200 }));
    const client = createApiClient();
    await expect(client.get('api/v1/ping')).resolves.toBeNull();
    expect(fetchSpy).toHaveBeenCalledWith(new URL('api/v1/ping', window.location.origin).toString(), {
      method: 'GET',
    });
    fetchSpy.mockRestore();
  });

  it('throws HttpError with parsed JSON or plain text body on non-OK response', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = createApiClient('https://paperless.test/', fetchMock);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Invalid file' }), { status: 400 }),
    );
    await expect(client.get('api/v1/fail')).rejects.toMatchObject({
      name: 'HttpError',
      status: 400,
      body: { detail: 'Invalid file' },
    });

    fetchMock.mockResolvedValueOnce(new Response('plain failure', { status: 502 }));
    try {
      await client.get('api/v1/text-fail');
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError);
      expect((err as HttpError).body).toBe('plain failure');
    }
  });

  it('wraps fetch rejections in NetworkError', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = createApiClient('https://paperless.test/', fetchMock);

    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(client.get('api/v1/down')).rejects.toThrow(NetworkError);

    fetchMock.mockRejectedValueOnce('raw failure');
    await expect(client.get('api/v1/down2')).rejects.toThrow('Network error');
  });
});
