import { createContext, useContext } from 'react';

export type NotificationType = 'info' | 'success' | 'warning' | 'danger';

export interface AppNotification {
  readonly id: number;
  readonly message: string;
  readonly type: NotificationType;
}

export interface NotificationContextValue {
  readonly notifications: readonly AppNotification[];
  show: (message: string, type?: NotificationType) => void;
  dismiss: (id: number) => void;
}

export const AUTO_DISMISS_MS = 2000;

export const NotificationContext = createContext<NotificationContextValue | null>(null);

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used within NotificationProvider');
  return ctx;
}
