import { normalizeRoleForBackend, normalizeRoleForUi } from "../components/data";
import type { InventoryItem, ParishUser, Role, UserStatus } from "../components/data";
import { hasSupabaseConfig } from "./supabaseClient";
import {
  approveInventoryItemLive,
  createAnnouncementLive,
  createInventoryItemLive,
  createParishUserLive,
  deleteAnnouncementLive,
  deleteRejectionTicketLive,
  fetchAnnouncementsLive,
  fetchInventoryItemsLive,
  fetchItemLedgerRowsLive,
  fetchLedgerRowsLive,
  fetchNotificationsLive,
  fetchParishUsersLive,
  fetchRejectionTicketsLive,
  fetchUnreadNotificationCountLive,
  markAllNotificationsReadLive,
  markNotificationReadLive,
  rejectInventoryItemLive,
  reprintInventoryQrLive,
  updateAnnouncementLive,
  updateParishUserLive,
  updateRejectionTicketLive,
  uploadItemImageLive,
} from "./liveApi";

export type AppSession = {
  userId?: number;
  role: Role;
  fullName: string;
  email: string;
  accessToken: string;
};

export type NotificationType = "approval" | "rejection" | "announcement";

export type NotificationRow = {
  notification_id: number;
  user_id: number;
  type: NotificationType;
  title: string;
  message: string;
  is_read: boolean;
  related_item_id: number | null;
  item_name?: string | null;
  created_at: string;
};

export type LedgerRow = {
  ledger_id: number;
  item_id: number;
  item_name?: string | null;
  category?: string | null;
  item_status?: string | null;
  action_type: string;
  performed_by: number | null;
  performer_name?: string | null;
  notes: string | null;
  previous_value: unknown;
  new_value: unknown;
  created_at: string;
};

export type RejectionTicketRow = {
  ticket_id: number;
  item_id: number;
  item_name?: string | null;
  category?: string | null;
  submitted_by?: number | null;
  submitted_by_name?: string | null;
  rejected_by?: number | null;
  rejected_by_name?: string | null;
  reason: string;
  status: "open" | "resubmitted" | "resolved";
  created_at: string;
  resolved_at: string | null;
  deleted_at?: string | null;
};

export type AnnouncementRow = {
  announcement_id: number;
  title: string;
  body: string;
  posted_by: number | null;
  posted_by_name?: string | null;
  is_pinned: boolean;
  created_at: string;
};

export type BackendInventoryRow = {
  item_id: number;
  item_name: string;
  category: string | null;
  description: string | null;
  condition: string | null;
  location: string | null;
  custodian_id: number | null;
  custodian_name?: string | null;
  date_acquired: string | null;
  status: "pending" | "approved" | "rejected";
  qr_code_value: string | null;
  submitted_by: number;
  submitted_by_name?: string | null;
  approved_by: number | null;
  approver_name?: string | null;
  rejected_reason: string | null;
  created_at: string;
  updated_at: string;
  image_url?: string | null;
};

export type BackendUserRow = {
  user_id: number;
  username?: string | null;
  full_name: string;
  email: string;
  role: Role;
  is_active: boolean;
  created_at: string;
};

const API_BASE = ((import.meta.env.PROD ? "" : import.meta.env.VITE_API_BASE_URL) || "http://localhost:4000").replace(/\/$/, "");
const USE_REMOTE_SUPABASE = import.meta.env.PROD;
const PUBLIC_SITE_URL = (import.meta.env.VITE_PUBLIC_SITE_URL || "https://www.hjmpinventory.me").replace(/\/$/, "");

export function buildItemQrScanUrl(code: string) {
  return `${PUBLIC_SITE_URL}/api/qr/scan/${encodeURIComponent(code)}`;
}

export const STORAGE_KEYS = {
  session: "parish-session",
  items: "parish-items",
  users: "parish-users",
  notifications: "parish-notifications",
  announcements: "parish-announcements",
  tickets: "parish-tickets",
  ledger: "parish-ledger",
} as const;

function buildQuery(params: Record<string, string | number | boolean | null | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

export function loadCachedJSON<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function saveCachedJSON(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function clearCachedJSON(key: string) {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(key);
}

export async function authFetch(path: string, token: string, init?: RequestInit) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
  });
  return response;
}

export function mapInventoryRow(row: BackendInventoryRow): InventoryItem {
  return {
    id: String(row.item_id),
    name: row.item_name,
    code: row.qr_code_value || `ITEM-${row.item_id}`,
    category: row.category || "Uncategorized",
    quantity: 1,
    location: row.location || "Unknown",
    status: row.status,
    submittedBy: row.submitted_by_name || `User #${row.submitted_by}`,
    submittedAt: row.created_at.slice(0, 10),
    notes: row.rejected_reason || undefined,
    description: row.description || undefined,
    photoUrl: row.image_url || undefined,
  };
}

