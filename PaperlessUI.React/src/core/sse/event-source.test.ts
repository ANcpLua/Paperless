import { describe, expect, it, vi } from 'vitest';
import { defaultEventSourceFactory } from './event-source';

describe('defaultEventSourceFactory', () => {
  it('constructs a native EventSource for the given URL', () => {
    const ctor = vi.fn(function (this: { url: string }, url: string) {
      this.url = url;
    });
    vi.stubGlobal('EventSource', ctor);
    try {
      const es = defaultEventSourceFactory('https://example.test/api/v1/ocr-results');
      expect(ctor).toHaveBeenCalledWith('https://example.test/api/v1/ocr-results');
      expect(es.url).toBe('https://example.test/api/v1/ocr-results');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
