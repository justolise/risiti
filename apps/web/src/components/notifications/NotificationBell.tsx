import { Bell, CheckCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { NotificationItem } from "../../lib/doc-status";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadNotificationCount,
} from "../../lib/hooks/useNotifications";
import { formatRelativeTime } from "../../lib/nairobi-dates";
import { Button } from "../ui/Button";
import { ErrorBanner } from "../ui/ErrorBanner";
import { Skeleton } from "../ui/Skeleton";

export function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const countQuery = useUnreadNotificationCount();
  const listQuery = useNotifications(false, open);
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const unreadCount = countQuery.data?.count ?? 0;
  const items = listQuery.data?.data ?? [];

  useEffect(() => {
    if (!open) return;

    const panelEl = panelRef.current;
    const focusables = panelEl?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    );
    focusables?.[0]?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }

      if (e.key === "Tab" && panelEl) {
        const list = Array.from(
          panelEl.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (list.length === 0) return;
        const first = list[0]!;
        const last = list[list.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [open]);

  async function handleSelectItem(item: NotificationItem) {
    if (!item.readAt) {
      try {
        await markRead.mutateAsync(item.id);
      } catch {
        // Proceed with navigation even if marking read encounters a transient error
      }
    }
    setOpen(false);
    if (item.linkPath) {
      navigate(item.linkPath);
    }
  }

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
        className="relative grid size-10 cursor-pointer place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text"
      >
        <Bell className="size-5" aria-hidden />
        <span aria-live="polite" className="sr-only">
          {unreadCount} unread notifications
        </span>
        {unreadCount > 0 && (
          <span
            aria-hidden
            className="absolute top-1.5 right-1.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30 bg-black/40 sm:hidden"
            aria-hidden
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Notifications"
            className="fixed inset-0 z-40 flex flex-col bg-surface sm:absolute sm:inset-auto sm:top-full sm:right-0 sm:mt-2 sm:max-h-115 sm:w-96 sm:rounded-lg sm:border sm:border-border sm:shadow-md"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="text-base font-semibold text-text">
                Notifications
              </h2>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    loading={markAllRead.isPending}
                    onClick={() => void markAllRead.mutateAsync()}
                  >
                    <CheckCheck className="size-4" aria-hidden /> Mark all read
                  </Button>
                )}
                <button
                  type="button"
                  aria-label="Close notifications"
                  onClick={() => {
                    setOpen(false);
                    buttonRef.current?.focus();
                  }}
                  className="grid size-8 cursor-pointer place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2">
              {listQuery.isLoading ? (
                <div className="space-y-2 p-2">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : listQuery.isError ? (
                <div className="p-2">
                  <ErrorBanner
                    message="Could not load notifications."
                    onRetry={() => void listQuery.refetch()}
                  />
                </div>
              ) : items.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-muted">
                  You have no notifications yet.
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {items.map((item) => {
                    const isUnread = !item.readAt;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => void handleSelectItem(item)}
                          className={`flex w-full cursor-pointer items-start gap-3 rounded-md px-3 py-3 text-left transition-colors hover:bg-surface-2 ${
                            isUnread ? "bg-primary-soft/25" : ""
                          }`}
                        >
                          <span
                            aria-hidden
                            className={`mt-1.5 size-2 shrink-0 rounded-full ${
                              isUnread ? "bg-primary" : "bg-transparent"
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="truncate text-sm font-medium text-text">
                                {item.title}
                              </p>
                              <span className="shrink-0 text-xs text-muted">
                                {formatRelativeTime(item.createdAt)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-muted">
                              {item.body}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
