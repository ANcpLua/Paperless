// App-facing document contract, layered over the DTOs that `bun run generate:types` writes to
// ../../../core/api/generated/api-types.ts from the API contract openapi/paperless.json (written by the backend build).
// Mirrors PaperlessUI.Angular's document.models.ts 1:1 with compile-time conformance guards.

import type {
  CreateDocumentResponse,
  DocumentDto,
  DocumentSearchResultDto,
  PaginatedDocumentsResponse as ApiPaginatedDocumentsResponse,
  SummaryDto,
} from '../../../core/api/generated/api-types';

export type DocumentStatus = 'Pending' | 'Completed' | 'Failed' | (string & {});

/** POST /api/v1/documents — 202 Accepted body (CreateDocumentResponse, status narrowed). */
export type UploadedDocument = Omit<CreateDocumentResponse, 'status'> & { status: DocumentStatus };

/** GET /api/v1/documents/search — bare array of DocumentSearchResultDto (status narrowed). */
export type DocumentSearchResult = Omit<DocumentSearchResultDto, 'status'> & {
  status: DocumentStatus;
};

/** GET /api/v1/documents/{id}/summary — SummaryDto. */
export type DocumentSummaryResponse = SummaryDto;

/**
 * Normalized view model the UI binds to: every key is present (nullable values coalesced
 * to null by {@link toSummary} / list load). Mirrors the generated {@link DocumentDto},
 * with `status` narrowed to {@link DocumentStatus}.
 */
export interface DocumentSummary {
  id: string;
  fileName: string;
  status: DocumentStatus;
  createdAt: string;
  processedAt: string | null;
  content: string | null;
  summary: string | null;
  summaryGeneratedAt: string | null;
}

/** GET /api/v1/documents — cursor-paginated envelope (items as the view model). */
export interface PaginatedDocumentsResponse {
  items: DocumentSummary[];
  nextCursor: string | null;
  hasMore: boolean;
  count: number;
}

type Assert<T extends true> = T;
type _SummaryMatchesDto = Assert<DocumentSummary extends DocumentDto ? true : false>;
type _PaginatedMatchesEnvelope = Assert<
  PaginatedDocumentsResponse extends Omit<ApiPaginatedDocumentsResponse, 'items'> & {
    items: DocumentSummary[];
  }
    ? true
    : false
>;
export type { _SummaryMatchesDto, _PaginatedMatchesEnvelope };

type NormalizableDocument = Pick<DocumentSummary, 'id' | 'fileName'> & Partial<DocumentSummary>;

export function toSummary(doc: NormalizableDocument): DocumentSummary {
  return {
    id: doc.id,
    fileName: doc.fileName,
    status: doc.status ?? 'Completed',
    createdAt: 'createdAt' in doc && doc.createdAt ? doc.createdAt : '',
    processedAt: 'processedAt' in doc ? (doc.processedAt ?? null) : null,
    content: 'content' in doc ? (doc.content ?? null) : null,
    summary: 'summary' in doc ? (doc.summary ?? null) : null,
    summaryGeneratedAt: 'summaryGeneratedAt' in doc ? (doc.summaryGeneratedAt ?? null) : null,
  };
}
