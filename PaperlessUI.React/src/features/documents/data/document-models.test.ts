import { describe, expect, it } from 'vitest';
import { toSummary } from './document-models';

describe('toSummary', () => {
  it('normalizes full and sparse document records into DocumentSummary', () => {
    expect(
      toSummary({
        id: '1',
        fileName: 'invoice.pdf',
        status: 'Pending',
        createdAt: '2026-06-24T10:00:00Z',
        processedAt: '2026-06-24T10:01:00Z',
        content: 'hello',
        summary: 'short',
        summaryGeneratedAt: '2026-06-24T10:02:00Z',
      }),
    ).toEqual({
      id: '1',
      fileName: 'invoice.pdf',
      status: 'Pending',
      createdAt: '2026-06-24T10:00:00Z',
      processedAt: '2026-06-24T10:01:00Z',
      content: 'hello',
      summary: 'short',
      summaryGeneratedAt: '2026-06-24T10:02:00Z',
    });

    expect(toSummary({ id: '2', fileName: 'minimal.pdf' })).toEqual({
      id: '2',
      fileName: 'minimal.pdf',
      status: 'Completed',
      createdAt: '',
      processedAt: null,
      content: null,
      summary: null,
      summaryGeneratedAt: null,
    });

    expect(
      toSummary({
        id: '3',
        fileName: 'nulls.pdf',
        createdAt: '',
        processedAt: undefined,
        content: undefined,
        summary: undefined,
        summaryGeneratedAt: undefined,
      }),
    ).toEqual({
      id: '3',
      fileName: 'nulls.pdf',
      status: 'Completed',
      createdAt: '',
      processedAt: null,
      content: null,
      summary: null,
      summaryGeneratedAt: null,
    });
  });
});
