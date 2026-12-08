import { HttpError, NetworkError } from './http-error';

export type FetchFn = typeof fetch;

export interface ApiClient {
  readonly baseUrl: string;
  get<TResponse>(path: string): Promise<TResponse>;
  post<TRequest, TResponse>(path: string, body: TRequest): Promise<TResponse>;
  put<TRequest, TResponse>(path: string, body: TRequest): Promise<TResponse>;
  delete(path: string): Promise<void>;
}

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export function createApiClient(
  baseUrl: string = window.location.origin,
  fetchFn: FetchFn = (input, init) => globalThis.fetch(input, init),
): ApiClient {
  const buildUrl = (path: string): string => new URL(path, baseUrl).toString();

  async function request<TResponse>(path: string, init: RequestInit): Promise<TResponse> {
    let response: Response;
    try {
      response = await fetchFn(buildUrl(path), init);
    } catch (err) {
      throw new NetworkError(err instanceof Error ? err.message : 'Network error');
    }

    if (!response.ok) {
      const body = await parseBody(response);
      throw new HttpError(response.status, `HTTP ${response.status}`, body);
    }

    if (response.status === 204) {
      return undefined as TResponse;
    }

    const body = await parseBody(response);
    return body as TResponse;
  }

  function encodeBody(body: unknown): Pick<RequestInit, 'body' | 'headers'> {
    if (body instanceof FormData) {
      return { body };
    }
    return {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    };
  }

  return {
    baseUrl,
    get: <TResponse>(path: string) => request<TResponse>(path, { method: 'GET' }),
    post: <TRequest, TResponse>(path: string, body: TRequest) =>
      request<TResponse>(path, { method: 'POST', ...encodeBody(body) }),
    put: <TRequest, TResponse>(path: string, body: TRequest) =>
      request<TResponse>(path, { method: 'PUT', ...encodeBody(body) }),
    delete: (path: string) => request<void>(path, { method: 'DELETE' }),
  };
}
