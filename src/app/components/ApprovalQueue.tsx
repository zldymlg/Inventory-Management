import { useMemo, useState } from "react";
import { Check, X, ImageIcon, Inbox } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "./PageHeader";
import { StatusBadge } from "./StatusBadge";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import type { InventoryItem, ItemStatus } from "./data";

interface ApprovalQueueProps {
  items: InventoryItem[];
  onDecision: (id: string, status: ItemStatus, notes: string) => void;
}

export function ApprovalQueue({ items, onDecision }: ApprovalQueueProps) {
  const queue = useMemo(
    () => items.filter((i) => i.status === "pending"),
    [items],
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    queue[0]?.id ?? null,
  );
  const [notes, setNotes] = useState("");

  const selected =
    queue.find((i) => i.id === selectedId) ?? queue[0] ?? null;

  const decide = (status: ItemStatus) => {
    if (!selected) return;
    onDecision(selected.id, status, notes);
    toast.success(
      status === "approved"
        ? `${selected.name} approved.`
        : `${selected.name} rejected.`,
    );
    setNotes("");
    const next = queue.find((i) => i.id !== selected.id);
    setSelectedId(next?.id ?? null);
  };

  const cardCls = (active: boolean) =>
    [
      "block rounded-[6px] border bg-white p-4 text-left transition-colors",
      active
        ? "border-black ring-1 ring-black"
        : "border-[var(--border)] hover:border-[var(--border-strong)]",
    ].join(" ");

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Approval Queue"
        subtitle={`${queue.length} item${queue.length === 1 ? "" : "s"} awaiting review`}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:grid lg:grid-cols-[1fr_360px] lg:overflow-hidden">
        {/* List */}
        <div className="border-b border-[var(--border)] bg-[var(--surface)] bg-[#fafafa] p-4 lg:overflow-y-auto lg:border-b-0 lg:border-r">
          {queue.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              {queue.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setSelectedId(item.id);
                    setNotes("");
                  }}
                  className={cardCls(selected?.id === item.id)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="block truncate text-[14px] text-[#111111]">
                        {item.name}
                      </span>
                      <span className="block truncate text-[12px] text-[var(--muted-foreground)]">
                        <span className="font-mono">{item.code}</span> · {item.category}
                      </span>
                    </div>
                    <StatusBadge status={item.status} size="sm" />
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-[12px] text-[var(--muted-foreground)]">
                    <span>{item.submittedBy}</span>
                    <span>
                      Qty{" "}
                      <span className="tabular-nums text-[#111111]">
                        {item.quantity}
                      </span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Detail panel */}
        <div className="flex flex-col bg-white lg:overflow-y-auto">
          {selected ? (
            <div className="flex min-h-full flex-col p-5">
              <div className="flex aspect-video items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--muted)]">
                <ImageIcon
                  size={28}
                  strokeWidth={1.5}
                  className="text-[var(--text-muted)]"
                />
              </div>

              <h2 className="mt-4 text-[16px] font-semibold text-[#111111]">
                {selected.name}
              </h2>

              <dl className="mt-4 space-y-2.5 text-[13px]">
                <Row label="Code" value={selected.code} mono />
                <Row label="Category" value={selected.category} />
                <Row label="Location" value={selected.location} />
                <Row label="Quantity" value={String(selected.quantity)} />
                <Row label="Submitted by" value={selected.submittedBy} />
                <Row label="Date" value={selected.submittedAt} />
              </dl>

              {selected.description && (
                <p className="mt-4 text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                  {selected.description}
                </p>
              )}

              <div className="mt-5">
                <label className="eyebrow mb-1.5 block">Review Notes</label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  placeholder="Required before a decision…"
                  className="rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0"
                />
              </div>

              <div className="mt-auto space-y-2 pt-5">
                <Button
                  disabled={!notes.trim()}
                  onClick={() => decide("approved")}
                  className="h-10 w-full gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222] disabled:bg-[var(--muted)] disabled:text-[var(--text-muted)]"
                >
                  <Check size={16} strokeWidth={1.75} />
                  Approve
                </Button>
                <Button
                  disabled={!notes.trim()}
                  variant="outline"
                  onClick={() => decide("rejected")}
                  className="h-10 w-full gap-2 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)] disabled:border-[var(--border)] disabled:text-[var(--text-muted)]"
                >
                  <X size={16} strokeWidth={1.75} />
                  Reject
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-center text-[13px] text-[var(--muted-foreground)]">
              Select an item to review.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-[var(--muted-foreground)]">{label}</dt>
      <dd className={`text-[#111111] ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <Inbox size={28} strokeWidth={1.5} className="text-[var(--text-muted)]" />
      <p className="text-[14px] text-[#111111]">Queue is clear</p>
      <p className="text-[13px] text-[var(--muted-foreground)]">
        No items are awaiting approval.
      </p>
    </div>
  );
}