export function mapUserRow(row: BackendUserRow): ParishUser {
  const status: UserStatus = row.is_active ? "active" : "disabled";
  return {
    id: String(row.user_id),
    name: row.full_name,
    email: row.email,
    role: normalizeRoleForUi(row.role),
    status,
  };
}

export async function createParishUser(
  token: string,
  payload: {
    full_name: string;
    username: string;
    email: string;
    role: Role;
    password: string;
    confirm_password: string;
  },
) {
  const normalizedPayload = {
    ...payload,
    role: normalizeRoleForBackend(payload.role),
  };

  if (USE_REMOTE_SUPABASE) {
    return createParishUserLive(normalizedPayload);
  }
  const response = await authFetch("/api/users", token, {
    method: "POST",
    body: JSON.stringify(normalizedPayload),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || "Failed to create account.");
  }
  return response.json() as Promise<BackendUserRow>;
}

export async function updateParishUser(
  token: string,
  id: string,
  payload: { role?: Role; is_active?: boolean },
) {
  if (USE_REMOTE_SUPABASE) {
    return updateParishUserLive(id, payload);
  }
  const response = await authFetch(`/api/users/${id}`, token, {
    method: "PUT",
    body: JSON.stringify({
      ...payload,
      role: payload.role ? normalizeRoleForBackend(payload.role) : undefined,
    }),
  });
  if (!response.ok) {
    const payloadBody = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payloadBody?.error || "Failed to update account.");
  }
  return response.json() as Promise<BackendUserRow>;
}

export async function uploadItemImage(token: string, id: string, image_url: string) {
  if (USE_REMOTE_SUPABASE) {
    return uploadItemImageLive(id, image_url);
  }
  const response = await authFetch(`/api/items/${id}/images`, token, {
    method: "POST",
    body: JSON.stringify({ image_url }),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error || "Failed to upload item photo.");
  }
  return response.json();
}

export async function fetchInventoryItems(token: string) {
  if (USE_REMOTE_SUPABASE) {
    const rows = await fetchInventoryItemsLive();
    return rows.map(mapInventoryRow);
  }
  const response = await authFetch("/api/items", token);
  if (!response.ok) {
    throw new Error("Failed to load inventory items.");
  }
  const rows = (await response.json()) as BackendInventoryRow[];
  return rows.map(mapInventoryRow);
}

export async function fetchParishUsers(token: string) {
  if (USE_REMOTE_SUPABASE) {
    const rows = await fetchParishUsersLive();
    return rows.map(mapUserRow);
  }
  const response = await authFetch("/api/users", token);
  if (!response.ok) {
    throw new Error("Failed to load users.");
  }
  const rows = (await response.json()) as BackendUserRow[];
  return rows.map(mapUserRow);
}

export async function createInventoryItem(token: string, item: Omit<InventoryItem, "id">) {
  if (USE_REMOTE_SUPABASE) {
    return createInventoryItemLive(item);
  }
  const response = await authFetch("/api/items", token, {
    method: "POST",
    body: JSON.stringify({
      item_name: item.name,
      category: item.category,
      description: item.description || null,
      condition: null,
      location: item.location,
      custodian_id: null,
      date_acquired: item.submittedAt,
      qr_code_value: item.code,
    }),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error || "Failed to create item.");
  }
  return response.json() as Promise<BackendInventoryRow>;
}

export async function approveInventoryItem(token: string, id: string) {
  if (USE_REMOTE_SUPABASE) {
    return approveInventoryItemLive(id);
  }
  const response = await authFetch(`/api/items/${id}/approve`, token, { method: "POST" });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error || "Failed to approve item.");
  }
  return response.json() as Promise<BackendInventoryRow>;
}

export async function rejectInventoryItem(token: string, id: string, reason: string) {
  if (USE_REMOTE_SUPABASE) {
    return rejectInventoryItemLive(id, reason);
  }
  const response = await authFetch(`/api/items/${id}/reject`, token, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error || "Failed to reject item.");
  }
  return response.json() as Promise<BackendInventoryRow>;
}

export async function reprintInventoryQr(token: string, id: string) {
  if (USE_REMOTE_SUPABASE) {
    return reprintInventoryQrLive(id);
  }
  const response = await authFetch(`/api/items/${id}/qr-reprint`, token, { method: "POST" });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error || "Failed to reprint QR.");
  }
  return response.json() as Promise<{ qr_code_value: string; qr_image: string; item: BackendInventoryRow }>;
}

export async function fetchNotifications(token: string) {
  if (USE_REMOTE_SUPABASE) {
    return fetchNotificationsLive();
  }
  const response = await authFetch("/api/notifications", token);
  if (!response.ok) {
    throw new Error("Failed to load notifications.");
  }
  return response.json() as Promise<NotificationRow[]>;
}

