import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DocumentSummary } from '../data/document-models';
import { DocumentCard } from './DocumentCard';

function makeDoc(over: Partial<DocumentSummary> = {}): DocumentSummary {
  return {
    id: 'doc-1',
    fileName: 'report.pdf',
    status: 'Completed',
    createdAt: '2026-06-24T10:00:00Z',
    processedAt: null,
    content: null,
    summary: null,
    summaryGeneratedAt: null,
    ...over,
  };
}

describe('DocumentCard', () => {
  it('renders Completed badge, truncated 500-char OCR preview, processed timestamp, and AI summary', () => {
    const onDelete = vi.fn();
    const longContent = 'A'.repeat(500) + 'TAIL_BEYOND_500';
    render(
      <DocumentCard
        doc={makeDoc({
          processedAt: '2026-06-24T10:05:00Z',
          content: longContent,
          summary: 'Concise summary',
        })}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByTestId('doc-filename')).toHaveTextContent('report.pdf');
    expect(screen.getByTestId('doc-status')).toHaveClass('bg-success');
    expect(screen.getByText(/Processed:/)).toBeInTheDocument();
    expect(screen.getByText('OCR Text Preview')).toBeInTheDocument();
    expect(screen.getByText(`${'A'.repeat(500)}…`)).toBeInTheDocument();
    expect(screen.queryByText(/TAIL_BEYOND_500/)).not.toBeInTheDocument();
    expect(screen.getByTestId('doc-summary')).toHaveTextContent('Concise summary');

    fireEvent.click(screen.getByTestId('doc-delete'));
    expect(onDelete).toHaveBeenCalledWith('doc-1');
  });

  it('renders short OCR preview verbatim when <= 500 chars', () => {
    render(<DocumentCard doc={makeDoc({ content: 'Short OCR text' })} onDelete={vi.fn()} />);
    expect(screen.getByText('Short OCR text')).toBeInTheDocument();
  });

  it('renders Pending badge with spinner and hides OCR preview even when content exists', () => {
    render(
      <DocumentCard
        doc={makeDoc({ status: 'Pending', createdAt: '', content: 'hidden' })}
        onDelete={vi.fn()}
      />,
    );
    const badge = screen.getByTestId('doc-status');
    expect(badge).toHaveClass('bg-warning');
    expect(badge.querySelector('.spinner-border')).toBeInTheDocument();
    expect(screen.getByText(/Uploaded: Unknown/)).toBeInTheDocument();
    expect(screen.queryByText('OCR Text Preview')).not.toBeInTheDocument();
  });

  it('renders Failed badge with bg-danger', () => {
    render(<DocumentCard doc={makeDoc({ status: 'Failed' })} onDelete={vi.fn()} />);
    expect(screen.getByTestId('doc-status')).toHaveClass('bg-danger');
  });
});
