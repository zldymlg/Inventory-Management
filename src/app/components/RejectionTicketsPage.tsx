import { useEffect, useMemo, useState } from "react";
import { Edit3, History, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "./PageHeader";
import { RejectionTicketsSkeleton } from "./PageSkeletons";
import { ItemLedgerDialog } from "./ItemLedgerDialog";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "./ui/alert-dialog";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Textarea } from "./ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { type InventoryItem, type ParishUser, type Role } from "./data";
import { deleteRejectionTicket, fetchRejectionTickets, loadCachedJSON, saveCachedJSON, STORAGE_KEYS, updateRejectionTicket, type RejectionTicketRow } from "../lib/api";

const ALL_VALUE = "__all__";

interface RejectionTicketsPageProps {
  token: string;
  role: Role;
  userName: string;
  items: InventoryItem[];
  users: ParishUser[];
}

export function RejectionTicketsPage({ token, role, userName, items, users }: RejectionTicketsPageProps) {
  const [tickets, setTickets] = useState<RejectionTicketRow[]>(() => loadCachedJSON<RejectionTicketRow[]>(STORAGE_KEYS.tickets) || []);
  const [loading, setLoading] = useState(tickets.length === 0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [contributor, setContributor] = useState("");
  const [category, setCategory] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [editing, setEditing] = useState<RejectionTicketRow | null>(null);
  const [editReason, setEditReason] = useState("");
  const [editStatus, setEditStatus] = useState<RejectionTicketRow["status"]>("open");
  const [historyItem, setHistoryItem] = useState<InventoryItem | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [removeTicket, setRemoveTicket] = useState<RejectionTicketRow | null>(null);

  const isAdminOrApprover = role === "admin" || role === "approver";
  const isContributor = role === "user";
  const filteredUsers = useMemo(() => users.filter((u) => u.role !== "admin" || role === "admin"), [role, users]);

  useEffect(() => {
    let cancelled = false;
    if (tickets.length === 0) setLoading(true);
    fetchRejectionTickets(token, { search, status, contributor, category, startDate, endDate })
      .then((rows) => {
        if (cancelled) return;
        setTickets(rows);
        if (!search && !status && !contributor && !category && !startDate && !endDate) {
          saveCachedJSON(STORAGE_KEYS.tickets, rows);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Failed to load rejection tickets", error);
          toast.error(error instanceof Error ? error.message : "Could not load rejection tickets.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [category, contributor, endDate, search, startDate, status, tickets.length, token]);

  const openEdit = (ticket: RejectionTicketRow) => {
    setEditing(ticket);
    setEditReason(ticket.reason);
    setEditStatus(isContributor ? "resubmitted" : ticket.status);
  };

  const saveEdit = async (decision?: string) => {
    if (!editing) return;
    try {
      const nextStatus = isContributor && !decision ? "resubmitted" : editStatus;
      await updateRejectionTicket(token, String(editing.ticket_id), {
        reason: editReason,
        status: nextStatus,
        decision,
      });
      toast.success("Ticket updated.");
      setEditing(null);
      const rows = await fetchRejectionTickets(token, { search, status, contributor, category, startDate, endDate });
      setTickets(rows);
    } catch {
      toast.error("Could not save ticket changes.");
    }
  };

  const confirmRemove = async () => {
    if (!removeTicket) return;
    try {
      await deleteRejectionTicket(token, String(removeTicket.ticket_id));
      toast.success("Ticket removed.");
      setRemoveTicket(null);
      const rows = await fetchRejectionTickets(token, { search, status, contributor, category, startDate, endDate });
      setTickets(rows);
    } catch {
      toast.error("Could not remove ticket.");
    }
  };

  const openHistory = (ticket: RejectionTicketRow) => {
    const item = items.find((row) => row.id === String(ticket.item_id));
    if (!item) return;
    setHistoryItem(item);
    setHistoryOpen(true);
  };

  if (loading && tickets.length === 0) {
    return <RejectionTicketsSkeleton admin={isAdminOrApprover} />;
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Rejection Tickets"
        subtitle={isAdminOrApprover ? "System-wide ticket queue" : "Your rejected items"}
      />

      {isAdminOrApprover && (
        <div className="border-b border-[var(--border)] bg-white px-4 py-4 sm:px-6">
          <div className="grid gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className="h-10 rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0 xl:col-span-2" />
            <Select value={status || ALL_VALUE} onValueChange={(value) => setStatus(value === ALL_VALUE ? "" : value)}>
              <SelectTrigger className="h-10 rounded-[6px] border-[var(--border)] focus:ring-0"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>All statuses</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="resubmitted">Resubmitted</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
              </SelectContent>
            </Select>
            <Select value={contributor || ALL_VALUE} onValueChange={(value) => setContributor(value === ALL_VALUE ? "" : value)}>
              <SelectTrigger className="h-10 rounded-[6px] border-[var(--border)] focus:ring-0"><SelectValue placeholder="Contributor" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>All contributors</SelectItem>
                {filteredUsers.map((u) => (
                  <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={category || ALL_VALUE} onValueChange={(value) => setCategory(value === ALL_VALUE ? "" : value)}>
              <SelectTrigger className="h-10 rounded-[6px] border-[var(--border)] focus:ring-0"><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>All categories</SelectItem>
                {[...new Set(items.map((item) => item.category))].map((value) => (
                  <SelectItem key={value} value={value}>{value}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-10 rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0" />
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-10 rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0" />
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="overflow-hidden rounded-[6px] border border-[var(--border)] bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Rejected By</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tickets.map((ticket) => (
                <TableRow key={ticket.ticket_id}>
                  <TableCell>
                    <div>
                      <div className="text-[14px] text-[#111111]">{ticket.item_name || `Item #${ticket.item_id}`}</div>
                      <div className="text-[12px] text-[var(--muted-foreground)]">{ticket.category || "Uncategorized"}</div>
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[280px] truncate">{ticket.reason}</TableCell>
                  <TableCell>{ticket.rejected_by_name || "System"}</TableCell>
                  <TableCell>{new Date(ticket.created_at).toLocaleString()}</TableCell>
                  <TableCell className="capitalize">{ticket.status}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" onClick={() => openHistory(ticket)} className="h-8 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]">
                        <History size={16} strokeWidth={1.75} className="mr-2" />
                        History
                      </Button>
                      <Button variant="outline" onClick={() => openEdit(ticket)} className="h-8 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]">
                        <Edit3 size={16} strokeWidth={1.75} className="mr-2" />
                        {isContributor ? "Edit & Resubmit" : "Edit"}
                      </Button>
                      {isAdminOrApprover && (
                        <Button variant="outline" onClick={() => setRemoveTicket(ticket)} className="h-8 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]">
                          <Trash2 size={16} strokeWidth={1.75} className="mr-2" />
                          Remove Ticket
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-[520px] rounded-[6px]">
          <DialogHeader>
            <DialogTitle className="text-[16px] font-semibold">
              {isContributor ? "Edit & Resubmit Ticket" : "Edit Rejection Ticket"}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div>
                <label className="eyebrow mb-1.5 block">Reason</label>
                <Textarea value={editReason} onChange={(e) => setEditReason(e.target.value)} rows={4} className="rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0" />
              </div>
              {isAdminOrApprover && (
                <div>
                  <label className="eyebrow mb-1.5 block">Status</label>
                  <Select value={editStatus} onValueChange={(value) => setEditStatus(value as RejectionTicketRow["status"])}>
                    <SelectTrigger className="h-10 rounded-[6px] border-[var(--border)] focus:ring-0"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open">Open</SelectItem>
                      <SelectItem value="resubmitted">Resubmitted</SelectItem>
                      <SelectItem value="resolved">Resolved</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} className="h-10 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]">Cancel</Button>
            {isContributor ? (
              <Button onClick={() => void saveEdit()} className="h-10 rounded-[6px] bg-black text-white hover:bg-[#222222]">Resubmit</Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => void saveEdit("approve")} className="h-10 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]">Approve Instead</Button>
                <Button onClick={() => void saveEdit()} className="h-10 rounded-[6px] bg-black text-white hover:bg-[#222222]">Save Changes</Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removeTicket} onOpenChange={(open) => !open && setRemoveTicket(null)}>
        <AlertDialogContent className="rounded-[6px]">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Ticket</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove this rejection ticket? This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-[6px]">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmRemove()} className="rounded-[6px] bg-black text-white hover:bg-[#222222]">Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ItemLedgerDialog token={token} item={historyItem} open={historyOpen} onOpenChange={setHistoryOpen} />
    </div>
  );
}