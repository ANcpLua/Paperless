import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';

export interface UploadZoneProps {
  onFilesSelected: (files: File[]) => void;
}

/** Drag-and-drop + click-to-browse upload zone (1:1 with PaperlessUI.Angular UploadZoneComponent). */
export function UploadZone({ onFilesSelected }: UploadZoneProps) {
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const emit = (files: FileList | null | undefined) => {
    if (files && files.length > 0) {
      onFilesSelected(Array.from(files));
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = () => {
    setDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    emit(event.dataTransfer?.files);
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    emit(event.target.files);
    event.target.value = '';
  };

  const handleBrowse = () => {
    fileInputRef.current?.click();
  };

  const zoneClasses = [
    'border border-2 rounded p-4 text-center bg-body-tertiary mb-4',
    dragging ? 'border-info bg-info bg-opacity-10' : 'border-primary',
  ].join(' ');

  return (
    <div
      className={zoneClasses}
      data-testid="upload-zone"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <i className="bi bi-cloud-upload fs-1 text-primary" />
      <h4 className="mt-3 text-body">Upload PDF Documents</h4>
      <p className="text-body-secondary">Drag and drop PDF files here or click to browse</p>
      <label className="visually-hidden" htmlFor="fileInput">
        Choose PDF files
      </label>
      <input
        ref={fileInputRef}
        id="fileInput"
        className="d-none"
        type="file"
        accept=".pdf"
        multiple
        data-testid="file-input"
        onChange={handleChange}
      />
      <button className="btn btn-primary mt-2" type="button" onClick={handleBrowse}>
        <i className="bi bi-folder-open" /> Choose Files
      </button>
    </div>
  );
}
