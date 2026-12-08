import { useTheme } from '@/core/theme/theme-context';
import { useDocuments } from '@/features/documents/data/documents-context';

export function AppNavbar() {
  const theme = useTheme();
  const docs = useDocuments();

  return (
    <>
      <button
        className="btn btn-outline-secondary position-fixed top-0 end-0 m-3"
        style={{ zIndex: 1050 }}
        type="button"
        aria-label="Toggle light / dark"
        data-testid="theme-toggle"
        onClick={theme.toggle}
      >
        <i className={`bi ${theme.theme === 'dark' ? 'bi-sun' : 'bi-moon'}`} />
      </button>

      {docs.liveDisconnected && (
        <div
          className="alert alert-danger position-fixed top-0 end-0 me-3"
          style={{ marginTop: '60px', zIndex: 1050 }}
          role="alert"
          data-testid="sse-status"
        >
          <i className="bi bi-wifi-off" /> Live Updates Disconnected
        </div>
      )}
    </>
  );
}
