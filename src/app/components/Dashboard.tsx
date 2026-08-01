import { Package, Clock, CheckCircle2, XCircle, ArrowRight } from "lucide-react";
import { PageHeader } from "./PageHeader";
import { StatusBadge } from "./StatusBadge";
import { DashboardSkeleton } from "./PageSkeletons";
import { ROLE_LABELS, type InventoryItem, type Role } from "./data";
import type { PageKey } from "./Sidebar";

interface DashboardProps {
  role: Role;
  userName: string;
  items: InventoryItem[];
  loading?: boolean;
  onNavigate: (page: PageKey) => void;
}

export function Dashboard({ role, userName, items, loading = false, onNavigate }: DashboardProps) {
  if (loading && items.length === 0) {
    return <DashboardSkeleton />;
  }

  const total = items.reduce((sum, i) => sum + i.quantity, 0);
  const pending = items.filter((i) => i.status === "pending").length;
  const approved = items.filter((i) => i.status === "approved").length;
  const rejected = items.filter((i) => i.status === "rejected").length;

  const stats = [
    { label: "Total Units", value: total, Icon: Package },
    { label: "Pending Review", value: pending, Icon: Clock },
    { label: "Approved Items", value: approved, Icon: CheckCircle2 },
    { label: "Rejected Items", value: rejected, Icon: XCircle },
  ];

  const recent = [...items]
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    .slice(0, 5);

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Dashboard"
        subtitle={`Signed in as ${userName} · ${ROLE_LABELS[role]}`}
      />
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map(({ label, value, Icon }) => (
            <div
              key={label}
              className="rounded-[6px] border border-[var(--border)] bg-white p-5"
            >
              <Icon
                size={18}
                strokeWidth={1.75}
                className="text-[var(--muted-foreground)]"
              />
              <div className="mt-4 text-[30px] font-semibold tabular-nums text-[#111111]">
                {value}
              </div>
              <div className="mt-1 text-[12px] text-[var(--muted-foreground)]">
                {label}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-[6px] border border-[var(--border)] bg-white">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
            <h2 className="text-[14px] font-semibold text-[#111111]">
              Recent Activity
            </h2>
            <button
              onClick={() => onNavigate(role === "user" ? "entry" : "approvals")}
              className="flex items-center gap-1 text-[12px] text-[var(--muted-foreground)] hover:text-[#111111]"
            >
              View all <ArrowRight size={13} strokeWidth={1.75} />
            </button>
          </div>
          <ul>
            {recent.map((item, idx) => (
              <li
                key={item.id}
                className={[
                  "flex items-center justify-between px-5 py-3",
                  idx !== recent.length - 1 ? "border-b border-[var(--border)]" : "",
                ].join(" ")}
              >
                <div className="min-w-0">
                  <div className="truncate text-[14px] text-[#111111]">
                    {item.name}
                  </div>
                  <div className="text-[12px] text-[var(--muted-foreground)]">
                    <span className="font-mono">{item.code}</span> · {item.category} ·{" "}
                    {item.submittedAt}
                  </div>
                </div>
                <StatusBadge status={item.status} size="sm" />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
