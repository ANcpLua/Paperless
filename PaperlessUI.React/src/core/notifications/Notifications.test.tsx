import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTO_DISMISS_MS, useNotifications } from './notification-context';
import { NotificationProvider } from './NotificationProvider';
import { Notifications } from './Notifications';

function ToastTrigger() {
  const { show } = useNotifications();
  return (
    <div>
      <button type="button" onClick={() => show('Default info')}>
        info
      </button>
      <button type="button" onClick={() => show('Saved', 'success')}>
        success
      </button>
    </div>
  );
}

describe('Notifications', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders toasts, supports manual dismiss, and auto-dismisses after 2s', () => {
    vi.useFakeTimers();
    const { unmount } = render(
      <NotificationProvider>
        <ToastTrigger />
        <Notifications />
      </NotificationProvider>,
    );

    fireEvent.click(screen.getByText('info'));
    fireEvent.click(screen.getByText('success'));

    const container = screen.getByTestId('notifications');
    expect(container).toHaveTextContent('Default info');
    expect(container).toHaveTextContent('Saved');

    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]);
    expect(container).not.toHaveTextContent('Default info');
    expect(container).toHaveTextContent('Saved');

    act(() => {
      vi.advanceTimersByTime(AUTO_DISMISS_MS);
    });
    expect(container).not.toHaveTextContent('Saved');

    // Unmount with an active timer to verify cleanup clears pending timeouts.
    fireEvent.click(screen.getByText('info'));
    unmount();
  });

  it('handles dismissing an unknown id cleanly', () => {
    const { result } = renderHook(() => useNotifications(), {
      wrapper: ({ children }) => <NotificationProvider>{children}</NotificationProvider>,
    });
    act(() => result.current.dismiss(999));
    expect(result.current.notifications).toEqual([]);
  });

  it('throws when useNotifications is called outside NotificationProvider', () => {
    expect(() => renderHook(() => useNotifications())).toThrow(
      'useNotifications must be used within NotificationProvider',
    );
  });
});
