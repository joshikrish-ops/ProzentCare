import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import clsx from "clsx";
import { OPEN_NOTIFICATIONS_EVENT } from "./openNotifications";
import type { NotificationDto } from "../../types/notification";

const POLL_INTERVAL_MS = 30_000;

function timeAgo(iso: string): string {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export interface NotificationBellProps {
  fetchUnreadCount: () => Promise<number>;
  fetchList: () => Promise<{ items: NotificationDto[] }>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  /** `null` means "no ticket to open" — e.g. a notification whose ticket has since disappeared; the row still renders, just isn't clickable through. */
  buildLink: (notification: NotificationDto) => string | null;
}

/**
 * The PRD §27 "In-app" channel's one piece of UI — shared verbatim between
 * `AppLayout` (vendor) and `PortalLayout` (customer portal) via props
 * rather than duplicated per layout (dev-standards: build shared UI once).
 * Which endpoints it calls and where a click navigates are the only things
 * that differ between the two audiences, so those are exactly what's
 * injected.
 *
 * Polls the unread count every 30s — this app has no push/websocket
 * transport (dashboards and everything else are already fetch-based), so a
 * short poll is the same tradeoff already made everywhere else, not a new
 * one introduced here.
 */
export function NotificationBell({ fetchUnreadCount, fetchList, markRead, markAllRead, buildLink }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const refreshUnreadCount = useCallback(() => {
    fetchUnreadCount()
      .then(setUnreadCount)
      .catch(() => undefined);
  }, [fetchUnreadCount]);

  useEffect(() => {
    refreshUnreadCount();
    const interval = setInterval(refreshUnreadCount, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [refreshUnreadCount]);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      setLoading(true);
      fetchList()
        .then((res) => setItems(res.items))
        .catch(() => setItems([]))
        .finally(() => setLoading(false));
    }
  };

  // PRD §69 — lets a "View Notifications" quick action open this panel.
  const openRef = useRef(() => {});
  useEffect(() => {
    openRef.current = () => {
      if (!open) toggleOpen();
    };
  });
  useEffect(() => {
    const handler = () => openRef.current();
    window.addEventListener(OPEN_NOTIFICATIONS_EVENT, handler);
    return () => window.removeEventListener(OPEN_NOTIFICATIONS_EVENT, handler);
  }, []);

  const handleItemClick = async (notification: NotificationDto) => {
    if (!notification.isRead) {
      setItems((prev) => prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
      markRead(notification.id).catch(() => undefined);
    }
    setOpen(false);
    const link = buildLink(notification);
    if (link) navigate(link);
  };

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await markAllRead().catch(() => undefined);
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={toggleOpen}
        aria-label="Notifications"
        className="relative rounded-full p-2 text-dark-500 hover:bg-dark-100 hover:text-dark-900 dark:text-dark-400 dark:hover:bg-dark-800 dark:hover:text-dark-50"
      >
        <Bell className="size-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-20 mt-2 w-80 rounded-md border border-dark-200 bg-white shadow-lg dark:border-dark-700 dark:bg-dark-900">
          <div className="flex items-center justify-between border-b border-dark-200 px-3 py-2 dark:border-dark-700">
            <span className="text-sm font-semibold text-dark-900 dark:text-dark-50">Notifications</span>
            <button
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0}
              className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-40 dark:text-brand-400 dark:hover:text-brand-300"
            >
              <CheckCheck className="size-3.5" /> Mark all read
            </button>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {loading && <p className="px-3 py-6 text-center text-sm text-dark-500 dark:text-dark-400">Loading…</p>}
            {!loading && items.length === 0 && (
              <p className="px-3 py-6 text-center text-sm text-dark-500 dark:text-dark-400">You're all caught up.</p>
            )}
            {!loading &&
              items.map((n) => (
                <button
                  key={n.id}
                  onClick={() => handleItemClick(n)}
                  className={clsx(
                    "block w-full border-b border-dark-100 px-3 py-2.5 text-left last:border-b-0 hover:bg-dark-50 dark:border-dark-800 dark:hover:bg-dark-800",
                    !n.isRead && "bg-brand-50/60 dark:bg-brand-950/40",
                  )}
                >
                  <div className="flex items-start gap-2">
                    {!n.isRead && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-600 dark:bg-brand-400" aria-hidden />}
                    <div className={clsx("min-w-0 flex-1", n.isRead && "pl-3.5")}>
                      <p className="truncate text-sm font-medium text-dark-900 dark:text-dark-50">{n.title}</p>
                      <p className="line-clamp-2 text-xs text-dark-500 dark:text-dark-400">{n.message}</p>
                      <p className="mt-0.5 text-[11px] text-dark-400 dark:text-dark-500">{timeAgo(n.createdAt)}</p>
                    </div>
                  </div>
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
