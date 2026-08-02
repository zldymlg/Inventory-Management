import { useEffect, useState } from "react";
import { Download, Menu, Boxes } from "lucide-react";
import { Toaster } from "./components/ui/sonner";
import { Login } from "./components/Login";
import { Sidebar, type PageKey } from "./components/Sidebar";
import { Dashboard } from "./components/Dashboard";
import { DashboardSkeleton } from "./components/PageSkeletons";
import { DataEntryForm } from "./components/DataEntryForm";
import { ApprovalQueue } from "./components/ApprovalQueue";
import { InventoryGrid } from "./components/InventoryGrid";
import { Analytics } from "./components/Analytics";
import { UsersRoles } from "./components/UsersRoles";
import { RejectionTicketsPage } from "./components/RejectionTicketsPage";
import { AnnouncementsPage } from "./components/AnnouncementsPage";
import { NotificationBell } from "./components/NotificationBell";
import { BrandMark } from "./components/BrandMark";
import { ROLE_LABELS, type InventoryItem, type ItemStatus, type ParishUser, type Role } from "./components/data";
import {
  AppSession,
  approveInventoryItem,
  clearCachedJSON,
  createInventoryItem,
  fetchInventoryItems,
  fetchParishUsers,
  loadCachedJSON,
  mapInventoryRow,
  rejectInventoryItem,
  uploadItemImage,
  saveCachedJSON,
  STORAGE_KEYS,
} from "./lib/api";
import { readFreshStoredSession } from "./lib/session";
import { hasSupabaseConfig } from "./lib/supabaseClient";

interface PwaInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
}

interface AppUser extends AppSession {}

