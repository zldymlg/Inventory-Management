import { useEffect, useMemo, useState } from "react";
import { QrCode, Printer, Package, Download, CheckSquare, Square, History, FileText, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "./PageHeader";
import { StatusBadge } from "./StatusBadge";
import { QRCode } from "./QRCode";
import { downloadItemSheetExport, downloadItemSheetPdf } from "../lib/itemSheet";
import { exportToPDF } from "./ExportToPDF";
import { InventoryGridSkeleton } from "./PageSkeletons";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "./ui/dialog";
import type { InventoryItem } from "./data";
import { ItemLedgerDialog } from "./ItemLedgerDialog";
import { buildItemQrScanUrl } from "../lib/api";

interface InventoryGridProps {
  token: string;
  items: InventoryItem[];
  loading?: boolean;
}

export function InventoryGrid({ token, items, loading = false }: InventoryGridProps) {
  const approved = useMemo(
    () => items.filter((i) => i.status === "approved"),
    [items],
  );
  const [active, setActive] = useState<InventoryItem | null>(null);
  const [ledgerItem, setLedgerItem] = useState<InventoryItem | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!active) return;
    const next = items.find((item) => item.id === active.id);
    if (next) setActive(next);
  }, [items, active]);

  const allSelected = approved.length > 0 && selected.size === approved.length;
  const selectedApproved = approved.filter((item) => selected.has(item.id));

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(approved.map((i) => i.id)));

  const downloadQrPdf = async () => {
    if (selectedApproved.length === 0) return;
    try {
      await downloadItemSheetExport(selectedApproved);
      toast.success(
        selectedApproved.length === 1
          ? "Downloaded the item PDF."
          : `Downloaded ${selectedApproved.length} item PDFs in a ZIP file.`,
      );
    } catch {
      toast.error("Could not generate the PDF. Please try again.");
    }
  };

  const downloadQrExcel = async () => {
    if (selectedApproved.length === 0) return;
    try {
      const { Workbook } = await import("exceljs");
      const workbook = new Workbook();
      const sheet = workbook.addWorksheet("QR Codes");
      sheet.columns = [
        { header: "Item Name", key: "name", width: 30 },
        { header: "Item Code", key: "code", width: 20 },
        { header: "Category", key: "category", width: 18 },
        { header: "Location", key: "location", width: 18 },
      ];
      selectedApproved.forEach((item) => {
        sheet.addRow({
          name: item.name,
          code: item.code,
          category: item.category,
          location: item.location,
        });
      });
      const buffer = await workbook.xlsx.writeBuffer();
      downloadBlob(buffer, `parish-qr-codes-${new Date().toISOString().slice(0, 10)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      toast.success(`Exported ${selectedApproved.length} QR code${selectedApproved.length === 1 ? "" : "s"} to Excel.`);
    } catch {
      toast.error("Could not generate the Excel file.");
    }
  };

  const downloadInventoryPdf = async () => {
    if (approved.length === 0) return;
    try {
      await exportToPDF({
        fileName: `inventory-${new Date().toISOString().slice(0, 10)}.pdf`,
        title: "Parish Inventory Export",
        subtitle: "Approved inventory items",
        filters: ["Status: Approved"],
        columns: [
          { header: "Item", value: (row) => row.name, width: 3 },
          { header: "Code", value: (row) => row.code, width: 2 },
          { header: "Category", value: (row) => row.category, width: 2 },
          { header: "Location", value: (row) => row.location, width: 2 },
          { header: "Qty", value: (row) => String(row.quantity), width: 1 },
        ],
        rows: approved,
      });
      toast.success("Inventory PDF downloaded.");
    } catch {
      toast.error("Could not generate the inventory PDF.");
    }
  };

  const downloadInventoryExcel = async () => {
    if (approved.length === 0) return;
    try {
      const { Workbook } = await import("exceljs");
      const workbook = new Workbook();
      const sheet = workbook.addWorksheet("Inventory");
      sheet.columns = [
        { header: "Item", key: "name", width: 30 },
        { header: "Code", key: "code", width: 20 },
        { header: "Category", key: "category", width: 18 },
        { header: "Location", key: "location", width: 18 },
        { header: "Qty", key: "quantity", width: 10 },
        { header: "Status", key: "status", width: 14 },
      ];
      approved.forEach((item) => {
        sheet.addRow({
          name: item.name,
          code: item.code,
          category: item.category,
          location: item.location,
          quantity: item.quantity,
          status: item.status,
        });
      });
      const buffer = await workbook.xlsx.writeBuffer();
      downloadBlob(buffer, `inventory-${new Date().toISOString().slice(0, 10)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      toast.success("Inventory Excel downloaded.");
    } catch {
      toast.error("Could not generate the inventory Excel file.");
    }
  };

  if (loading && approved.length === 0) {
    return <InventoryGridSkeleton />;
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Inventory & QR"
        subtitle={`${approved.length} catalogued item${approved.length === 1 ? "" : "s"}`}
        action={
          approved.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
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
                onClick={downloadQrPdf}
                disabled={selectedApproved.length === 0}
                className="h-8 gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222] disabled:bg-[var(--muted)] disabled:text-[var(--text-muted)]"
              >
                <Download size={16} strokeWidth={1.75} />
                {selectedApproved.length === 1 ? "Item PDF" : `Item ZIP (${selectedApproved.length})`}
              </Button>
              <Button
                onClick={downloadQrExcel}
                disabled={selectedApproved.length === 0}
                variant="outline"
                className="h-8 gap-2 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)] disabled:border-[var(--border)] disabled:text-[var(--text-muted)]"
              >
                <FileSpreadsheet size={16} strokeWidth={1.75} />
                QR Excel
              </Button>
              <Button
                onClick={downloadInventoryPdf}
                className="h-8 gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222]"
              >
                <FileText size={16} strokeWidth={1.75} />
                Inventory PDF
              </Button>
              <Button
                onClick={downloadInventoryExcel}
                variant="outline"
                className="h-8 gap-2 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]"
              >
                <FileSpreadsheet size={16} strokeWidth={1.75} />
                Inventory Excel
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
                    View
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={!!active} onOpenChange={(o) => !o && setActive(null)}>
        <DialogContent className="max-w-[380px] rounded-[10px] p-0">
          <DialogHeader className="border-b border-[var(--border)] px-5 py-4">
            <DialogTitle className="text-[16px] font-semibold text-[#111111]">
              {active?.name}
            </DialogTitle>
          </DialogHeader>
          {active && (
            <div className="px-5 pb-5">
              <div className="mt-4 overflow-hidden rounded-[12px] border border-[var(--border)] bg-white shadow-sm">
                {active.photoUrl || active.photoDataUrl ? (
                  <img
                    src={active.photoUrl || active.photoDataUrl}
                    alt={active.name}
                    className="h-48 w-full object-cover"
                  />
                ) : (
                  <div className="grid h-48 place-items-center bg-[var(--accent)] text-[12px] text-[var(--muted-foreground)]">
                    No image attached
                  </div>
                )}
              </div>

              <div className="mt-4 rounded-[12px] border border-[var(--border)] bg-[var(--accent)]/60 p-3">
                <div className="rounded-[8px] border border-white/70 bg-white p-3">
                  <QRCode value={buildItemQrScanUrl(active.code)} size={180} />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <StatusBadge status={active.status} size="sm" filled />
                <span className="rounded-full bg-black px-2.5 py-1 text-[11px] font-medium text-white">
                  Qty {active.quantity}
                </span>
              </div>

              <div className="mt-4 rounded-[8px] border border-[var(--border)] bg-white p-3">
                <div className="text-[11px] uppercase tracking-[0.24em] text-[var(--text-muted)]">
                  Reference
                </div>
                <div className="mt-1 font-mono text-[14px] text-[#111111]">{active.code}</div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {active.category ? (
                    <span className="rounded-full border border-[var(--border-strong)] px-2.5 py-1 text-[11px] text-[#111111]">
                      {active.category}
                    </span>
                  ) : null}
                  {active.location ? (
                    <span className="rounded-full border border-[var(--border-strong)] px-2.5 py-1 text-[11px] text-[#111111]">
                      {active.location}
                    </span>
                  ) : null}
                </div>
                {active.description ? (
                  <div className="mt-3 text-[12px] text-[var(--muted-foreground)]">
                    {active.description}
                  </div>
                ) : null}
                {active.notes ? (
                  <div className="mt-2 text-[12px] text-[var(--muted-foreground)]">
                    {active.notes}
                  </div>
                ) : null}
              </div>

              <div className="mt-4 flex w-full gap-3">
                <Button
                  onClick={() => downloadItemSheetPdf(active)}
                  className="h-10 flex-1 gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222]"
                >
                  <Printer size={16} strokeWidth={1.75} />
                  Download PDF
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setActive(null)}
                  className="h-10 flex-1 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]"
                >
                  Close
                </Button>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  setLedgerItem(active);
                  setActive(null);
                }}
                className="mt-3 h-10 w-full gap-2 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]"
              >
                <History size={16} strokeWidth={1.75} />
                View Ledger History
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ItemLedgerDialog token={token} item={ledgerItem} open={!!ledgerItem} onOpenChange={(open) => !open && setLedgerItem(null)} />
    </div>
  );
}

function downloadBlob(data: ArrayBuffer | Uint8Array | BlobPart, fileName: string, mimeType: string) {
  const blob = new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
