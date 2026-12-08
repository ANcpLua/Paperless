import { describe, expect, it } from 'vitest';
import { HttpError, isNetworkError, NetworkError, problemDetail } from './http-error';

describe('http-error', () => {
  it('identifies NetworkError only', () => {
    expect(isNetworkError(new NetworkError('offline'))).toBe(true);
    expect(isNetworkError(new HttpError(500, 'HTTP 500'))).toBe(false);
    expect(isNetworkError(new TypeError('bad'))).toBe(false);
  });

  it('extracts RFC-9457 detail from HttpError body and falls back otherwise', () => {
    expect(problemDetail(new HttpError(400, 'HTTP 400', { detail: 'Only PDF allowed' }), 'fb')).toBe(
      'Only PDF allowed',
    );
    expect(problemDetail(new HttpError(400, 'HTTP 400', { detail: '' }), 'fb')).toBe('fb');
    expect(problemDetail(new HttpError(400, 'HTTP 400', { title: 'Bad' }), 'fb')).toBe('fb');
    expect(problemDetail(new HttpError(500, 'HTTP 500', null), 'fb')).toBe('fb');
    expect(problemDetail(new NetworkError('down'), 'fb')).toBe('fb');
  });
});
