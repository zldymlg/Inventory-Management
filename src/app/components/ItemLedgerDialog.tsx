import { useEffect, useState } from "react";
import { Download, History, Package } from "lucide-react";
import { toast } from "sonner";
import { exportToPDF } from "./ExportToPDF";
import { QRCode } from "./QRCode";
import { StatusBadge } from "./StatusBadge";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import type { InventoryItem } from "./data";
import type { LedgerRow } from "../lib/api";
import { fetchItemLedgerRows } from "../lib/api";
import { buildItemQrScanUrl } from "../lib/api";

interface ItemLedgerDialogProps {
  token: string;
  item: InventoryItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ItemLedgerDialog({ token, item, open, onOpenChange }: ItemLedgerDialogProps) {
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !item) return;
    let cancelled = false;
    setLoading(true);
    fetchItemLedgerRows(token, item.id)
      .then((result) => {
        if (!cancelled) setRows(result);
      })
      .catch(() => {
        if (!cancelled) toast.error("Could not load item history.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [item, open, token]);

  const download = async () => {
    if (!item) return;
    try {
      await exportToPDF({
        fileName: `ledger-${item.code}.pdf`,
        title: "Parish Item Ledger",
        subtitle: item.name,
        filters: [`Item: ${item.name}`, `Code: ${item.code}`],
        columns: [
          { header: "Date/Time", value: (row) => new Date(row.created_at).toLocaleString() },
          { header: "Action", value: (row) => row.action_type },
          { header: "Performed By", value: (row) => row.performer_name || "System" },
          { header: "Notes", value: (row) => row.notes || "" },
        ],
        rows,
      });
      toast.success("PDF generated.");
    } catch {
      toast.error("Could not generate PDF.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl rounded-[6px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[16px] font-semibold">
            <History size={18} strokeWidth={1.75} />
            {item?.name || "Item Ledger"}
          </DialogTitle>
        </DialogHeader>

        {item && (
          <Tabs defaultValue="history" className="gap-4">
            <div className="flex items-center justify-between gap-3">
              <TabsList className="w-fit rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-1">
                <TabsTrigger value="history" className="rounded-[4px]">History</TabsTrigger>
                <TabsTrigger value="overview" className="rounded-[4px]">Overview</TabsTrigger>
              </TabsList>
              <Button
                onClick={download}
                className="h-9 gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222]"
              >
                <Download size={16} strokeWidth={1.75} />
                Download PDF
              </Button>
            </div>

            <TabsContent value="overview" className="space-y-4">
              <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
                <div className="overflow-hidden rounded-[8px] border border-[var(--border)] bg-white">
                  {item.photoUrl || item.photoDataUrl ? (
                    <img
                      src={item.photoUrl || item.photoDataUrl}
                      alt={item.name}
                      className="h-56 w-full object-cover"
                    />
                  ) : (
                    <div className="grid h-56 place-items-center bg-[var(--accent)] text-[13px] text-[var(--muted-foreground)]">
                      No image attached
                    </div>
                  )}
                </div>
                <div className="rounded-[8px] border border-[var(--border)] bg-white p-4">
                  <div className="rounded-[8px] border border-[var(--border)] bg-[var(--accent)]/60 p-3">
                    <div className="rounded-[8px] border border-white/70 bg-white p-3">
                      <QRCode value={buildItemQrScanUrl(item.code)} size={180} />
                    </div>
                    <div className="mt-3 text-center font-mono text-[13px] text-[#111111]">
                      {item.code}
                    </div>
                  </div>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Info label="Item" value={item.name} />
                <Info label="Code" value={item.code} mono />
                <Info label="Category" value={item.category} />
                <Info label="Location" value={item.location} />
                <Info label="Status" value={<StatusBadge status={item.status} size="sm" />} />
                <Info label="Submitted by" value={item.submittedBy} />
              </div>
              {item.description && <p className="text-[13px] text-[var(--muted-foreground)]">{item.description}</p>}
            </TabsContent>

            <TabsContent value="history">
              {loading ? (
                <div className="py-8 text-center text-[13px] text-[var(--muted-foreground)]">Loading history…</div>
              ) : rows.length === 0 ? (
                <div className="py-8 text-center text-[13px] text-[var(--muted-foreground)]">No ledger entries yet.</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date/Time</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Performed By</TableHead>
                      <TableHead>Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.ledger_id}>
                        <TableCell>{new Date(row.created_at).toLocaleString()}</TableCell>
                        <TableCell className="capitalize">{row.action_type.replace(/_/g, " ")}</TableCell>
                        <TableCell>{row.performer_name || "System"}</TableCell>
                        <TableCell>{row.notes || "-"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Info({ label, value, mono = false }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="rounded-[6px] border border-[var(--border)] bg-white p-3">
      <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted-foreground)]">{label}</div>
      <div className={mono ? "mt-1 font-mono text-[13px]" : "mt-1 text-[13px]"}>{value}</div>
    </div>
  );
}