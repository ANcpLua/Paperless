// Test-side controls for the fake API (fake-api.ts): reset it, seed documents, switch on failures
// and send Server-Sent Events. Documents are the contract's DocumentDto, so a seed that no longer
// matches openapi/paperless.json fails the type check.

import type { DocumentDto, GenAiEvent, OcrEvent } from '../generated/api-types';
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

/** An OCR result as the stream /api/v1/ocr-results sends it (StreamOcrEvents). */
export function anOcrEvent(overrides: Partial<OcrEvent> = {}): OcrEvent {
  return {
    jobId: crypto.randomUUID(),
    status: 'Completed',
    text: null,
    processedAt: '2026-06-24T10:01:00Z',
    ...overrides,
  };
}

/** A summary result as the stream /api/v1/events/genai sends it (StreamGenAIEvents). */
export function aGenAiEvent(overrides: Partial<GenAiEvent> = {}): GenAiEvent {
  return {
    documentId: crypto.randomUUID(),
    summary: null,
    generatedAt: '2026-06-24T10:02:00Z',
    ...overrides,
  };
}

export const fakeApi = {
  reset: () => control('reset'),
  seed: (...documents: DocumentDto[]) => control('seed', { documents }),
  fail: (faults: Partial<FaultState>) => control('faults', faults),
  sendOcrEvent: (eventType: 'ocr-completed' | 'ocr-failed', data: OcrEvent = anOcrEvent()) =>
    control('event', { stream: 'ocr', eventType, data }),
  sendGenAiEvent: (eventType: 'genai-completed' | 'genai-failed', data: GenAiEvent = aGenAiEvent()) =>
    control('event', { stream: 'genai', eventType, data }),
};
