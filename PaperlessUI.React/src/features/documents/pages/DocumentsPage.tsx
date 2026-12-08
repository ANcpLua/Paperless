import { useEffect, useState } from 'react';
import { DocumentCard } from '../components/DocumentCard';
import { UploadZone } from '../components/UploadZone';
import { useDocuments } from '../data/documents-context';

export function DocumentsPage() {
  const docs = useDocuments();
  const [searchTerm, setSearchTerm] = useState('');

  const { connectStreams, disconnectStreams, load } = docs;

  useEffect(() => {
    connectStreams();
    void load();
    return () => {
      disconnectStreams();
    };
  }, [connectStreams, disconnectStreams, load]);

  const handleFiles = async (files: File[]) => {
    for (const file of files) {
      await docs.upload(file);
    }
  };

  const handleSearch = () => {
    void docs.search(searchTerm);
  };

  const handleClear = () => {
    setSearchTerm('');
    void docs.clearSearch();
  };

  return (
    <div className="container-xl py-4">
      <h1 className="text-center mb-4">
        <i className="bi bi-file-earmark-text" /> Paperless OCR System
      </h1>

      <UploadZone onFilesSelected={(files) => void handleFiles(files)} />

      <div className="input-group mb-4">
        <span className="input-group-text">
          <i className="bi bi-search" />
        </span>
        <label className="visually-hidden" htmlFor="searchInput">
          Search documents
        </label>
        <input
          id="searchInput"
          className="form-control"
          type="text"
          placeholder="Search documents…"
          data-testid="search-input"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          onKeyUp={(e) => {
            if (e.key === 'Enter') handleSearch();
          }}
        />
        <button
          className="btn btn-outline-primary"
          type="button"
          data-testid="search-btn"
          onClick={handleSearch}
        >
          Search
        </button>
        <button
          className="btn btn-outline-secondary"
          type="button"
          data-testid="clear-btn"
          onClick={handleClear}
        >
          Clear
        </button>
      </div>

      <div className="alert alert-info mb-4" role="alert">
        <div className="d-flex align-items-center">
          <i className="bi bi-info-circle me-2" />
          <div>
            <strong>Batch Processing:</strong> Monitor and manage batch jobs via the{' '}
            <a className="alert-link" href="/hangfire">
              Hangfire Dashboard
            </a>
          </div>
        </div>
      </div>

      <div className="d-flex justify-content-between align-items-center mb-3">
        <h3>Documents</h3>
        <button
          className="btn btn-sm btn-outline-primary"
          type="button"
          data-testid="refresh-btn"
          onClick={() => void docs.load()}
        >
          <i className="bi bi-arrow-clockwise" /> Refresh
        </button>
      </div>

      <div data-testid="documents-container">
        {docs.loading ? (
          <div className="text-center text-muted py-5">
            <div className="spinner-border" role="status" />
          </div>
        ) : docs.visible.length === 0 ? (
          <div className="text-center text-muted py-5" data-testid="empty-state">
            <i className="bi bi-inbox fs-1" />
            <p>
              {docs.currentSearch
                ? 'No documents match your search'
                : 'No documents uploaded yet'}
            </p>
          </div>
        ) : (
          docs.visible.map((doc) => (
            <DocumentCard key={doc.id} doc={doc} onDelete={(id) => void docs.remove(id)} />
          ))
        )}
      </div>
    </div>
  );
}
