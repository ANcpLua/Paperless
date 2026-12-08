import type { DocumentSummary } from '../data/document-models';

export interface DocumentCardProps {
  doc: DocumentSummary;
  onDelete: (id: string) => void;
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function formatTimestamp(value: string): string {
  return dateFormatter.format(new Date(value));
}

function getStatusColor(status: string): 'warning' | 'success' | 'danger' {
  if (status === 'Pending') return 'warning';
  if (status === 'Completed') return 'success';
  return 'danger';
}

function getOcrPreview(doc: DocumentSummary): string | null {
  if (doc.status !== 'Completed' || !doc.content) return null;
  return doc.content.length > 500 ? `${doc.content.slice(0, 500)}…` : doc.content;
}

export function DocumentCard({ doc, onDelete }: DocumentCardProps) {
  const statusColor = getStatusColor(doc.status);
  const ocrPreview = getOcrPreview(doc);

  return (
    <div className="card mb-3 shadow-sm" data-testid="document-card">
      <div className="card-header d-flex justify-content-between align-items-center">
        <div className="d-flex gap-2 align-items-center flex-grow-1 min-w-0">
          <i className="bi bi-file-pdf text-danger" />
          <h5 className="card-title mb-0 text-truncate" data-testid="doc-filename">
            {doc.fileName}
          </h5>
        </div>
        <button
          className="btn btn-sm btn-outline-danger"
          type="button"
          title="Delete"
          data-testid="doc-delete"
          onClick={() => onDelete(doc.id)}
        >
          <i className="bi bi-trash" />
        </button>
      </div>
      <div className="card-body">
        <p className="text-muted small mb-2">
          <span>Uploaded: {doc.createdAt ? formatTimestamp(doc.createdAt) : 'Unknown'}</span>
          {doc.processedAt && (
            <>
              <br />
              <span>Processed: {formatTimestamp(doc.processedAt)}</span>
            </>
          )}
        </p>

        <span className={`badge bg-${statusColor}`} data-testid="doc-status">
          {doc.status === 'Pending' && <span className="spinner-border spinner-border-sm me-1" />}
          {doc.status}
        </span>

        {ocrPreview && (
          <div className="mt-3">
            <h6>OCR Text Preview</h6>
            <div
              className="bg-body-tertiary p-2 rounded small font-monospace overflow-auto"
              style={{ maxHeight: '200px' }}
            >
              {ocrPreview}
            </div>
          </div>
        )}

        {doc.summary && (
          <div className="mt-3" data-testid="doc-summary">
            <h6 className="mb-2">AI Summary</h6>
            <div
              className="bg-body-tertiary p-2 rounded small overflow-auto"
              style={{ maxHeight: '200px' }}
            >
              {doc.summary}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
