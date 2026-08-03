import { useEffect, useState } from "react";
import { Circle, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "./PageHeader";
import { UsersRolesSkeleton } from "./PageSkeletons";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { ROLE_LABELS, normalizeRoleForUi, type ParishUser, type Role, type UserStatus } from "./data";
import { createParishUser, mapUserRow, updateParishUser } from "../lib/api";

const STATUS_LABEL: Record<UserStatus, string> = {
  active: "Active",
  pending: "Pending",
  disabled: "Disabled",
};

function StatusPill({ status }: { status: UserStatus }) {
  const filled = status === "active";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-black px-2 py-0.5 text-[12px] text-[#111111]">
      <Circle
        size={8}
        className={filled ? "fill-black text-black" : "text-[#111111]"}
      />
      {STATUS_LABEL[status]}
    </span>
  );
}

const EMPTY_NEW = { name: "", email: "", role: "user" as Role };

interface UsersRolesProps {
  users: ParishUser[];
  loading?: boolean;
  token: string;
  onUserCreated?: (user: ParishUser) => void;
}

export function UsersRoles({ users: initialUsers, loading = false, token, onUserCreated }: UsersRolesProps) {
  const [users, setUsers] = useState<ParishUser[]>(initialUsers);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ ...EMPTY_NEW, username: "", password: "", confirmPassword: "" });
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setUsers(initialUsers);
  }, [initialUsers]);

  if (loading && users.length === 0) {
    return <UsersRolesSkeleton />;
  }

  const changeRole = async (id: string, role: Role) => {
    const previousUser = users.find((u) => u.id === id);
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)));

    try {
      const updated = await updateParishUser(token, id, { role });
      setUsers((prev) => prev.map((u) => (u.id === id ? mapUserRow(updated) : u)));
      toast.success("Role updated.");
    } catch (error) {
      if (previousUser) {
        setUsers((prev) => prev.map((u) => (u.id === id ? previousUser : u)));
      }
      toast.error(error instanceof Error ? error.message : "Could not update the role.");
    }
  };

  const changeStatus = (id: string, status: UserStatus) =>
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, status } : u)));

  const createAccount = async () => {
    if (creating) return;
    const name = draft.name.trim();
    const username = draft.username.trim();
    const email = draft.email.trim();
    const password = draft.password.trim();
    if (!name || !username || !email || !password) {
      toast.error("Name, username, email, and password are required.");
      return;
    }
    if (password !== draft.confirmPassword.trim()) {
      toast.error("Passwords do not match.");
      return;
    }
    if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
      toast.error("An account with that email already exists.");
      return;
    }
    try {
      setCreating(true);
      const backendRole = draft.role === "user" ? "contributor" : draft.role;
      const created = await createParishUser(token, {
        full_name: name,
        username,
        email,
        role: backendRole,
        password,
        confirm_password: draft.confirmPassword,
      });
      const createdUser = mapUserRow(created);
      const next = [...users, createdUser];
      setUsers(next);
      onUserCreated?.(createdUser);
      toast.success(`Account created for ${name}.`);
      setDraft({ ...EMPTY_NEW, username: "", password: "", confirmPassword: "" });
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the account.");
    } finally {
      setCreating(false);
    }
  };

  const fieldCls =
    "h-10 rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0";

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Users & Roles"
        subtitle={`${users.length} parish members`}
        action={
          <Button
            onClick={() => setOpen(true)}
            className="h-8 gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222]"
          >
            <UserPlus size={16} strokeWidth={1.75} />
            Create Account
          </Button>
        }
      />
      <div className="flex-1 overflow-x-auto overflow-y-auto p-4 sm:p-6">
        <div className="min-w-[640px] overflow-hidden rounded-[6px] border border-[var(--border)] bg-white">
          <div className="grid grid-cols-[1.4fr_1.6fr_1fr_1fr] gap-4 border-b border-[var(--border)] px-5 py-2.5">
            <span className="eyebrow">Name</span>
            <span className="eyebrow">Email</span>
            <span className="eyebrow">Role</span>
            <span className="eyebrow">Status</span>
          </div>
          {users.map((u, idx) => (
            <div
              key={u.id}
              className={[
                "grid grid-cols-[1.4fr_1.6fr_1fr_1fr] items-center gap-4 px-5 py-3",
                idx !== users.length - 1 ? "border-b border-[var(--border)]" : "",
              ].join(" ")}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white text-[12px] font-medium text-[#111111]">
                  {u.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                </div>
                <span className="truncate text-[14px] text-[#111111]">{u.name}</span>
              </div>
              <span className="truncate text-[13px] text-[var(--muted-foreground)]">
                {u.email}
              </span>
              <Select value={normalizeRoleForUi(u.role)} onValueChange={(v) => { void changeRole(u.id, v as Role); }}>
                <SelectTrigger className="h-9 w-[150px] rounded-[6px] border-[var(--border)] focus:ring-0 focus-visible:border-black">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={u.status}
                onValueChange={(v) => changeStatus(u.id, v as UserStatus)}
              >
                <SelectTrigger className="h-9 w-[140px] rounded-[6px] border-transparent px-1 shadow-none hover:border-[var(--border)] focus:ring-0 focus-visible:border-black">
                  <StatusPill status={u.status} />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(STATUS_LABEL) as UserStatus[]).map((s) => (
                    <SelectItem key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[420px] rounded-[6px]">
          <DialogHeader>
            <DialogTitle className="text-[16px] font-semibold">
              Create Account
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="eyebrow mb-1.5 block">Full Name</label>
              <Input
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder="e.g. Anna Ferrari"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="eyebrow mb-1.5 block">Email</label>
              <Input
                type="email"
                value={draft.email}
                onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
                placeholder="name@parish.org"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="eyebrow mb-1.5 block">Username</label>
              <Input
                value={draft.username}
                onChange={(e) => setDraft((d) => ({ ...d, username: e.target.value }))}
                placeholder="SOCCOM"
                className={fieldCls}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="eyebrow mb-1.5 block">Password</label>
                <Input
                  type="password"
                  value={draft.password}
                  onChange={(e) => setDraft((d) => ({ ...d, password: e.target.value }))}
                  placeholder="Create a password"
                  className={fieldCls}
                />
              </div>
              <div>
                <label className="eyebrow mb-1.5 block">Confirm Password</label>
                <Input
                  type="password"
                  value={draft.confirmPassword}
                  onChange={(e) => setDraft((d) => ({ ...d, confirmPassword: e.target.value }))}
                  placeholder="Re-enter password"
                  className={fieldCls}
                />
              </div>
            </div>
            <div>
              <label className="eyebrow mb-1.5 block">Role</label>
              <Select
                value={draft.role}
                onValueChange={(v) => setDraft((d) => ({ ...d, role: v as Role }))}
              >
                <SelectTrigger className={`${fieldCls} w-full`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-[12px] text-[var(--muted-foreground)]">
              New accounts start as <span className="text-[#111111]">Pending</span> until
              the member signs in for the first time.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              className="h-10 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]"
            >
              Cancel
            </Button>
            <Button
              onClick={createAccount}
              disabled={creating}
              className="h-10 rounded-[6px] bg-black text-white hover:bg-[#222222]"
            >
              {creating ? "Creating..." : "Create Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
