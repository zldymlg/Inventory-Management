import { FileText, Clock, CheckCircle2, XCircle } from "lucide-react";
import type { ItemStatus } from "./data";

const CONFIG: Record<
  ItemStatus,
  { label: string; Icon: typeof FileText }
> = {
  draft: { label: "Draft", Icon: FileText },
  pending: { label: "Pending", Icon: Clock },
  approved: { label: "Approved", Icon: CheckCircle2 },
  rejected: { label: "Rejected", Icon: XCircle },
};

interface StatusBadgeProps {
  status: ItemStatus;
  /** When true, "approved" renders as a filled black badge to denote the current/active state. */
  filled?: boolean;
  size?: "sm" | "md";
}

export function StatusBadge({ status, filled = false, size = "md" }: StatusBadgeProps) {
  const { label, Icon } = CONFIG[status];
  const solid = filled && status === "approved";
  const iconSize = size === "sm" ? 14 : 16;

  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5",
        size === "sm" ? "text-[12px]" : "text-[13px]",
        solid
          ? "border-black bg-black text-white"
          : "border-[var(--border-strong)] bg-white text-[#111111]",
      ].join(" ")}
    >
      <Icon size={iconSize} strokeWidth={1.75} className="shrink-0" />
      {label}
    </span>
  );
}
