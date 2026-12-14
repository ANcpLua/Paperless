/**
 * A fake PaperlessREST for the contract tests: a small working implementation of the API that
 * keeps its documents in memory. Every UI talks to it exactly as it talks to the real backend
 * (same paths, same JSON, same Server-Sent Events), and the tests drive it through the
 * /__control/* endpoints: reset, seed documents, switch on failures, send an event.
 *
 * Its responses are typed with the DTOs that `bun run generate:types` writes from the API contract
 * openapi/paperless.json, so a change to the contract that the fake no longer matches fails
 * `bun run typecheck` before any UI test runs.
 */

import type {
  CreateDocumentResponse,
  DocumentDto,
  DocumentSearchResultDto,
  GenAiEvent,
  OcrEvent,
  PaginatedDocumentsResponse,
  ProblemDetails,
} from './generated/api-types';

/** Failures a test can switch on: an HTTP status for an operation, or a stream that drops. */
export interface FaultState {
  loadStatus: number | null;
  uploadStatus: number | null;
  uploadDetail: string | null;
  deleteStatus: number | null;
  searchStatus: number | null;
  ocrEventsDown: boolean;
  genAiEventsDown: boolean;
}

type EventClients = Set<ReadableStreamDefaultController<Uint8Array>>;

const PORT = Number(process.env.FAKE_API_PORT ?? 5057);
const encoder = new TextEncoder();

let documents: DocumentDto[] = [];
let faults: FaultState = noFaults();

const ocrClients: EventClients = new Set();
const genAiClients: EventClients = new Set();

function noFaults(): FaultState {
  return {
    loadStatus: null,
    uploadStatus: null,
    uploadDetail: null,
    deleteStatus: null,
    searchStatus: null,
    ocrEventsDown: false,
    genAiEventsDown: false,
  };
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function problem(status: number, detail: string): Response {
  return json({ status, detail } satisfies ProblemDetails, status);
}

// ---- Server-Sent Events --------------------------------------------------------

function disconnectAll(clients: EventClients): void {
  for (const client of clients) {
    try {
      client.close();
    } catch {
      // Already closed.
    }
  }
  clients.clear();
}

function sendEvent(clients: EventClients, eventType: string, data: unknown): void {
  const chunk = encoder.encode(`event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`);
  for (const client of clients) {
    try {
      client.enqueue(chunk);
    } catch {
      clients.delete(client);
    }
  }
}

function eventStream(clients: EventClients, signal: AbortSignal): Response {
  let client: ReadableStreamDefaultController<Uint8Array> | null = null;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      client = controller;
      clients.add(controller);
      // A comment line right away flushes the headers, so EventSource.onopen fires at once.
      controller.enqueue(encoder.encode(': connected\n\n'));
      signal.addEventListener('abort', () => {
        clients.delete(controller);
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      });
    },
    cancel() {
      if (client) clients.delete(client);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}

// ---- Upload ----------------------------------------------------------------------

async function uploadedFileName(request: Request): Promise<string> {
  // Browsers quote the multipart header (filename="a.pdf"); .NET's MultipartFormDataContent does not
  // (filename=a.pdf). Reading the raw body handles both.
  const body = await request.text();
  const quoted = /filename="([^"]+)"/i.exec(body);
  if (quoted?.[1]) return quoted[1];
  const unquoted = /filename=([^;\r\n]+)/i.exec(body);
  return unquoted?.[1]?.trim() ?? 'uploaded.pdf';
}

// ---- Routes ----------------------------------------------------------------------

/** A query string value by name, ignoring case, as ASP.NET Core binds it (Query=, query=). */
function queryValue(url: URL, name: string): string | null {
  for (const [key, value] of url.searchParams) {
    if (key.toLowerCase() === name) return value;
  }
  return null;
}

async function handleControl(path: string, request: Request): Promise<Response> {
  switch (path) {
    case '/__control/reset':
      documents = [];
      faults = noFaults();
      return json({ ok: true });
    case '/__control/seed': {
      const body = (await request.json()) as { documents: DocumentDto[] };
      documents = body.documents;
      return json({ ok: true, count: documents.length });
    }
    case '/__control/faults': {
      const patch = (await request.json()) as Partial<FaultState>;
      faults = { ...faults, ...patch };
      if (patch.ocrEventsDown) disconnectAll(ocrClients);
      if (patch.genAiEventsDown) disconnectAll(genAiClients);
      return json({ ok: true, faults });
    }
    case '/__control/event': {
      const { stream, eventType, data } = (await request.json()) as {
        stream: 'ocr' | 'genai';
        eventType: string;
        data?: OcrEvent | GenAiEvent;
      };
      sendEvent(stream === 'ocr' ? ocrClients : genAiClients, eventType, data ?? {});
      return json({ ok: true });
    }
    default:
      return problem(404, `No control endpoint ${path}`);
  }
}

async function handleApi(url: URL, request: Request): Promise<Response> {
  const { pathname } = url;
  const method = request.method;

  // GetDocuments
  if (pathname === '/api/v1/documents' && method === 'GET') {
    if (faults.loadStatus) return problem(faults.loadStatus, 'load failed');
    return json({
      items: documents,
      nextCursor: null,
      hasMore: false,
      count: documents.length,
    } satisfies PaginatedDocumentsResponse);
  }

  // UploadDocument
  if (pathname === '/api/v1/documents' && method === 'POST') {
    if (faults.uploadStatus) return problem(faults.uploadStatus, faults.uploadDetail ?? 'upload rejected');
    const created: CreateDocumentResponse = {
      id: crypto.randomUUID(),
      fileName: await uploadedFileName(request),
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };
    documents.push(created);
    return json(created, 202);
  }

  // SearchDocuments
  if (pathname === '/api/v1/documents/search' && method === 'GET') {
    if (faults.searchStatus) return problem(faults.searchStatus, 'search failed');
    const query = (queryValue(url, 'query') ?? '').toLowerCase();
    const hits: DocumentSearchResultDto[] = documents
      .filter(
        (doc) =>
          doc.fileName.toLowerCase().includes(query) || (doc.content?.toLowerCase().includes(query) ?? false),
      )
      .map(({ id, fileName, content, summary, createdAt, status }) => ({
        id,
        fileName,
        content,
        summary,
        createdAt,
        status,
      }));
    return json(hits);
  }

  // DeleteDocument
  const deleteMatch = /^\/api\/v1\/documents\/([^/]+)$/.exec(pathname);
  if (deleteMatch && method === 'DELETE') {
    if (faults.deleteStatus) return problem(faults.deleteStatus, 'delete failed');
    documents = documents.filter((doc) => doc.id !== deleteMatch[1]);
    return new Response(null, { status: 204 });
  }

  // The two event streams
  if (pathname === '/api/v1/ocr-results' && method === 'GET') {
    if (faults.ocrEventsDown) return problem(503, 'OCR events unavailable');
    return eventStream(ocrClients, request.signal);
  }
  if (pathname === '/api/v1/events/genai' && method === 'GET') {
    if (faults.genAiEventsDown) return problem(503, 'summary events unavailable');
    return eventStream(genAiClients, request.signal);
  }

  return problem(404, `Not found: ${method} ${pathname}`);
}

const server = Bun.serve({
  hostname: '::',
  port: PORT,
  idleTimeout: 255,
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ status: 'ok' });
    if (url.pathname.startsWith('/__control/') && request.method === 'POST') {
      return handleControl(url.pathname, request);
    }
    return handleApi(url, request);
  },
});

console.log(`Fake PaperlessREST listening on http://127.0.0.1:${server.port}`);
