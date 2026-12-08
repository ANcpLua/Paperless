/**
 * Lightweight programmable PaperlessREST mock server for shared cross-frontend Playwright E2E
 * tests (Angular, React, Blazor). Exposes the real /api/v1/* HTTP + SSE contract alongside
 * /__control/* endpoints so tests drive deterministic scenarios identically across browser-fetch
 * SPAs (Angular/React) and server-side HttpClient circuits (Blazor Interactive Server).
 */

interface MockDoc {
  id: string;
  fileName: string;
  status: string;
  createdAt: string;
  processedAt: string | null;
  content: string | null;
  summary: string | null;
  summaryGeneratedAt: string | null;
}

interface FaultState {
  loadStatus: number | null;
  uploadStatus: number | null;
  uploadDetail: string | null;
  deleteStatus: number | null;
  searchStatus: number | null;
  ocrSseDown: boolean;
  genaiSseDown: boolean;
}

const PORT = Number(process.env.MOCK_API_PORT ?? 5057);
const encoder = new TextEncoder();

let documents: MockDoc[] = [];
let searchOverride: MockDoc[] | null = null;
let faults: FaultState = defaultFaults();

const ocrClients = new Set<ReadableStreamDefaultController<Uint8Array>>();
const genaiClients = new Set<ReadableStreamDefaultController<Uint8Array>>();

function defaultFaults(): FaultState {
  return {
    loadStatus: null,
    uploadStatus: null,
    uploadDetail: null,
    deleteStatus: null,
    searchStatus: null,
    ocrSseDown: false,
    genaiSseDown: false,
  };
}

function closeAll(clients: Set<ReadableStreamDefaultController<Uint8Array>>) {
  for (const ctrl of clients) {
    try {
      ctrl.close();
    } catch {
      // Already closed.
    }
  }
  clients.clear();
}

function broadcast(
  clients: Set<ReadableStreamDefaultController<Uint8Array>>,
  eventName: string,
  payload: unknown = {},
) {
  const chunk = encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  for (const ctrl of clients) {
    try {
      ctrl.enqueue(chunk);
    } catch {
      clients.delete(ctrl);
    }
  }
}

function sseResponse(
  clients: Set<ReadableStreamDefaultController<Uint8Array>>,
  signal: AbortSignal,
): Response {
  let controllerRef: ReadableStreamDefaultController<Uint8Array> | null = null;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controllerRef = controller;
      clients.add(controller);
      // Send an SSE comment immediately so headers flush right away (EventSource.onopen + SseParser).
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
      if (controllerRef) clients.delete(controllerRef);
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function extractUploadFileName(req: Request): Promise<string> {
  // .NET MultipartFormDataContent emits unquoted `name=File; filename=foo.pdf`, whereas browsers
  // emit quoted `name="File"; filename="foo.pdf"`. Read the Content-Disposition header directly
  // so both formats resolve identically under Bun.
  const raw = await req.text();
  const quoted = /filename="([^"]+)"/i.exec(raw);
  if (quoted?.[1]) return quoted[1];
  const unquoted = /filename=([^;\r\n]+)/i.exec(raw);
  if (unquoted?.[1]) return unquoted[1].trim();
  return 'uploaded.pdf';
}

const server = Bun.serve({
  hostname: '::',
  port: PORT,
  idleTimeout: 255,
  async fetch(req) {
    const url = new URL(req.url);
    const { pathname } = url;

    if (pathname === '/health') {
      return json({ status: 'ok' });
    }

    // ─── Test control endpoints ────────────────────────────────────────────
    if (pathname === '/__control/reset' && req.method === 'POST') {
      documents = [];
      searchOverride = null;
      faults = defaultFaults();
      return json({ ok: true });
    }

    if (pathname === '/__control/seed' && req.method === 'POST') {
      const body = (await req.json()) as {
        documents?: MockDoc[];
        searchResults?: MockDoc[] | null;
      };
      if (body.documents !== undefined) documents = body.documents;
      if (body.searchResults !== undefined) searchOverride = body.searchResults;
      return json({ ok: true, count: documents.length });
    }

    if (pathname === '/__control/faults' && req.method === 'POST') {
      const patch = (await req.json()) as Partial<FaultState>;
      faults = { ...faults, ...patch };
      if (patch.ocrSseDown) closeAll(ocrClients);
      if (patch.genaiSseDown) closeAll(genaiClients);
      return json({ ok: true, faults });
    }

    if (pathname === '/__control/sse' && req.method === 'POST') {
      const { stream, event, data } = (await req.json()) as {
        stream: 'ocr' | 'genai';
        event: string;
        data?: unknown;
      };
      broadcast(stream === 'ocr' ? ocrClients : genaiClients, event, data ?? {});
      return json({ ok: true });
    }

    // ─── PaperlessREST SSE endpoints ───────────────────────────────────────
    if (pathname === '/api/v1/ocr-results' && req.method === 'GET') {
      if (faults.ocrSseDown) return new Response('Service Unavailable', { status: 503 });
      return sseResponse(ocrClients, req.signal);
    }

    if (pathname === '/api/v1/events/genai' && req.method === 'GET') {
      if (faults.genaiSseDown) return new Response('Service Unavailable', { status: 503 });
      return sseResponse(genaiClients, req.signal);
    }

    // ─── PaperlessREST document endpoints ──────────────────────────────────
    if (pathname === '/api/v1/documents/search' && req.method === 'GET') {
      if (faults.searchStatus) {
        return json({ detail: 'search failed' }, faults.searchStatus);
      }
      if (searchOverride !== null) {
        return json(searchOverride);
      }
      const q = (url.searchParams.get('Query') ?? url.searchParams.get('query') ?? '').toLowerCase();
      const hits = documents.filter(
        (d) =>
          d.fileName.toLowerCase().includes(q) || (d.content?.toLowerCase().includes(q) ?? false),
      );
      return json(hits);
    }

    if (pathname === '/api/v1/documents' && req.method === 'GET') {
      if (faults.loadStatus) {
        return json({ detail: 'load failed' }, faults.loadStatus);
      }
      return json({
        items: documents,
        nextCursor: null,
        hasMore: false,
        count: documents.length,
      });
    }

    if (pathname === '/api/v1/documents' && req.method === 'POST') {
      if (faults.uploadStatus) {
        return json({ detail: faults.uploadDetail ?? 'upload rejected' }, faults.uploadStatus);
      }
      const fileName = await extractUploadFileName(req);
      const created: MockDoc = {
        id: crypto.randomUUID(),
        fileName,
        status: 'Pending',
        createdAt: new Date().toISOString(),
        processedAt: null,
        content: null,
        summary: null,
        summaryGeneratedAt: null,
      };
      documents.push(created);
      return json(
        {
          id: created.id,
          fileName: created.fileName,
          status: created.status,
          createdAt: created.createdAt,
        },
        202,
      );
    }

    const deleteMatch = /^\/api\/v1\/documents\/([^/]+)$/.exec(pathname);
    if (deleteMatch && req.method === 'DELETE') {
      if (faults.deleteStatus) {
        return json({ detail: 'delete failed' }, faults.deleteStatus);
      }
      const id = deleteMatch[1];
      documents = documents.filter((d) => d.id !== id);
      return new Response(null, { status: 204 });
    }

    return json({ detail: `Not found: ${req.method} ${pathname}` }, 404);
  },
});

console.log(`Mock PaperlessREST listening on http://127.0.0.1:${server.port}`);
