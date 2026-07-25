import { useMemo, useState } from "react";
import { QrCode, Printer, Package, Download, CheckSquare, Square } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "./PageHeader";
import { StatusBadge } from "./StatusBadge";
import { QRCode } from "./QRCode";
import { exportQrPdf } from "./qrPdf";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import type { InventoryItem } from "./data";

interface InventoryGridProps {
  items: InventoryItem[];
}

export function InventoryGrid({ items }: InventoryGridProps) {
  const approved = useMemo(
    () => items.filter((i) => i.status === "approved"),
    [items],
  );
  const [active, setActive] = useState<InventoryItem | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const allSelected = approved.length > 0 && selected.size === approved.length;

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(approved.map((i) => i.id)));

  const download = async () => {
    const chosen = approved.filter((i) => selected.has(i.id));
    if (chosen.length === 0) return;
    try {
      await exportQrPdf(chosen);
      toast.success(
        `Exported ${chosen.length} QR code${chosen.length === 1 ? "" : "s"} to PDF.`,
      );
    } catch {
      toast.error("Could not generate the PDF. Please try again.");
    }
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Inventory & QR"
        subtitle={`${approved.length} catalogued item${approved.length === 1 ? "" : "s"}`}
        action={
          approved.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={toggleAll}
                className="flex items-center gap-1.5 rounded-[6px] border border-[var(--border-strong)] bg-white px-3 py-1.5 text-[13px] text-[#111111] hover:bg-[var(--accent)]"
              >
                {allSelected ? (
                  <CheckSquare size={16} strokeWidth={1.75} />
                ) : (
                  <Square size={16} strokeWidth={1.75} />
                )}
                {allSelected ? "Deselect all" : "Select all"}
              </button>
              <Button
                onClick={download}
                disabled={selected.size === 0}
                className="h-8 gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222] disabled:bg-[var(--muted)] disabled:text-[var(--text-muted)]"
              >
                <Download size={16} strokeWidth={1.75} />
                Download PDF{selected.size > 0 ? ` (${selected.size})` : ""}
              </Button>
            </div>
          )
        }
      />
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {approved.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
            <Package size={28} strokeWidth={1.5} className="text-[var(--text-muted)]" />
            <p className="text-[14px] text-[#111111]">No approved items yet</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {approved.map((item) => {
              const isSel = selected.has(item.id);
              return (
                <div
                  key={item.id}
                  className={[
                    "flex flex-col rounded-[6px] border bg-white p-5 transition-colors",
                    isSel ? "border-black" : "border-[var(--border)]",
                  ].join(" ")}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-[15px] text-[#111111]">
                        {item.name}
                      </div>
                      <div className="mt-1 text-[12px] text-[var(--muted-foreground)]">
                        <span className="font-mono">{item.code}</span> · {item.category}
                      </div>
                    </div>
                    <Checkbox
                      checked={isSel}
                      onCheckedChange={() => toggle(item.id)}
                      className="mt-0.5 shrink-0 rounded-[4px] border-[var(--border-strong)] data-[state=checked]:border-black data-[state=checked]:bg-black"
                      aria-label={`Select ${item.name}`}
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <StatusBadge status={item.status} size="sm" filled />
                    <span className="text-[12px] text-[var(--muted-foreground)]">
                      Qty <span className="tabular-nums text-[#111111]">{item.quantity}</span>
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setActive(item)}
                    className="mt-4 h-9 w-full gap-2 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]"
                  >
                    <QrCode size={16} strokeWidth={1.75} />
                    View / Print QR
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={!!active} onOpenChange={(o) => !o && setActive(null)}>
        <DialogContent className="max-w-[340px] rounded-[6px]">
          <DialogHeader>
            <DialogTitle className="text-[16px] font-semibold">
              {active?.name}
            </DialogTitle>
          </DialogHeader>
          {active && (
            <div className="flex flex-col items-center">
              <div className="rounded-[6px] border border-[var(--border)] p-3">
                <QRCode value={active.code} size={180} />
              </div>
              <div className="mt-3 font-mono text-[14px] text-[#111111]">
                {active.code}
              </div>
              <div className="text-[12px] text-[var(--muted-foreground)]">
                {active.category} · {active.location}
              </div>
              <div className="mt-5 flex w-full gap-3">
                <Button
                  onClick={() => window.print()}
                  className="h-10 flex-1 gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222]"
                >
                  <Printer size={16} strokeWidth={1.75} />
                  Print
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setActive(null)}
                  className="h-10 flex-1 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]"
                >
                  Close
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
