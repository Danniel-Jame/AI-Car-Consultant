/**
 * Live staff notifications: one SSE stream per signed-in staff tab.
 *
 * - On (re)connect the list is reloaded, so events missed while offline are
 *   never lost; reconnects back off from 1 s to 30 s.
 * - 401 stops the stream (the auth store handles expiry); 403 stops it too.
 * - `onChange` fires on every pushed change so lead lists can refresh;
 *   `onArrive` fires once per notice this tab had not seen yet.
 * - `pollMs` also reloads the list on a timer while the tab is visible
 *   (admins: "nobody claimed it in time" notices are created on read).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { claimLead, listNotifications, markNotificationsRead, openNotificationStream, type NotificationEvent } from '../../api/notificationApi';
import { ApiError } from '../../lib/api';
import type { StaffNotification } from '../../types/api';

const MAX_ITEMS = 30;

const TITLES: Record<StaffNotification['kind'], string> = {
  lead_pool: 'Lead mới',
  lead_assigned: 'Được giao cho bạn',
  lead_no_team: 'Cần phân công',
  lead_unclaimed: 'Chưa có người nhận',
};

/** Short label of what happened; the details (customer, car, area) are shown separately. */
export function notificationTitle(item: StaffNotification): string {
  return TITLES[item.kind] ?? 'Lead mới';
}

export interface StaffNotificationFeed {
  items: StaffNotification[];
  unread: number;
  live: boolean;
  claim: (item: StaffNotification) => Promise<void>;
  markRead: (ids?: string[]) => Promise<void>;
  reload: () => Promise<void>;
}

export function useStaffNotifications(
  enabled: boolean,
  { onChange, onArrive, pollMs }: { onChange?: () => void; onArrive?: (item: StaffNotification) => void; pollMs?: number } = {},
): StaffNotificationFeed {
  const [items, setItems] = useState<StaffNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [live, setLive] = useState(false);
  const seen = useRef<Set<string>>(new Set());
  const handlers = useRef({ onChange, onArrive });
  useEffect(() => {
    handlers.current = { onChange, onArrive };
  }, [onChange, onArrive]);

  const reload = useCallback(async () => {
    const body = await listNotifications();
    const fresh = seen.current.size > 0 ? body.items.filter((item) => !seen.current.has(item.id)) : [];
    body.items.forEach((item) => seen.current.add(item.id));
    fresh.forEach((item) => handlers.current.onArrive?.(item));
    setItems(body.items);
    setUnread(body.unread);
  }, []);

  const apply = useCallback((event: NotificationEvent) => {
    if (event.type === 'ready') {
      setLive(true);
      void reload().catch(() => undefined);
      return;
    }
    if (event.type === 'resync') {
      void reload().catch(() => undefined);
      return;
    }
    if (event.type === 'notification_removed') {
      setItems((prev) => prev.filter((item) => item.id !== event.id));
      setUnread(event.unread);
      handlers.current.onChange?.();
      return;
    }
    if (event.type === 'notification') {
      const fresh = !seen.current.has(event.item.id);
      seen.current.add(event.item.id);
      setItems((prev) => {
        const rest = prev.filter((item) => item.id !== event.item.id);
        return fresh ? [event.item, ...rest].slice(0, MAX_ITEMS)
          : prev.map((item) => (item.id === event.item.id ? event.item : item));
      });
      setUnread(event.unread);
      if (fresh) handlers.current.onArrive?.(event.item);
      handlers.current.onChange?.();
    }
  }, [reload]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let delay = 1000;
    let timer: number | undefined;
    const connect = async () => {
      while (!controller.signal.aborted) {
        try {
          await openNotificationStream((event) => {
            if (event.type === 'ready') delay = 1000;
            apply(event);
          }, controller.signal);
        } catch (err) {
          if (err instanceof ApiError && (err.status === 401 || err.status === 403)) break;
        }
        setLive(false);
        if (controller.signal.aborted) break;
        await new Promise<void>((resolve) => { timer = window.setTimeout(resolve, delay); });
        delay = Math.min(delay * 2, 30_000);
      }
    };
    void reload().catch(() => undefined);
    void connect();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [enabled, apply, reload]);

  useEffect(() => {
    if (!enabled || !pollMs) return;
    const id = window.setInterval(() => {
      if (!document.hidden) void reload().catch(() => undefined);
    }, pollMs);
    return () => window.clearInterval(id);
  }, [enabled, pollMs, reload]);

  const claim = useCallback(async (item: StaffNotification) => {
    try {
      await claimLead(item.lead_id);
    } finally {
      // Success or 409: the server also pushes the new state; reload covers a dropped stream.
      await reload().catch(() => undefined);
      handlers.current.onChange?.();
    }
  }, [reload]);

  const markRead = useCallback(async (ids?: string[]) => {
    const stamp = new Date().toISOString();
    setItems((prev) => prev.map((item) => (!ids || ids.includes(item.id)) && !item.read_at ? { ...item, read_at: stamp } : item));
    const body = await markNotificationsRead(ids);
    setUnread(body.unread);
  }, []);

  return { items, unread, live, claim, markRead, reload };
}
