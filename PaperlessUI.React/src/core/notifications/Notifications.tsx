import { useNotifications } from './notification-context';

export function Notifications() {
  const { notifications, dismiss } = useNotifications();

  return (
    <div
      className="position-fixed bottom-0 end-0 m-3"
      style={{ zIndex: 1050, maxWidth: '350px' }}
      data-testid="notifications"
    >
      {notifications.map((n) => (
        <div key={n.id} className={`alert alert-${n.type} alert-dismissible fade show`} role="alert">
          <span>{n.message}</span>
          <button
            className="btn-close"
            type="button"
            aria-label="Close"
            onClick={() => dismiss(n.id)}
          />
        </div>
      ))}
    </div>
  );
}
