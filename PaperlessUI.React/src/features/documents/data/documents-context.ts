import { createContext, useContext } from 'react';
import type { DocumentSummary } from './document-models';

export const PAGE_SIZE = 50;
export const OCR_RECONNECT_MS = 5_000;
export const SUMMARY_RECONNECT_MS = 10_000;

export interface DocumentsContextValue {
  readonly documents: readonly DocumentSummary[];
  readonly visible: readonly DocumentSummary[];
  readonly loading: boolean;
  readonly failed: boolean;
  readonly currentSearch: string;
  readonly liveDisconnected: boolean;
  load: () => Promise<void>;
  upload: (file: File) => Promise<void>;
  remove: (id: string) => Promise<void>;
  search: (rawQuery: string) => Promise<void>;
  clearSearch: () => Promise<void>;
  connectStreams: () => void;
  disconnectStreams: () => void;
}

export const DocumentsContext = createContext<DocumentsContextValue | null>(null);

export function useDocuments(): DocumentsContextValue {
  const ctx = useContext(DocumentsContext);
  if (!ctx) throw new Error('useDocuments must be used within DocumentsProvider');
  return ctx;
}
