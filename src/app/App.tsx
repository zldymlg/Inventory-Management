import { useState } from "react";
import { Menu, Boxes } from "lucide-react";
import { Toaster } from "./components/ui/sonner";
import { Login } from "./components/Login";
import { Sidebar, type PageKey } from "./components/Sidebar";
import { Dashboard } from "./components/Dashboard";
import { DataEntryForm } from "./components/DataEntryForm";
import { ApprovalQueue } from "./components/ApprovalQueue";
import { InventoryGrid } from "./components/InventoryGrid";
import { Analytics } from "./components/Analytics";
import { UsersRoles } from "./components/UsersRoles";
import {
  INITIAL_ITEMS,
  type InventoryItem,
  type ItemStatus,
  type Role,
} from "./components/data";

const ROLE_NAMES: Record<Role, string> = {
  admin: "Father Daniel Cruz",
  approver: "Maria Alvarez",
  user: "Joseph Okoye",
};

export default function App() {
  const [role, setRole] = useState<Role | null>(null);
  const [page, setPage] = useState<PageKey>("dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [items, setItems] = useState<InventoryItem[]>(INITIAL_ITEMS);

  const login = (r: Role) => {
    setRole(r);
    setPage("dashboard");
  };

  const addItem = (item: Omit<InventoryItem, "id">) =>
    setItems((prev) => [{ ...item, id: `itm-${Date.now()}` }, ...prev]);

  const decide = (id: string, status: ItemStatus, notes: string) =>
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, status, notes } : i)),
    );

  if (!role) {
    return (
      <>
        <Login onLogin={login} />
        <Toaster position="bottom-right" />
      </>
    );
  }

  const userName = ROLE_NAMES[role];

  const renderPage = () => {
    switch (page) {
      case "entry":
        return <DataEntryForm onSubmit={addItem} />;
      case "approvals":
        return <ApprovalQueue items={items} onDecision={decide} />;
      case "inventory":
        return <InventoryGrid items={items} />;
      case "analytics":
        return <Analytics items={items} />;
      case "users":
        return <UsersRoles />;
      case "dashboard":
      default:
        return (
          <Dashboard
            role={role}
            userName={userName}
            items={items}
            onNavigate={setPage}
          />
        );
    }
  };

  const navigate = (p: PageKey) => {
    setPage(p);
    setMobileOpen(false);
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white text-[#111111]">
      {/* Desktop sidebar */}
      <div className="hidden lg:block">
        <Sidebar
          role={role}
          userName={userName}
          current={page}
          onNavigate={navigate}
          collapsed={collapsed}
          onToggle={() => setCollapsed((c) => !c)}
          onSignOut={() => setRole(null)}
        />
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="absolute left-0 top-0">
            <Sidebar
              role={role}
              userName={userName}
              current={page}
              onNavigate={navigate}
              collapsed={false}
              onToggle={() => {}}
              onSignOut={() => setRole(null)}
              mobile
              onClose={() => setMobileOpen(false)}
            />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile top bar */}
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--border)] bg-white px-4 lg:hidden">
          <button
            onClick={() => setMobileOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#111111] hover:bg-[var(--accent)]"
            aria-label="Open menu"
          >
            <Menu size={20} strokeWidth={1.75} />
          </button>
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-black">
              <Boxes size={14} strokeWidth={1.75} className="text-white" />
            </div>
            <span className="text-[14px] font-semibold">Parish Inventory</span>
          </div>
        </div>

        <main className="min-h-0 flex-1 overflow-hidden">{renderPage()}</main>
      </div>
      <Toaster position="bottom-right" />
    </div>
  );
}
