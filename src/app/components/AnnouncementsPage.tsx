import { useEffect, useMemo, useState } from "react";
import { Edit3, Megaphone, Pin, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "./PageHeader";
import { AnnouncementsSkeleton } from "./PageSkeletons";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "./ui/alert-dialog";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { type Role } from "./data";
import { createAnnouncement, deleteAnnouncement, fetchAnnouncements, loadCachedJSON, saveCachedJSON, STORAGE_KEYS, updateAnnouncement, type AnnouncementRow } from "../lib/api";

interface AnnouncementsPageProps {
  token: string;
  role: Role;
}

export function AnnouncementsPage({ token, role }: AnnouncementsPageProps) {
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>(() => loadCachedJSON<AnnouncementRow[]>(STORAGE_KEYS.announcements) || []);
  const [loading, setLoading] = useState(announcements.length === 0);
  const [editing, setEditing] = useState<AnnouncementRow | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<AnnouncementRow | null>(null);

  const isAdmin = role === "admin";

  useEffect(() => {
    let cancelled = false;
    if (announcements.length === 0) setLoading(true);
    fetchAnnouncements(token)
      .then((rows) => {
        if (cancelled) return;
        setAnnouncements(rows);
        saveCachedJSON(STORAGE_KEYS.announcements, rows);
      })
      .catch(() => {
        if (!cancelled) toast.error("Could not load announcements.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [announcements.length, token]);

  const sorted = useMemo(
    () => [...announcements].sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || b.created_at.localeCompare(a.created_at)),
    [announcements],
  );

  const startCreate = () => {
    setEditing(null);
    setTitle("");
    setBody("");
    setIsPinned(false);
    setDialogOpen(true);
  };

  const startEdit = (announcement: AnnouncementRow) => {
    setEditing(announcement);
    setTitle(announcement.title);
    setBody(announcement.body);
    setIsPinned(announcement.is_pinned);
    setDialogOpen(true);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const payload = { title, body, is_pinned: isPinned };
      const saved = editing
        ? await updateAnnouncement(token, String(editing.announcement_id), payload)
        : await createAnnouncement(token, payload);
      const next = editing
        ? announcements.map((current) => (current.announcement_id === saved.announcement_id ? saved : current))
        : [saved, ...announcements];
      setAnnouncements(next);
      saveCachedJSON(STORAGE_KEYS.announcements, next);
      toast.success(editing ? "Announcement updated." : "Announcement posted.");
      setEditing(null);
      setTitle("");
      setBody("");
      setIsPinned(false);
      setDialogOpen(false);
    } catch {
      toast.error("Could not save announcement.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!removeTarget) return;
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteAnnouncement(token, String(removeTarget.announcement_id));
      const next = announcements.filter((current) => current.announcement_id !== removeTarget.announcement_id);
      setAnnouncements(next);
      saveCachedJSON(STORAGE_KEYS.announcements, next);
      toast.success("Announcement deleted.");
      setRemoveTarget(null);
    } catch {
      toast.error("Could not delete announcement.");
    } finally {
      setDeleting(false);
    }
  };

  if (loading && announcements.length === 0) {
    return <AnnouncementsSkeleton />;
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Announcements"
        subtitle="Parish notices and updates"
        action={
          isAdmin ? (
            <Button onClick={startCreate} className="h-8 gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222]">
              <Plus size={16} strokeWidth={1.75} />
              Add Announcement
            </Button>
          ) : null
        }
      />

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="grid gap-4">
          {sorted.map((announcement) => (
            <article key={announcement.announcement_id} className="rounded-[6px] border border-[var(--border)] bg-white p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[16px] font-semibold text-[#111111]">{announcement.title}</h2>
                    {announcement.is_pinned && (
                      <span className="inline-flex items-center gap-1 rounded-[4px] border border-black px-2 py-0.5 text-[11px] font-medium text-[#111111]"><Pin size={12} strokeWidth={1.75} /> Pinned</span>
                    )}
                  </div>
                  <div className="mt-1 text-[12px] text-[var(--muted-foreground)]">
                    Posted by {announcement.posted_by_name || "Admin"} · {new Date(announcement.created_at).toLocaleString()}
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={() => startEdit(announcement)} className="h-8 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]">
                      <Edit3 size={16} strokeWidth={1.75} className="mr-2" />
                      Edit
                    </Button>
                    <Button variant="outline" onClick={() => setRemoveTarget(announcement)} className="h-8 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]">
                      <Trash2 size={16} strokeWidth={1.75} className="mr-2" />
                      Delete
                    </Button>
                  </div>
                )}
              </div>
              <p className="mt-4 whitespace-pre-wrap text-[13px] leading-relaxed text-[#111111]">
                {announcement.body}
              </p>
            </article>
          ))}
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) { setEditing(null); setTitle(""); setBody(""); setIsPinned(false); } }}>
        <DialogContent className="max-w-[560px] rounded-[6px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[16px] font-semibold">
              <Megaphone size={18} strokeWidth={1.75} />
              {editing ? "Edit Announcement" : "Add Announcement"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="eyebrow mb-1.5 block">Title</label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} className="h-10 rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0" />
            </div>
            <div>
              <label className="eyebrow mb-1.5 block">Body</label>
              <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} className="rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0" />
            </div>
            <label className="flex items-center gap-2 text-[13px] text-[#111111]">
              <input type="checkbox" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} className="h-4 w-4 rounded border-[var(--border-strong)]" />
              Pin this announcement
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setDialogOpen(false); setEditing(null); setTitle(""); setBody(""); setIsPinned(false); }} className="h-10 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]">Cancel</Button>
            <Button disabled={saving} onClick={() => void save()} className="h-10 rounded-[6px] bg-black text-white hover:bg-[#222222] disabled:opacity-60">{saving ? "Saving..." : editing ? "Save Changes" : "Post Announcement"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={removeTarget !== null} onOpenChange={(open) => !open && setRemoveTarget(null)}>
        <AlertDialogContent className="rounded-[6px]">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Announcement</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this announcement? This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-[6px]">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void remove()} className="rounded-[6px] bg-black text-white hover:bg-[#222222]">{deleting ? "Deleting..." : "Delete"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}