export async function fetchUnreadNotificationCount(token: string) {
  if (USE_REMOTE_SUPABASE) {
    return fetchUnreadNotificationCountLive();
  }
  const response = await authFetch("/api/notifications/unread-count", token);
  if (!response.ok) {
    throw new Error("Failed to load unread count.");
  }
  return response.json() as Promise<{ count: number }>;
}

export async function markNotificationRead(token: string, id: number | string) {
  if (USE_REMOTE_SUPABASE) {
    return markNotificationReadLive(id);
  }
  const response = await authFetch(`/api/notifications/${id}/read`, token, { method: "PUT" });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error || "Failed to mark notification as read.");
  }
  return response.json() as Promise<NotificationRow>;
}

export async function markAllNotificationsRead(token: string) {
  if (USE_REMOTE_SUPABASE) {
    return markAllNotificationsReadLive();
  }
  const response = await authFetch("/api/notifications/read-all", token, { method: "PUT" });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error || "Failed to mark notifications as read.");
  }
}

export async function fetchLedgerRows(
  token: string,
  params: {
    page?: number;
    limit?: number;
    itemId?: string;
    userId?: string;
    actionType?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  } = {},
) {
  if (USE_REMOTE_SUPABASE) {
    return fetchLedgerRowsLive(params);
  }
  const response = await authFetch(
    `/api/ledger${buildQuery({
      page: params.page,
      limit: params.limit,
      item_id: params.itemId,
      user_id: params.userId,
      action_type: params.actionType,
      start_date: params.startDate,
      end_date: params.endDate,
      search: params.search,
    })}`,
    token,
  );
  if (!response.ok) {
    throw new Error("Failed to load ledger rows.");
  }
  return response.json() as Promise<{ rows: LedgerRow[]; total: number; page: number; limit: number }>;
}

export async function fetchItemLedgerRows(token: string, itemId: string) {
  if (USE_REMOTE_SUPABASE) {
    return fetchItemLedgerRowsLive(itemId);
  }
  const response = await authFetch(`/api/ledger/${itemId}`, token);
  if (!response.ok) {
    throw new Error("Failed to load item ledger.");
  }
  return response.json() as Promise<LedgerRow[]>;
}

export async function fetchRejectionTickets(
  token: string,
  params: {
    status?: string;
    contributor?: string;
    category?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  } = {},
) {
  if (USE_REMOTE_SUPABASE) {
    return fetchRejectionTicketsLive(params);
  }
  const response = await authFetch(
    `/api/rejection-tickets${buildQuery({
      status: params.status,
      contributor: params.contributor,
      category: params.category,
      start_date: params.startDate,
      end_date: params.endDate,
      search: params.search,
    })}`,
    token,
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Failed to load rejection tickets (${response.status})`);
  }
  return response.json() as Promise<RejectionTicketRow[]>;
}

export async function updateRejectionTicket(
  token: string,
  id: string,
  payload: { reason?: string; status?: string; decision?: string },
) {
  if (USE_REMOTE_SUPABASE) {
    return updateRejectionTicketLive(id, payload);
  }
  const response = await authFetch(`/api/rejection-tickets/${id}`, token, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const payloadJson = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payloadJson?.error || "Failed to update rejection ticket.");
  }
  return response.json() as Promise<RejectionTicketRow>;
}

export async function deleteRejectionTicket(token: string, id: string) {
  if (USE_REMOTE_SUPABASE) {
    return deleteRejectionTicketLive(id);
  }
  const response = await authFetch(`/api/rejection-tickets/${id}`, token, { method: "DELETE" });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error || "Failed to remove rejection ticket.");
  }
}

export async function fetchAnnouncements(token: string) {
  if (USE_REMOTE_SUPABASE) {
    return fetchAnnouncementsLive();
  }
  const response = await authFetch("/api/announcements", token);
  if (!response.ok) {
    throw new Error("Failed to load announcements.");
  }
  return response.json() as Promise<AnnouncementRow[]>;
}

export async function createAnnouncement(token: string, payload: { title: string; body: string; is_pinned: boolean }) {
  if (USE_REMOTE_SUPABASE) {
    return createAnnouncementLive(payload);
  }
  const response = await authFetch("/api/announcements", token, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || "Failed to create announcement.");
  }
  return response.json() as Promise<AnnouncementRow>;
}

export async function updateAnnouncement(token: string, id: string, payload: { title?: string; body?: string; is_pinned?: boolean }) {
  if (USE_REMOTE_SUPABASE) {
    return updateAnnouncementLive(id, payload);
  }
  const response = await authFetch(`/api/announcements/${id}`, token, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || "Failed to update announcement.");
  }
  return response.json() as Promise<AnnouncementRow>;
}

export async function deleteAnnouncement(token: string, id: string) {
  if (USE_REMOTE_SUPABASE) {
    return deleteAnnouncementLive(id);
  }
  const response = await authFetch(`/api/announcements/${id}`, token, { method: "DELETE" });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || "Failed to delete announcement.");
  }
}