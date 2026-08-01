import {
  LayoutDashboard,
  FilePlus2,
  ClipboardCheck,
  Boxes,
  BarChart3,
  Users,
  Ticket,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  X,
} from "lucide-react";
import { ROLE_LABELS, type Role } from "./data";

export type PageKey =
  | "dashboard"
  | "entry"
  | "approvals"
  | "inventory"
  | "tickets"
  | "announcements"
  | "analytics"
  | "users";

interface NavItem {
  key: PageKey;
  label: string;
  Icon: typeof LayoutDashboard;
  roles: Role[];
}

const NAV: NavItem[] = [
  { key: "dashboard", label: "Dashboard", Icon: LayoutDashboard, roles: ["admin", "approver", "user"] },
  { key: "entry", label: "New Entry", Icon: FilePlus2, roles: ["admin", "approver", "user"] },
  { key: "approvals", label: "Approval Queue", Icon: ClipboardCheck, roles: ["admin", "approver"] },
  { key: "inventory", label: "Inventory & QR", Icon: Boxes, roles: ["admin", "approver"] },
  { key: "tickets", label: "Rejection Tickets", Icon: Ticket, roles: ["admin", "approver", "user"] },
  { key: "announcements", label: "Announcements", Icon: Megaphone, roles: ["admin", "approver", "user"] },
  { key: "analytics", label: "Overview", Icon: BarChart3, roles: ["admin"] },
  { key: "users", label: "Users & Roles", Icon: Users, roles: ["admin"] },
];

interface SidebarProps {
  role: Role;
  userName: string;
  current: PageKey;
  onNavigate: (page: PageKey) => void;
  collapsed: boolean;
  onToggle: () => void;
  onSignOut: () => void;
  /** Mobile drawer variant: always expanded, shows a close button instead of collapse. */
  mobile?: boolean;
  onClose?: () => void;
}

export function Sidebar({
  role,
  userName,
  current,
  onNavigate,
  collapsed: collapsedProp,
  onToggle,
  onSignOut,
  mobile = false,
  onClose,
}: SidebarProps) {
  const collapsed = mobile ? false : collapsedProp;
  const items = NAV.filter((n) => n.roles.includes(role));
  const initials = userName
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <aside
      className={[
        "flex h-screen shrink-0 flex-col border-r border-[var(--border)] bg-white transition-all duration-200",
        collapsed ? "w-[56px]" : "w-[220px]",
      ].join(" ")}
    >
      {/* Brand + collapse toggle */}
      <div className="flex h-14 items-center gap-2 border-b border-[var(--border)] px-3">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-black">
          <Boxes size={16} strokeWidth={1.75} className="text-white" />
        </div>
        {!collapsed && (
          <span className="flex-1 truncate text-[14px] font-semibold text-[#111111]">
            Parish Inventory
          </span>
        )}
        {mobile ? (
          <button
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[#111111]"
            aria-label="Close menu"
          >
            <X size={16} />
          </button>
        ) : (
          <button
            onClick={onToggle}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[#111111]"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-3">
        {items.map(({ key, label, Icon }) => {
          const active = current === key;
          return (
            <button
              key={key}
              onClick={() => onNavigate(key)}
              title={collapsed ? label : undefined}
              className={[
                "relative flex w-full items-center gap-3 px-4 py-2.5 text-[13px] transition-colors",
                active
                  ? "text-[#111111]"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[#111111]",
              ].join(" ")}
            >
              {active && (
                <span className="absolute left-0 top-0 h-full w-[2px] bg-black" />
              )}
              <Icon
                size={18}
                strokeWidth={1.75}
                className={active ? "text-[#111111]" : "text-current shrink-0"}
              />
              {!collapsed && <span className="truncate">{label}</span>}
            </button>
          );
        })}
      </nav>

      {/* User footer */}
      <div className="border-t border-[var(--border)] p-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white text-[12px] font-medium text-[#111111]">
            {initials}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] text-[#111111]">{userName}</div>
              <div className="truncate text-[11px] text-[var(--muted-foreground)]">
                {ROLE_LABELS[role]}
              </div>
            </div>
          )}
          <button
            onClick={onSignOut}
            title="Sign out"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[#111111]"
            aria-label="Sign out"
          >
            <LogOut size={16} strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </aside>
  );
}
