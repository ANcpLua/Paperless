// Test-side controls for the fake API (fake-api.ts): reset it, seed documents, switch on failures
// and send Server-Sent Events. Documents are the contract's DocumentDto, so a seed that no longer
// matches openapi/paperless.json fails the type check.

import type { DocumentDto } from '../generated/api-types';
import type { FaultState } from '../fake-api';

const FAKE_API_URL = `http://127.0.0.1:${process.env.FAKE_API_PORT ?? '5057'}`;

async function control(path: string, body: unknown = {}): Promise<void> {
  const response = await fetch(`${FAKE_API_URL}/__control/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`fake API control ${path} answered ${response.status}`);
}

/** A document as GetDocuments returns it; every field can be overridden. */
export function aDocument(overrides: Partial<DocumentDto> = {}): DocumentDto {
  return {
    id: crypto.randomUUID(),
    fileName: 'document.pdf',
    status: 'Completed',
    createdAt: '2026-06-24T10:00:00Z',
    processedAt: null,
    content: null,
    summary: null,
    summaryGeneratedAt: null,
    ...overrides,
  };
}

export const fakeApi = {
  reset: () => control('reset'),
  seed: (...documents: DocumentDto[]) => control('seed', { documents }),
  fail: (faults: Partial<FaultState>) => control('faults', faults),
  sendOcrEvent: (eventType: 'ocr-completed' | 'ocr-failed') => control('event', { stream: 'ocr', eventType }),
  sendGenAiEvent: (eventType: 'genai-completed' | 'genai-failed') =>
    control('event', { stream: 'genai', eventType }),
};
