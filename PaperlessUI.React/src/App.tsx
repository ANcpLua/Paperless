import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout';
import { NotificationProvider } from '@/core/notifications/NotificationProvider';
import { Notifications } from '@/core/notifications/Notifications';
import { ThemeProvider } from '@/core/theme/ThemeProvider';
import { DocumentsProvider } from '@/features/documents/data/DocumentsProvider';
import { DocumentsPage } from '@/features/documents/pages/DocumentsPage';

export default function App() {
  return (
    <ThemeProvider>
      <NotificationProvider>
        <DocumentsProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<AppShell />}>
                <Route path="/" element={<Navigate to="/documents" replace />} />
                <Route path="/documents" element={<DocumentsPage />} />
                <Route path="*" element={<Navigate to="/documents" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
          <Notifications />
        </DocumentsProvider>
      </NotificationProvider>
    </ThemeProvider>
  );
}
