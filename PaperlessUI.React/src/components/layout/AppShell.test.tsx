import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { NotificationProvider } from '@/core/notifications/NotificationProvider';
import { ThemeProvider } from '@/core/theme/ThemeProvider';
import { DocumentsProvider } from '@/features/documents/data/DocumentsProvider';
import { AppShell } from './AppShell';

describe('AppShell', () => {
  it('renders AppNavbar and routed outlet content', () => {
    render(
      <ThemeProvider>
        <NotificationProvider>
          <DocumentsProvider
            openEventSource={() =>
              ({
                onopen: null,
                onerror: null,
                addEventListener: vi.fn(),
                close: vi.fn(),
              }) as unknown as EventSource
            }
          >
            <MemoryRouter initialEntries={['/test']}>
              <Routes>
                <Route element={<AppShell />}>
                  <Route path="/test" element={<p>Outlet child</p>} />
                </Route>
              </Routes>
            </MemoryRouter>
          </DocumentsProvider>
        </NotificationProvider>
      </ThemeProvider>,
    );

    expect(screen.getByTestId('theme-toggle')).toBeInTheDocument();
    expect(screen.getByText('Outlet child')).toBeInTheDocument();
  });
});
