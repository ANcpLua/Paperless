import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AUTO_DISMISS_MS,
  NotificationContext,
  type AppNotification,
  type NotificationType,
} from './notification-context';

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<readonly AppNotification[]>([]);
  const nextIdRef = useRef(0);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setNotifications((list) => list.filter((n) => n.id !== id));
  }, []);

  const show = useCallback(
    (message: string, type: NotificationType = 'info') => {
      const id = nextIdRef.current++;
      setNotifications((list) => [...list, { id, message, type }]);
      const timer = setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
      timersRef.current.set(id, timer);
    },
    [dismiss],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const value = useMemo(
    () => ({ notifications, show, dismiss }),
    [notifications, show, dismiss],
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}