export default function App() {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [page, setPage] = useState<PageKey>("dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<PwaInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [items, setItems] = useState<InventoryItem[]>(() => loadCachedJSON<InventoryItem[]>(STORAGE_KEYS.items) || []);
  const [users, setUsers] = useState<ParishUser[]>(() => loadCachedJSON<ParishUser[]>(STORAGE_KEYS.users) || []);
  const [itemsLoading, setItemsLoading] = useState(items.length === 0);
  const [usersLoading, setUsersLoading] = useState(users.length === 0);

  useEffect(() => {
    const cachedSession = readFreshStoredSession<AppUser>();
    if (cachedSession?.accessToken) {
      setUser(cachedSession);
      setAuthToken(cachedSession.accessToken);
      setBootstrapping(true);
    } else {
      setBootstrapping(false);
    }
  }, []);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as PwaInstallPromptEvent);
    };

    const handleAppInstalled = () => setInstallPrompt(null);

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt as EventListener);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt as EventListener);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!authToken || !user) return;

    let cancelled = false;
    let completed = 0;

    const markDone = () => {
      completed += 1;
      if (completed >= 2 && !cancelled) {
        setBootstrapping(false);
      }
    };

    setBootstrapping(true);

    const refreshItems = async () => {
      if (items.length === 0) setItemsLoading(true);
      try {
        const liveItems = await fetchInventoryItems(authToken);
        if (cancelled) return;
        setItems(liveItems);
        saveCachedJSON(STORAGE_KEYS.items, liveItems);
      } finally {
        if (!cancelled) setItemsLoading(false);
        markDone();
      }
    };

    const refreshUsers = async () => {
      if (users.length === 0) setUsersLoading(true);
      try {
        const liveUsers = await fetchParishUsers(authToken);
        if (cancelled) return;
        setUsers(liveUsers);
        saveCachedJSON(STORAGE_KEYS.users, liveUsers);
      } finally {
        if (!cancelled) setUsersLoading(false);
        markDone();
      }
    };

    void refreshItems();
    void refreshUsers();

    return () => {
      cancelled = true;
    };
  }, [authToken, user, items.length, users.length]);

  const login = (userInfo: AppUser) => {
    setUser(userInfo);
    setAuthToken(userInfo.accessToken);
    saveCachedJSON(STORAGE_KEYS.session, userInfo);
    setPage("dashboard");
  };

  const logout = () => {
    setUser(null);
    setAuthToken(null);
    setPage("dashboard");
    clearCachedJSON(STORAGE_KEYS.session);
    setBootstrapping(false);
  };

  const installApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const addItem = async (item: Omit<InventoryItem, "id">) => {
    if (!authToken) return;
    const created = await createInventoryItem(authToken, item);
    const mapped = mapInventoryRow(created);
    if (item.photoDataUrl) {
      try {
        await uploadItemImage(authToken, mapped.id, item.photoDataUrl);
      } catch {
        // Keep the inventory record even if the photo upload fails.
      }
    }
    setItems((prev) => {
      const next = [mapped, ...prev.filter((current) => current.id !== mapped.id)];
      saveCachedJSON(STORAGE_KEYS.items, next);
      return next;
    });
  };

  const decide = async (id: string, status: ItemStatus, notes: string) => {
    if (!authToken) return;
    const updated = status === "approved"
      ? await approveInventoryItem(authToken, id)
      : await rejectInventoryItem(authToken, id, notes);
    const mapped = mapInventoryRow(updated);
    setItems((prev) => {
      const next = [mapped, ...prev.filter((current) => current.id !== mapped.id)];
      saveCachedJSON(STORAGE_KEYS.items, next);
      return next;
    });
  };

  if (!user) {
    return (
      <>
        <Login onLogin={login} />
        <Toaster position="bottom-right" />
      </>
    );
  }

  if (bootstrapping) {
    return (
      <>
        <DashboardSkeleton />
        <Toaster position="bottom-right" />
      </>
    );
  }

  const userName = user.fullName || ROLE_LABELS[user.role];

  const renderPage = () => {
    switch (page) {
      case "entry":
        return <DataEntryForm onSubmit={addItem} />;
      case "approvals":
        return <ApprovalQueue items={items} loading={itemsLoading} onDecision={decide} />;
      case "inventory":
        return <InventoryGrid token={authToken || ""} items={items} loading={itemsLoading} />;
      case "analytics":
        return <Analytics items={items} />;
      case "tickets":
        return <RejectionTicketsPage token={authToken || ""} role={user.role} userName={userName} items={items} users={users} />;
      case "announcements":
        return <AnnouncementsPage token={authToken || ""} role={user.role} />;
      case "users":
        return <UsersRoles token={authToken || ""} users={users} loading={usersLoading} onUserCreated={(created) => setUsers((prev) => [...prev, created])} />;
      case "dashboard":
      default:
        return (
          <Dashboard
            role={user.role}
            userName={userName}
            items={items}
            loading={itemsLoading}
            onNavigate={setPage}
          />
        );
    }
  };

  const navigate = (p: PageKey) => {
    setPage(p);
    setMobileOpen(false);
  };

  const handleNotificationOpen = (notification: { type: string; related_item_id: number | null }) => {
    if (notification.type === "announcement") {
      setPage("announcements");
      return;
    }
    if (notification.type === "rejection") {
      setPage("tickets");
      return;
    }
    setPage("inventory");
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white text-[#111111]">
      <div className="hidden lg:block">
        <Sidebar
          role={user.role}
          userName={userName}
          current={page}
          onNavigate={navigate}
          collapsed={collapsed}
          onToggle={() => setCollapsed((c) => !c)}
          onSignOut={logout}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-white px-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#111111] hover:bg-[var(--accent)] lg:hidden"
              aria-label="Open menu"
            >
              <Menu size={20} strokeWidth={1.75} />
            </button>
            <div className="flex items-center gap-2">
              <BrandMark size={24} className="h-6 w-6 rounded-[6px] border border-[var(--border)] bg-white p-[1px] shadow-sm" />
              <span className="text-[14px] font-semibold">Parish Inventory</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {installPrompt && !isStandalone && (
              <button
                onClick={() => void installApp()}
                className="flex h-8 items-center gap-2 rounded-[6px] border border-[var(--border-strong)] bg-white px-3 text-[13px] text-[#111111] hover:bg-[var(--accent)]"
              >
                <BrandMark size={16} className="h-4 w-4 rounded-[4px] border border-[var(--border)] bg-white p-[1px]" />
                Install app
              </button>
            )}
            {authToken && <NotificationBell token={authToken} onOpenNotification={handleNotificationOpen} />}
          </div>
        </div>

        <main className="min-h-0 flex-1 overflow-hidden">{renderPage()}</main>
      </div>
      {mobileOpen && (
        <div className="lg:hidden">
          <button
            type="button"
            className="fixed inset-0 z-40 bg-black/35"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          />
          <div className="fixed inset-y-0 left-0 z-50 w-[85vw] max-w-[280px] shadow-xl">
            <Sidebar
              role={user.role}
              userName={userName}
              current={page}
              onNavigate={navigate}
              collapsed={false}
              onToggle={() => setCollapsed((c) => !c)}
              onSignOut={logout}
              mobile
              onClose={() => setMobileOpen(false)}
            />
          </div>
        </div>
      )}
      <Toaster position="bottom-right" />
    </div>
  );
}