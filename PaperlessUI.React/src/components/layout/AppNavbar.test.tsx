import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeContext, type Theme } from '@/core/theme/theme-context';
import { DocumentsContext, type DocumentsContextValue } from '@/features/documents/data/documents-context';
import { AppNavbar } from './AppNavbar';

function renderNavbar(theme: Theme, liveDisconnected: boolean) {
  const toggle = vi.fn();
  const docs: DocumentsContextValue = {
    documents: [],
    visible: [],
    loading: false,
    failed: false,
    currentSearch: '',
    liveDisconnected,
    load: vi.fn(),
    upload: vi.fn(),
    remove: vi.fn(),
    search: vi.fn(),
    clearSearch: vi.fn(),
    connectStreams: vi.fn(),
    disconnectStreams: vi.fn(),
  };

  render(
    <ThemeContext.Provider value={{ theme, toggle, set: vi.fn() }}>
      <DocumentsContext.Provider value={docs}>
        <AppNavbar />
      </DocumentsContext.Provider>
    </ThemeContext.Provider>,
  );

  return { toggle };
}

describe('AppNavbar', () => {
  it('renders moon icon in light mode without disconnect alert and calls toggle on click', () => {
    const { toggle } = renderNavbar('light', false);
    const btn = screen.getByTestId('theme-toggle');
    expect(btn.querySelector('i')).toHaveClass('bi-moon');
    expect(screen.queryByTestId('sse-status')).not.toBeInTheDocument();

    fireEvent.click(btn);
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  it('renders sun icon in dark mode and shows disconnect alert when liveDisconnected is true', () => {
    renderNavbar('dark', true);
    expect(screen.getByTestId('theme-toggle').querySelector('i')).toHaveClass('bi-sun');
    expect(screen.getByTestId('sse-status')).toHaveTextContent('Live Updates Disconnected');
  });
});
