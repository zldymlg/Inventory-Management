import { useEffect, useMemo, useState } from "react";
import { Download, History, Search } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "./PageHeader";
import { LedgerPageSkeleton } from "./PageSkeletons";
import { ItemLedgerDialog } from "./ItemLedgerDialog";
import { StatusBadge } from "./StatusBadge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { exportToPDF } from "./ExportToPDF";
import { type InventoryItem, type ParishUser, type Role } from "./data";
import { fetchLedgerRows, loadCachedJSON, saveCachedJSON, STORAGE_KEYS, type LedgerRow } from "../lib/api";

const ACTION_TYPES = [
  "created",
  "approved",
  "rejected",
  "updated",
  "moved",
  "disposed",
  "image_added",
  "qr_reprinted",
  "ticket_removed",
];

interface LedgerPageProps {
  token: string;
  role: Role;
  userName: string;
  items: InventoryItem[];
  users: ParishUser[];
}

export function LedgerPage({ token, role, userName, items, users }: LedgerPageProps) {
  const [view, setView] = useState<"table" | "timeline">("table");
  const [rows, setRows] = useState<LedgerRow[]>(() => loadCachedJSON<LedgerRow[]>(STORAGE_KEYS.ledger) || []);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(rows.length === 0);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [search, setSearch] = useState("");
  const [actionType, setActionType] = useState("");
  const [itemId, setItemId] = useState("");
  const [userId, setUserId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [selectedItemOpen, setSelectedItemOpen] = useState(false);

  const isAdmin = role === "admin";
  const ownedItems = useMemo(
    () => items.filter((item) => item.submittedBy.toLowerCase() === userName.toLowerCase()),
    [items, userName],
  );

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    if (rows.length === 0) setLoading(true);

    fetchLedgerRows(token, { page, limit, search, actionType, itemId, userId, startDate, endDate })
      .then((result) => {
        if (cancelled) return;
        setRows(result.rows);
        setTotal(result.total);
        if (!search && !actionType && !itemId && !userId && !startDate && !endDate && page === 1) {
          saveCachedJSON(STORAGE_KEYS.ledger, result.rows);
        }
      })
      .catch(() => {
        if (!cancelled) toast.error("Could not load ledger records.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [actionType, endDate, isAdmin, itemId, limit, page, search, startDate, token, userId, rows.length]);

  const openItem = (row: LedgerRow) => {
    const found = items.find((item) => item.id === String(row.item_id));
    if (!found) return;
    setSelectedItem(found);
    setSelectedItemOpen(true);
  };

  const download = async () => {
    try {
      const downloadRows: LedgerRow[] = isAdmin
        ? rows
        : ownedItems.map((item, index) => ({
            ledger_id: Number(item.id.replace(/\D/g, "")) || index + 1,
            created_at: item.submittedAt,
            item_name: item.name,
            item_id: Number(item.id.replace(/\D/g, "")) || 0,
            action_type: "created",
          performed_by: null,
            performer_name: item.submittedBy,
            previous_value: "",
            new_value: item.description || "",
            item_status: item.status,
            notes: item.description || "",
          }));

      await exportToPDF({
        fileName: isAdmin ? "global-ledger.pdf" : "my-ledger.pdf",
        title: isAdmin ? "Parish Global Ledger" : "Parish Ledger",
        subtitle: isAdmin ? "Global inventory activity" : `${userName}'s inventory items`,
        filters: [
          search ? `Search: ${search}` : "",
          actionType ? `Action: ${actionType}` : "",
          itemId ? `Item: ${itemId}` : "",
          userId ? `User: ${userId}` : "",
          startDate ? `From: ${startDate}` : "",
          endDate ? `To: ${endDate}` : "",
        ].filter(Boolean),
        columns: [
          { header: "Date/Time", value: (row) => new Date(row.created_at).toLocaleString() },
          { header: "Item", value: (row) => row.item_name || `Item #${row.item_id}` },
          { header: "Action", value: (row) => row.action_type.replace(/_/g, " ") },
          { header: "Performed By", value: (row) => row.performer_name || "System" },
          { header: "Notes", value: (row) => row.notes || "" },
        ],
        rows: downloadRows,
      });
      toast.success("PDF generated.");
    } catch {
      toast.error("Could not generate PDF.");
    }
  };

  if (isAdmin && loading && rows.length === 0) {
    return <LedgerPageSkeleton admin />;
  }

  if (!isAdmin) {
    return (
      <div className="flex h-full flex-col">
        <PageHeader
          title="Ledger"
          subtitle="Open one of your items to view its audit trail"
          action={
            <Button onClick={download} className="h-8 gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222]">
              <Download size={16} strokeWidth={1.75} />
              Download PDF
            </Button>
          }
        />
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="rounded-[6px] border border-[var(--border)] bg-white">
            <div className="border-b border-[var(--border)] px-5 py-3">
              <h2 className="text-[14px] font-semibold text-[#111111]">Your items</h2>
              <p className="text-[12px] text-[var(--muted-foreground)]">Select an item to inspect its full history.</p>
            </div>
            {ownedItems.length === 0 ? (
              <div className="p-6 text-[13px] text-[var(--muted-foreground)]">No items found for your account.</div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {ownedItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-4 px-5 py-3">
                    <div>
                      <div className="text-[14px] text-[#111111]">{item.name}</div>
                      <div className="text-[12px] text-[var(--muted-foreground)] font-mono">{item.code}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={item.status} size="sm" />
                      <Button
                        variant="outline"
                        onClick={() => {
                          setSelectedItem(item);
                          setSelectedItemOpen(true);
                        }}
                        className="h-8 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]"
                      >
                        <History size={16} strokeWidth={1.75} className="mr-2" />
                        View history
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <ItemLedgerDialog token={token} item={selectedItem} open={selectedItemOpen} onOpenChange={setSelectedItemOpen} />
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Ledger"
        subtitle="Global audit trail for inventory activity"
        action={
          <Button onClick={download} className="h-8 gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222]">
            <Download size={16} strokeWidth={1.75} />
            Download PDF
          </Button>
        }
      />

      <div className="border-b border-[var(--border)] bg-white px-4 py-4 sm:px-6">
        <div className="grid gap-3 lg:grid-cols-3 xl:grid-cols-6">
          <div className="relative xl:col-span-2">
            <Search size={16} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search item, user, or notes" className="h-10 rounded-[6px] border-[var(--border)] pl-9 focus-visible:border-black focus-visible:ring-0" />
          </div>
          <Select value={actionType} onValueChange={setActionType}>
            <SelectTrigger className="h-10 rounded-[6px] border-[var(--border)] focus:ring-0">
              <SelectValue placeholder="Action" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All actions</SelectItem>
              {ACTION_TYPES.map((action) => (
                <SelectItem key={action} value={action}>{action.replace(/_/g, " ")}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={itemId} onValueChange={setItemId}>
            <SelectTrigger className="h-10 rounded-[6px] border-[var(--border)] focus:ring-0">
              <SelectValue placeholder="Item" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All items</SelectItem>
              {items.map((item) => (
                <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={userId} onValueChange={setUserId}>
            <SelectTrigger className="h-10 rounded-[6px] border-[var(--border)] focus:ring-0">
              <SelectValue placeholder="User" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All users</SelectItem>
              {users.map((user) => (
                <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-10 rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0" />
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-10 rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0" />
        </div>
      </div>

      <div className="flex-1 overflow-hidden p-4 sm:p-6">
        <Tabs value={view} onValueChange={(value) => setView(value as "table" | "timeline")} className="h-full gap-4">
          <TabsList className="w-fit rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-1">
            <TabsTrigger value="table" className="rounded-[4px]">Table</TabsTrigger>
            <TabsTrigger value="timeline" className="rounded-[4px]">Timeline</TabsTrigger>
          </TabsList>

          <TabsContent value="table" className="h-full">
            <div className="h-full overflow-hidden rounded-[6px] border border-[var(--border)] bg-white">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date/Time</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Performed By</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.ledger_id} className="cursor-pointer" onClick={() => openItem(row)}>
                      <TableCell>{new Date(row.created_at).toLocaleString()}</TableCell>
                      <TableCell>{row.item_name || `Item #${row.item_id}`}</TableCell>
                      <TableCell className="capitalize">{row.action_type.replace(/_/g, " ")}</TableCell>
                      <TableCell>{row.performer_name || "System"}</TableCell>
                      <TableCell className="max-w-[260px] truncate">{row.notes || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex items-center justify-between border-t border-[var(--border)] px-4 py-3 text-[13px] text-[var(--muted-foreground)]">
                <span>{total} record{total === 1 ? "" : "s"}</span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-8 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]">Prev</Button>
                  <span className="min-w-20 text-center">{page} / {totalPages}</span>
                  <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-8 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]">Next</Button>
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="timeline" className="h-full overflow-y-auto rounded-[6px] border border-[var(--border)] bg-white p-4">
            <div className="space-y-3">
              {rows.map((row) => (
                <button key={row.ledger_id} onClick={() => openItem(row)} className="flex w-full items-start gap-3 rounded-[6px] border border-[var(--border)] p-4 text-left hover:bg-[var(--accent)]/30">
                  <div className="mt-0.5 h-3 w-3 rounded-full bg-black" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-[#111111]">{row.item_name || `Item #${row.item_id}`}</span>
                      <StatusBadge status={row.item_status === "approved" ? "approved" : row.item_status === "rejected" ? "rejected" : "pending"} size="sm" />
                    </div>
                    <div className="mt-1 text-[12px] text-[var(--muted-foreground)]">
                      {new Date(row.created_at).toLocaleString()} · {row.action_type.replace(/_/g, " ")} · {row.performer_name || "System"}
                    </div>
                    <p className="mt-2 text-[13px] text-[#111111]">{row.notes || "No notes."}</p>
                  </div>
                </button>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <ItemLedgerDialog token={token} item={selectedItem} open={selectedItemOpen} onOpenChange={setSelectedItemOpen} />
    </div>
  );
}