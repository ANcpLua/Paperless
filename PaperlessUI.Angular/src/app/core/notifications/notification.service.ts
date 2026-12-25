import { Injectable, signal } from '@angular/core';

export type NotificationType = 'info' | 'success' | 'warning' | 'danger';

export interface AppNotification {
  readonly id: number;
  readonly message: string;
  readonly type: NotificationType;
}

/**
 * Mirrors the wwwroot SPA showNotification(): toast that auto-dismisses after 2s.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private static readonly AUTO_DISMISS_MS = 2000;
  private nextId = 0;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();

  readonly notifications = signal<readonly AppNotification[]>([]);

  show(message: string, type: NotificationType = 'info'): void {
    const id = this.nextId++;
    this.notifications.update((list) => [...list, { id, message, type }]);
    const timer = setTimeout(() => this.dismiss(id), NotificationService.AUTO_DISMISS_MS);
    this.timers.set(id, timer);
  }

  dismiss(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    this.notifications.update((list) => list.filter((n) => n.id !== id));
  }
}
