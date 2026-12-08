export class HttpError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, message: string, body: unknown = null) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.body = body;
  }
}

export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkError';
  }
}

/** True when an error is a transport/network failure rather than an HTTP error response. */
export function isNetworkError(err: unknown): boolean {
  return err instanceof NetworkError;
}

/** The RFC-9457 problem `detail` from an HTTP error, or `fallback` for network / non-HTTP errors. */
export function problemDetail(err: unknown, fallback: string): string {
  if (err instanceof HttpError && err.body && typeof err.body === 'object' && 'detail' in err.body) {
    const detail = (err.body as { detail?: unknown }).detail;
    if (typeof detail === 'string' && detail.length > 0) {
      return detail;
    }
  }
  return fallback;
}
