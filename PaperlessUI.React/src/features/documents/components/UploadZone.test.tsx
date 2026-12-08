import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { UploadZone } from './UploadZone';

describe('UploadZone', () => {
  it('toggles drag classes and emits dropped files', () => {
    const onFilesSelected = vi.fn();
    render(<UploadZone onFilesSelected={onFilesSelected} />);

    const zone = screen.getByTestId('upload-zone');
    expect(zone).toHaveClass('border-primary');

    fireEvent.dragOver(zone);
    expect(zone).toHaveClass('border-info', 'bg-info', 'bg-opacity-10');

    fireEvent.dragLeave(zone);
    expect(zone).toHaveClass('border-primary');

    const pdf = new File(['%PDF'], 'a.pdf', { type: 'application/pdf' });
    fireEvent.drop(zone, { dataTransfer: { files: [pdf] } });
    expect(onFilesSelected).toHaveBeenCalledWith([pdf]);

    // Empty drop emits nothing.
    onFilesSelected.mockClear();
    fireEvent.drop(zone, { dataTransfer: { files: [] } });
    expect(onFilesSelected).not.toHaveBeenCalled();
  });

  it('triggers hidden file input from Choose Files button and emits selected files', () => {
    const onFilesSelected = vi.fn();
    render(<UploadZone onFilesSelected={onFilesSelected} />);

    const input = screen.getByTestId('file-input') as HTMLInputElement;
    const clickSpy = vi.spyOn(input, 'click');
    fireEvent.click(screen.getByRole('button', { name: /Choose Files/i }));
    expect(clickSpy).toHaveBeenCalledTimes(1);

    const pdf = new File(['%PDF'], 'b.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [pdf] } });
    expect(onFilesSelected).toHaveBeenCalledWith([pdf]);
  });
});
