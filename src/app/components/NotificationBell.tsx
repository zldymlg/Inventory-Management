import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, CheckCircle2, Megaphone, XCircle } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Button } from "./ui/button";
import {
  fetchNotifications,
  fetchUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRow,
} from "../lib/api";

interface NotificationBellProps {
  token: string;
  onOpenNotification: (notification: NotificationRow) => void;
}

const ICONS = {
  approval: CheckCircle2,
  rejection: XCircle,
  announcement: Megaphone,
} as const;

export function NotificationBell({ token, onOpenNotification }: NotificationBellProps) {
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pulse, setPulse] = useState(false);
  const prevUnread = useRef(0);

  const refresh = async () => {
    try {
      const [rows, unread] = await Promise.all([
        fetchNotifications(token),
        fetchUnreadNotificationCount(token),
      ]);
      setNotifications(rows);
      setUnreadCount(unread.count);
    } catch {
      toast.error("Could not load notifications.");
    }
  };

  useEffect(() => {
    void refresh();
    const handle = window.setInterval(refresh, 30000);
    return () => window.clearInterval(handle);
  }, [token]);

  useEffect(() => {
    if (unreadCount > prevUnread.current) {
      setPulse(true);
      const timeout = window.setTimeout(() => setPulse(false), 450);
      return () => window.clearTimeout(timeout);
    }
    prevUnread.current = unreadCount;
    return undefined;
  }, [unreadCount]);

  const items = useMemo(() => notifications.slice(0, 10), [notifications]);

  const handleClick = async (notification: NotificationRow) => {
    try {
      if (!notification.is_read) {
        await markNotificationRead(token, notification.notification_id);
      }
      await refresh();
      onOpenNotification(notification);
    } catch {
      toast.error("Could not open notification.");
    }
  };

  const markAll = async () => {
    try {
      await markAllNotificationsRead(token);
      await refresh();
      toast.success("All notifications marked as read.");
    } catch {
      toast.error("Could not update notifications.");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="relative flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--border)] bg-white text-[#111111] hover:bg-[var(--accent)]">
          <Bell size={18} strokeWidth={1.75} />
          {unreadCount > 0 && (
            <span
              className={[
                "absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[10px] font-semibold text-white",
                pulse ? "animate-[pulse_0.45s_ease-in-out_1] scale-110" : "",
              ].join(" ")}
            >
              {unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[360px] rounded-[6px] border-[var(--border)] bg-white p-0 shadow-lg">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <DropdownMenuLabel className="p-0 text-[13px] font-semibold text-[#111111]">Notifications</DropdownMenuLabel>
          <Button variant="outline" onClick={markAll} className="h-8 rounded-[6px] border-[var(--border-strong)] bg-white text-[12px] text-[#111111] hover:bg-[var(--accent)]">
            Mark all as read
          </Button>
        </div>
        <div className="max-h-[420px] overflow-y-auto">
          {items.length === 0 ? (
            <div className="px-4 py-6 text-center text-[13px] text-[var(--muted-foreground)]">No notifications yet.</div>
          ) : (
            items.map((notification) => {
              const Icon = ICONS[notification.type];
              return (
                <DropdownMenuItem
                  key={notification.notification_id}
                  onSelect={(event) => {
                    event.preventDefault();
                    void handleClick(notification);
                  }}
                  className={[
                    "flex cursor-pointer items-start gap-3 rounded-none px-4 py-3",
                    notification.is_read ? "bg-white" : "bg-[var(--accent)]/40",
                  ].join(" ")}
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-white">
                    <Icon size={16} strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={notification.is_read ? "text-[13px] text-[#111111]" : "text-[13px] font-semibold text-[#111111]"}>
                      {notification.title}
                    </div>
                    <p className="line-clamp-2 text-[12px] text-[var(--muted-foreground)]">{notification.message}</p>
                    <div className="mt-1 text-[11px] text-[var(--muted-foreground)]">{relativeTime(notification.created_at)}</div>
                  </div>
                </DropdownMenuItem>
              );
            })
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function relativeTime(value: string) {
  const date = new Date(value).getTime();
  const diff = Date.now() - date;
  const minutes = Math.max(1, Math.floor(diff / 60000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}