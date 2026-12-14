// Every call this page makes to PaperlessREST. Each function names the operation it calls in the
// API contract openapi/paperless.json; the paths are relative, so they go to this page's own
// origin, and the "ReverseProxy" section of appsettings.json forwards them to the backend.

const PAGE_SIZE = 50;

/** Raised for an HTTP error response; `detail` is the ProblemDetails detail when the body has one. */
export class ApiError extends Error {
  constructor(status, detail) {
    super(detail ?? `HTTP ${status}`);
    this.status = status;
    this.detail = detail;
  }
}

async function send(path, init) {
  const response = await fetch(path, init);
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new ApiError(response.status, problem?.detail ?? null);
  }
  return response.status === 204 ? null : response.json();
}

/** GetDocuments: GET /api/v1/documents, one page of documents. */
export function getDocuments() {
  return send(`/api/v1/documents?PageSize=${PAGE_SIZE}`);
}

/** SearchDocuments: GET /api/v1/documents/search, full-text search over the OCR text. */
export function searchDocuments(query) {
  return send(`/api/v1/documents/search?query=${encodeURIComponent(query)}&limit=${PAGE_SIZE}`);
}

/** UploadDocument: POST /api/v1/documents, a PDF as multipart/form-data; answers 202 Accepted. */
export function uploadDocument(file) {
  const form = new FormData();
  form.append('file', file);
  return send('/api/v1/documents', { method: 'POST', body: form });
}

/** DeleteDocument: DELETE /api/v1/documents/{id}. */
export function deleteDocument(id) {
  return send(`/api/v1/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** The OCR result stream (Server-Sent Events): ocr-completed and ocr-failed. */
export function openOcrEvents() {
  return new EventSource('/api/v1/ocr-results');
}

/** The summary stream (Server-Sent Events): genai-completed and genai-failed. */
export function openGenAiEvents() {
  return new EventSource('/api/v1/events/genai');
}
