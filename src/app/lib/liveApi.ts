import QRCode from "qrcode";
import { normalizeRoleForBackend, normalizeRoleForUi } from "../components/data";
import type { InventoryItem, Role } from "../components/data";
import { getSupabaseClient, hasSupabaseConfig } from "./supabaseClient";
import { hashPassword } from "./password";
import { clearStoredSession, readFreshStoredSession } from "./session";
import type {
  AnnouncementRow,
  AppSession,
  BackendInventoryRow,
  BackendUserRow,
  LedgerRow,
  NotificationRow,
  RejectionTicketRow,
} from "./api";

const SESSION_KEY = "parish-session";

const API_BASE = ((import.meta.env.PROD ? "" : import.meta.env.VITE_API_BASE_URL) || "http://localhost:4000").replace(/\/$/, "");
const USE_ADMIN_PROXY = import.meta.env.PROD;
const USE_DIRECT_REJECTION_TICKETS_API = import.meta.env.PROD;
const PUBLIC_SITE_URL = (import.meta.env.VITE_PUBLIC_SITE_URL || "https://www.hjmpinventory.me").replace(/\/$/, "");

function buildPublicScanUrl(code: string) {
  return `${PUBLIC_SITE_URL}/api/qr/scan/${encodeURIComponent(code)}`;
}

type SupabaseUserRow = {
  user_id: number;
  username?: string | null;
  full_name: string;
  email: string;
  password_hash: string;
  role: Role | "contributor";
  is_active: boolean;
  created_at: string;
};

type SupabaseInventoryRow = {
  item_id: number;
  item_name: string;
  category: string | null;
  description: string | null;
  condition: string | null;
  location: string | null;
  custodian_id: number | null;
  date_acquired: string | null;
  status: "pending" | "approved" | "rejected";
  qr_code_value: string | null;
  submitted_by: number;
  approved_by: number | null;
  rejected_reason: string | null;
  created_at: string;
  updated_at: string;
  image_url?: string | null;
};

type SupabaseLedgerRow = {
  ledger_id: number;
  item_id: number;
  action_type: string;
  performed_by: number | null;
  notes: string | null;
  previous_value: unknown;
  new_value: unknown;
  created_at: string;
};

type SupabaseNotificationRow = {
  notification_id: number;
  user_id: number;
  type: NotificationRow["type"];
  title: string;
  message: string;
  is_read: boolean;
  related_item_id: number | null;
  created_at: string;
};

type SupabaseRejectionTicketRow = {
  ticket_id: number;
  item_id: number;
  rejected_by: number | null;
  reason: string;
  status: RejectionTicketRow["status"];
  created_at: string;
  resolved_at: string | null;
  deleted_at: string | null;
};

type SupabaseAnnouncementRow = {
  announcement_id: number;
  title: string;
  body: string;
  posted_by: number | null;
  is_pinned: boolean;
  created_at: string;
};

function readSession(): Partial<AppSession & { userId?: number }> | null {
  return readFreshStoredSession<Partial<AppSession & { userId?: number }>>();
}

function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Supabase is not configured.");
  }
  return client;
}

async function callSupabaseAdminProxy<T>(action: string, payload?: unknown): Promise<T> {
  const session = readSession();
  if (action !== "login" && !session?.accessToken) {
    clearStoredSession();
    throw new Error("Your session expired. Please sign in again.");
  }
  const response = await fetch("/api/supabase-admin", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
    },
    body: JSON.stringify({ action, payload }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Failed to run ${action}.`);
  }
  return response.json() as Promise<T>;
}

async function getUsers(client = requireClient()) {
  const { data, error } = await client
    .from("users")
    .select("user_id, full_name, email, password_hash, role, is_active, created_at");
  if (error) throw error;
  return ((data || []) as SupabaseUserRow[]).map((row) => ({
    ...row,
    role: normalizeRoleForUi(row.role) as Role,
  }));
}

async function resolveCurrentUser(client = requireClient()) {
  const session = readSession();
  const users = await getUsers(client);
  const byId = session?.userId ? users.find((row) => row.user_id === session.userId) : null;
  if (byId) return byId;
  const normalizedEmail = session?.email?.trim().toLowerCase();
  if (normalizedEmail) {
    const match = users.find((row) => row.email.trim().toLowerCase() === normalizedEmail);
    if (match) return match;
  }
  const normalizedName = session?.fullName?.trim().toLowerCase();
  if (normalizedName) {
    const match = users.find((row) => row.full_name.trim().toLowerCase() === normalizedName);
    if (match) return match;
  }
  return null;
}

function mapUsersToLookup(users: SupabaseUserRow[]) {
  return new Map<number, SupabaseUserRow>(users.map((row) => [row.user_id, row]));
}

function enrichInventoryRows(rows: SupabaseInventoryRow[], users: SupabaseUserRow[], images: Map<number, string> = new Map()): BackendInventoryRow[] {
  const lookup = mapUsersToLookup(users);
  return rows.map((row) => ({
    ...row,
    submitted_by_name: lookup.get(row.submitted_by)?.full_name || null,
    custodian_name: lookup.get(row.custodian_id || -1)?.full_name || null,
    approver_name: lookup.get(row.approved_by || -1)?.full_name || null,
    image_url: images.get(row.item_id) || row.image_url || null,
  }));
}

async function insertLedgerEntry(client: ReturnType<typeof requireClient>, entry: {
  item_id: number;
  action_type: string;
  performed_by: number | null;
  notes?: string | null;
  previous_value?: unknown;
  new_value?: unknown;
}) {
  await client.from("inventory_ledger").insert({
    item_id: entry.item_id,
    action_type: entry.action_type,
    performed_by: entry.performed_by,
    notes: entry.notes || null,
    previous_value: entry.previous_value ?? null,
    new_value: entry.new_value ?? null,
  });
}

async function sendNotification(client: ReturnType<typeof requireClient>, payload: {
  user_id: number;
  type: NotificationRow["type"];
  title: string;
  message: string;
  related_item_id?: number | null;
}) {
  await client.from("notifications").insert({
    user_id: payload.user_id,
    type: payload.type,
    title: payload.title,
    message: payload.message,
    related_item_id: payload.related_item_id ?? null,
  });
}

async function fetchInventoryContext(client = requireClient()) {
  const [itemsRes, usersRes] = await Promise.all([
    client.from("inventory_items").select("*").order("created_at", { ascending: false }),
    getUsers(client),
  ]);
  if (itemsRes.error) throw itemsRes.error;
  const itemIds = (itemsRes.data || []).map((row: SupabaseInventoryRow) => row.item_id);
  const imageLookup = new Map<number, string>();
  if (itemIds.length > 0) {
    const { data: imagesData, error: imagesError } = await client
      .from("item_images")
      .select("item_id, image_url, uploaded_at")
      .in("item_id", itemIds)
      .order("uploaded_at", { ascending: false });
    if (imagesError) throw imagesError;
    for (const image of (imagesData || []) as Array<{ item_id: number; image_url: string }>) {
      if (!imageLookup.has(image.item_id)) {
        imageLookup.set(image.item_id, image.image_url);
      }
    }
  }
  return {
    items: enrichInventoryRows((itemsRes.data || []) as SupabaseInventoryRow[], usersRes, imageLookup),
    users: usersRes,
  };
}

async function fetchItemRow(client: ReturnType<typeof requireClient>, id: string) {
  const { data, error } = await client.from("inventory_items").select("*").eq("item_id", Number(id)).maybeSingle();
  if (error) throw error;
  return (data || null) as SupabaseInventoryRow | null;
}

async function fetchItemImages(client: ReturnType<typeof requireClient>, itemId: number) {
  const { data, error } = await client.from("item_images").select("*").eq("item_id", itemId).order("uploaded_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchInventoryItemsLive() {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<BackendInventoryRow[]>("list-items");
  }
  const { items } = await fetchInventoryContext();
  return items;
}

export async function fetchParishUsersLive() {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<BackendUserRow[]>("list-users");
  }
  const users = await getUsers();
  return users.map((row) => ({
    user_id: row.user_id,
    username: null,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    is_active: row.is_active,
    created_at: row.created_at,
  })) as BackendUserRow[];
}

export async function createParishUserLive(payload: {
  full_name: string;
  username: string;
  email: string;
  role: Role;
  password: string;
  confirm_password: string;
}) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<BackendUserRow>("create-user", payload);
  }
  const client = requireClient();
  const password_hash = await hashPassword(payload.password);
  const insertBase = {
    full_name: payload.full_name,
    email: payload.email,
    password_hash,
    role: normalizeRoleForBackend(payload.role),
    is_active: true,
  };

  let data: BackendUserRow | null = null;
  let error: { message?: string } | null = null;

  const withUsername = await client
    .from("users")
    .insert({ ...insertBase, username: payload.username })
    .select("user_id, full_name, email, role, is_active, created_at")
    .single();
  data = withUsername.data as BackendUserRow | null;
  error = withUsername.error as { message?: string } | null;

  if (error && /username/i.test(error.message || "")) {
    const withoutUsername = await client
      .from("users")
      .insert(insertBase)
      .select("user_id, full_name, email, role, is_active, created_at")
      .single();
    data = withoutUsername.data as BackendUserRow | null;
    error = withoutUsername.error as { message?: string } | null;
  }

  if (error) throw error;

  if (!data) {
    throw new Error("Failed to create user.");
  }

  return data as BackendUserRow;
}

export async function updateParishUserLive(id: string, payload: { role?: Role; is_active?: boolean }) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<BackendUserRow>("update-user", { user_id: Number(id), ...payload, role: payload.role ? normalizeRoleForBackend(payload.role) : undefined });
  }
  const client = requireClient();
  const updates: Record<string, unknown> = {};

  if (payload.role) {
    updates.role = normalizeRoleForBackend(payload.role);
  }
  if (payload.is_active !== undefined) {
    updates.is_active = payload.is_active;
  }

  if (Object.keys(updates).length === 0) {
    throw new Error("No changes provided.");
  }

  const { data, error } = await client
    .from("users")
    .update(updates)
    .eq("user_id", Number(id))
    .select("user_id, full_name, email, role, is_active, created_at")
    .single();

  if (error) throw error;
  if (!data) throw new Error("Failed to update user.");

  return data as BackendUserRow;
}

export async function uploadItemImageLive(id: string, image_url: string) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy("upload-item-image", { id, image_url });
  }
  const client = requireClient();
  const currentUser = await resolveCurrentUser(client);
  const { data, error } = await client
    .from("item_images")
    .insert({ item_id: Number(id), image_url, uploaded_by: currentUser?.user_id || null })
    .select("*")
    .single();
  if (error) throw error;
  await insertLedgerEntry(client, {
    item_id: Number(id),
    action_type: "image_added",
    performed_by: currentUser?.user_id || null,
    notes: "Image uploaded.",
    previous_value: null,
    new_value: data,
  });
  return data;
}

export async function createInventoryItemLive(item: Omit<InventoryItem, "id">) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<BackendInventoryRow>("create-item", item);
  }
  const client = requireClient();
  const currentUser = await resolveCurrentUser(client);
  const { data, error } = await client
    .from("inventory_items")
    .insert({
      item_name: item.name,
      category: item.category,
      description: item.description || null,
      condition: null,
      location: item.location,
      custodian_id: null,
      date_acquired: item.submittedAt,
      qr_code_value: item.code,
      submitted_by: currentUser?.user_id || null,
      status: item.status || "pending",
    })
    .select("*")
    .single();
  if (error) throw error;
  await insertLedgerEntry(client, {
    item_id: data.item_id,
    action_type: "created",
    performed_by: currentUser?.user_id || null,
    notes: "Item submitted to inventory.",
    previous_value: null,
    new_value: data,
  });
  const users = await getUsers(client);
  const [enriched] = enrichInventoryRows([data as SupabaseInventoryRow], users);
  return enriched;
}

export async function approveInventoryItemLive(id: string) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<BackendInventoryRow>("approve-item", { id });
  }
  const client = requireClient();
  const currentUser = await resolveCurrentUser(client);
  const item = await fetchItemRow(client, id);
  if (!item) throw new Error("Item not found.");
  const { data, error } = await client
    .from("inventory_items")
    .update({ status: "approved", approved_by: currentUser?.user_id || null, updated_at: new Date().toISOString() })
    .eq("item_id", Number(id))
    .select("*")
    .single();
  if (error) throw error;
  await insertLedgerEntry(client, {
    item_id: item.item_id,
    action_type: "approved",
    performed_by: currentUser?.user_id || null,
    notes: "Item approved.",
    previous_value: item,
    new_value: data,
  });
  if (item.submitted_by) {
    await sendNotification(client, {
      user_id: item.submitted_by,
      type: "approval",
      title: "Inventory item approved",
      message: `${currentUser?.full_name || "A user"} approved ${item.item_name}.`,
      related_item_id: item.item_id,
    });
  }
  const users = await getUsers(client);
  const [enriched] = enrichInventoryRows([data as SupabaseInventoryRow], users);
  return enriched;
}

export async function rejectInventoryItemLive(id: string, reason: string) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<BackendInventoryRow>("reject-item", { id, reason });
  }
  const client = requireClient();
  const currentUser = await resolveCurrentUser(client);
  const item = await fetchItemRow(client, id);
  if (!item) throw new Error("Item not found.");
  const { data, error } = await client
    .from("inventory_items")
    .update({ status: "rejected", rejected_reason: reason, updated_at: new Date().toISOString() })
    .eq("item_id", Number(id))
    .select("*")
    .single();
  if (error) throw error;
  await client.from("rejection_tickets").insert({
    item_id: item.item_id,
    rejected_by: currentUser?.user_id || null,
    reason,
    status: "open",
  });
  await insertLedgerEntry(client, {
    item_id: item.item_id,
    action_type: "rejected",
    performed_by: currentUser?.user_id || null,
    notes: reason,
    previous_value: item,
    new_value: data,
  });
  if (item.submitted_by) {
    await sendNotification(client, {
      user_id: item.submitted_by,
      type: "rejection",
      title: "Inventory item rejected",
      message: `${currentUser?.full_name || "A user"} rejected ${item.item_name}. Reason: ${reason}`,
      related_item_id: item.item_id,
    });
  }
  const users = await getUsers(client);
  const [enriched] = enrichInventoryRows([data as SupabaseInventoryRow], users);
  return enriched;
}

export async function reprintInventoryQrLive(id: string) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy("reprint-qr", { id });
  }
  const client = requireClient();
  const item = await fetchItemRow(client, id);
  if (!item) throw new Error("Item not found.");
  const qrCodeValue = item.qr_code_value || `ITEM-${item.item_id}`;
  const qrImage = await QRCode.toDataURL(buildPublicScanUrl(qrCodeValue), {
    type: "image/png",
    margin: 1,
    width: 300,
  });
  await insertLedgerEntry(client, {
    item_id: item.item_id,
    action_type: "qr_reprinted",
    performed_by: (await resolveCurrentUser(client))?.user_id || null,
    notes: "QR code reprinted.",
    previous_value: item,
    new_value: { ...item, qr_code_value: qrCodeValue },
  });
  return { qr_code_value: qrCodeValue, qr_image: qrImage, item: item as BackendInventoryRow };
}

export async function fetchNotificationsLive() {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<NotificationRow[]>("list-notifications");
  }
  const client = requireClient();
  const currentUser = await resolveCurrentUser(client);
  if (!currentUser) return [];
  const [notificationsRes, items] = await Promise.all([
    client.from("notifications").select("*").eq("user_id", currentUser.user_id).order("created_at", { ascending: false }),
    client.from("inventory_items").select("item_id, item_name"),
  ]);
  if (notificationsRes.error) throw notificationsRes.error;
  const itemLookup = new Map<number, string>((items.data || []).map((row: any) => [row.item_id, row.item_name]));
  return ((notificationsRes.data || []) as SupabaseNotificationRow[]).map((row) => ({
    ...row,
    item_name: row.related_item_id ? itemLookup.get(row.related_item_id) || null : null,
  }));
}

export async function fetchUnreadNotificationCountLive() {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<{ count: number }>("unread-notification-count");
  }
  const client = requireClient();
  const currentUser = await resolveCurrentUser(client);
  if (!currentUser) return { count: 0 };
  const { count, error } = await client.from("notifications").select("notification_id", { count: "exact", head: true }).eq("user_id", currentUser.user_id).eq("is_read", false);
  if (error) throw error;
  return { count: count || 0 };
}

export async function markNotificationReadLive(id: number | string) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<NotificationRow>("mark-notification-read", { id });
  }
  const client = requireClient();
  const currentUser = await resolveCurrentUser(client);
  const { data, error } = await client
    .from("notifications")
    .update({ is_read: true })
    .eq("notification_id", Number(id))
    .eq("user_id", currentUser?.user_id || -1)
    .select("*")
    .single();
  if (error) throw error;
  return data as NotificationRow;
}

export async function markAllNotificationsReadLive() {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy("mark-all-notifications-read");
  }
  const client = requireClient();
  const currentUser = await resolveCurrentUser(client);
  if (!currentUser) return;
  const { error } = await client.from("notifications").update({ is_read: true }).eq("user_id", currentUser.user_id);
  if (error) throw error;
}

function applyLedgerFilters(rows: LedgerRow[], params: { itemId?: string; userId?: string; actionType?: string; startDate?: string; endDate?: string; search?: string }) {
  let next = rows;
  if (params.itemId) next = next.filter((row) => String(row.item_id) === params.itemId);
  if (params.userId) next = next.filter((row) => String(row.performed_by) === params.userId);
  if (params.actionType) next = next.filter((row) => row.action_type === params.actionType);
  if (params.startDate) next = next.filter((row) => row.created_at >= params.startDate!);
  if (params.endDate) next = next.filter((row) => row.created_at <= params.endDate!);
  if (params.search) {
    const q = params.search.toLowerCase();
    next = next.filter((row) => [row.item_name, row.category, row.performer_name, row.action_type, row.notes].some((value) => String(value || "").toLowerCase().includes(q)));
  }
  return next;
}

export async function fetchLedgerRowsLive(params: { page?: number; limit?: number; itemId?: string; userId?: string; actionType?: string; startDate?: string; endDate?: string; search?: string } = {}) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<{ rows: LedgerRow[]; total: number; page: number; limit: number }>("fetch-ledger", params);
  }
  const client = requireClient();
  const [ledgerRes, itemsRes, usersRes] = await Promise.all([
    client.from("inventory_ledger").select("*").order("created_at", { ascending: false }),
    client.from("inventory_items").select("item_id, item_name, category, status"),
    getUsers(client),
  ]);
  if (ledgerRes.error) throw ledgerRes.error;
  const itemLookup = new Map<number, { item_name: string; category: string | null; status: string | null }>((itemsRes.data || []).map((row: any) => [row.item_id, row]));
  const userLookup = mapUsersToLookup(usersRes);
  const rows = ((ledgerRes.data || []) as SupabaseLedgerRow[]).map((row) => {
    const item = itemLookup.get(row.item_id);
    return {
      ledger_id: row.ledger_id,
      item_id: row.item_id,
      item_name: item?.item_name || null,
      category: item?.category || null,
      item_status: item?.status || null,
      action_type: row.action_type,
      performed_by: row.performed_by,
      performer_name: row.performed_by ? userLookup.get(row.performed_by)?.full_name || null : null,
      notes: row.notes,
      previous_value: row.previous_value,
      new_value: row.new_value,
      created_at: row.created_at,
    } as LedgerRow;
  });
  const filtered = applyLedgerFilters(rows, params);
  const page = params.page || 1;
  const limit = params.limit || 20;
  const start = (page - 1) * limit;
  return { rows: filtered.slice(start, start + limit), total: filtered.length, page, limit };
}

export async function fetchItemLedgerRowsLive(itemId: string) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<LedgerRow[]>("fetch-item-ledger", { itemId });
  }
  const result = await fetchLedgerRowsLive({ itemId, page: 1, limit: 1000 });
  return result.rows;
}

function applyTicketFilters(rows: RejectionTicketRow[], params: { status?: string; contributor?: string; category?: string; startDate?: string; endDate?: string; search?: string }) {
  let next = rows;
  if (params.status) next = next.filter((row) => row.status === params.status);
  if (params.contributor) next = next.filter((row) => String(row.submitted_by) === params.contributor);
  if (params.category) next = next.filter((row) => row.category === params.category);
  if (params.startDate) next = next.filter((row) => row.created_at >= params.startDate!);
  if (params.endDate) next = next.filter((row) => row.created_at <= params.endDate!);
  if (params.search) {
    const q = params.search.toLowerCase();
    next = next.filter((row) => [row.item_name, row.reason, row.rejected_by_name, row.submitted_by_name].some((value) => String(value || "").toLowerCase().includes(q)));
  }
  return next;
}

function buildQuery(params: Record<string, string | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, value);
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

async function fetchRejectionTicketsViaApi(params: { status?: string; contributor?: string; category?: string; startDate?: string; endDate?: string; search?: string } = {}) {
  const session = readSession();
  const response = await fetch(`/api/rejection-tickets${buildQuery({
    status: params.status,
    contributor: params.contributor,
    category: params.category,
    startDate: params.startDate,
    endDate: params.endDate,
    search: params.search,
  })}`, {
    headers: {
      ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    const message = body?.error || `Failed to load rejection tickets (${response.status})`;
    console.error("rejection-tickets API error", {
      url: response.url,
      status: response.status,
      body,
      message,
    });
    throw new Error(message);
  }

  return response.json() as Promise<RejectionTicketRow[]>;
}

async function updateRejectionTicketViaApi(id: string, payload: { reason?: string; status?: string; decision?: string }) {
  const session = readSession();
  const response = await fetch(`/api/rejection-tickets/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    const message = body?.error || `Failed to update rejection ticket (${response.status})`;
    console.error("rejection-tickets update error", {
      url: response.url,
      status: response.status,
      body,
      message,
    });
    throw new Error(message);
  }

  return response.json() as Promise<RejectionTicketRow>;
}

async function deleteRejectionTicketViaApi(id: string) {
  const session = readSession();
  const response = await fetch(`/api/rejection-tickets/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: {
      ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    const message = body?.error || `Failed to delete rejection ticket (${response.status})`;
    console.error("rejection-tickets delete error", {
      url: response.url,
      status: response.status,
      body,
      message,
    });
    throw new Error(message);
  }

  return response.json() as Promise<{ success: boolean }>;
}

export async function fetchRejectionTicketsLive(params: { status?: string; contributor?: string; category?: string; startDate?: string; endDate?: string; search?: string } = {}) {
  if (USE_DIRECT_REJECTION_TICKETS_API) {
    return fetchRejectionTicketsViaApi(params);
  }
  const client = requireClient();
  const session = readSession();
  const [ticketsRes, itemsRes, usersRes] = await Promise.all([
    client.from("rejection_tickets").select("*").order("created_at", { ascending: false }),
    client.from("inventory_items").select("item_id, item_name, category, submitted_by"),
    getUsers(client),
  ]);
  if (ticketsRes.error) throw ticketsRes.error;
  const itemLookup = new Map<number, { item_id: number; item_name: string; category: string | null; submitted_by: number }>((itemsRes.data || []).map((row: any) => [row.item_id, row]));
  const userLookup = mapUsersToLookup(usersRes);
  let rows = ((ticketsRes.data || []) as SupabaseRejectionTicketRow[]).map((row) => {
    const item = itemLookup.get(row.item_id);
    return {
      ticket_id: row.ticket_id,
      item_id: row.item_id,
      item_name: item?.item_name || null,
      category: item?.category || null,
      submitted_by: item?.submitted_by || null,
      submitted_by_name: item?.submitted_by ? userLookup.get(item.submitted_by)?.full_name || null : null,
      rejected_by: row.rejected_by,
      rejected_by_name: row.rejected_by ? userLookup.get(row.rejected_by)?.full_name || null : null,
      reason: row.reason,
      status: row.status,
      created_at: row.created_at,
      resolved_at: row.resolved_at,
      deleted_at: row.deleted_at || null,
    } as RejectionTicketRow;
  });
  if (session?.role && session.role !== "admin" && session.role !== "approver") {
    rows = rows.filter((row) => String(row.submitted_by) === String(session.userId || ""));
  }
  return applyTicketFilters(rows, params);
}

export async function updateRejectionTicketLive(id: string, payload: { reason?: string; status?: string; decision?: string }) {
  if (USE_DIRECT_REJECTION_TICKETS_API) {
    return updateRejectionTicketViaApi(id, payload);
  }
  const client = requireClient();
  const currentUser = await resolveCurrentUser(client);
  const ticketRes = await client.from("rejection_tickets").select("*").eq("ticket_id", Number(id)).maybeSingle();
  if (ticketRes.error) throw ticketRes.error;
  if (!ticketRes.data) throw new Error("Ticket not found.");
  const item = await fetchItemRow(client, String(ticketRes.data.item_id));
  if (!item) throw new Error("Item not found.");
  const currentRole = currentUser?.role;
  if (currentRole && normalizeRoleForUi(currentRole) === "user") {
    if (!currentUser || item.submitted_by !== currentUser.user_id) {
      throw new Error("Cannot edit this ticket.");
    }
    if (payload.decision === "approve") {
      throw new Error("You cannot approve your own ticket.");
    }
  }
  let updatedTicket: SupabaseRejectionTicketRow = ticketRes.data as SupabaseRejectionTicketRow;
  if (payload.reason || payload.status) {
    const { data, error } = await client.from("rejection_tickets").update({
      ...(payload.reason ? { reason: payload.reason } : {}),
      ...(payload.status ? { status: payload.status } : {}),
    }).eq("ticket_id", Number(id)).select("*").single();
    if (error) throw error;
    updatedTicket = data as SupabaseRejectionTicketRow;
  }
  if (payload.decision === "approve") {
    await client.from("inventory_items").update({ status: "approved", approved_by: currentUser?.user_id || null, rejected_reason: null, updated_at: new Date().toISOString() }).eq("item_id", item.item_id);
    await client.from("rejection_tickets").update({ status: "resolved", resolved_at: new Date().toISOString() }).eq("ticket_id", Number(id));
    await insertLedgerEntry(client, {
      item_id: item.item_id,
      action_type: "approved",
      performed_by: currentUser?.user_id || null,
      notes: payload.reason || "Decision reversed to approved.",
      previous_value: item,
      new_value: { ...item, status: "approved" },
    });
    return { ...updatedTicket, status: "resolved" } as RejectionTicketRow;
  }
  if (payload.status === "resubmitted") {
    await client.from("inventory_items").update({ status: "pending", rejected_reason: null, updated_at: new Date().toISOString() }).eq("item_id", item.item_id);
    await client.from("rejection_tickets").update({ status: "resubmitted" }).eq("ticket_id", Number(id));
    await insertLedgerEntry(client, {
      item_id: item.item_id,
      action_type: "updated",
      performed_by: currentUser?.user_id || null,
      notes: payload.reason || "Ticket resubmitted.",
      previous_value: item,
      new_value: { ...item, status: "pending" },
    });
  } else {
    await insertLedgerEntry(client, {
      item_id: item.item_id,
      action_type: "updated",
      performed_by: currentUser?.user_id || null,
      notes: payload.reason || `Status updated to ${payload.status}`,
      previous_value: item,
      new_value: updatedTicket,
    });
  }
  return updatedTicket as RejectionTicketRow;
}

export async function deleteRejectionTicketLive(id: string) {
  if (USE_DIRECT_REJECTION_TICKETS_API) {
    await deleteRejectionTicketViaApi(id);
    return;
  }
  const client = requireClient();
  const currentUser = await resolveCurrentUser(client);
  const ticketRes = await client.from("rejection_tickets").select("*").eq("ticket_id", Number(id)).maybeSingle();
  if (ticketRes.error) throw ticketRes.error;
  if (!ticketRes.data) throw new Error("Ticket not found.");
  await client.from("rejection_tickets").update({ deleted_at: new Date().toISOString() }).eq("ticket_id", Number(id));
  await insertLedgerEntry(client, {
    item_id: ticketRes.data.item_id,
    action_type: "ticket_removed",
    performed_by: currentUser?.user_id || null,
    notes: `Removed rejection ticket ${id}.`,
    previous_value: ticketRes.data,
    new_value: null,
  });
}

export async function fetchAnnouncementsLive() {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<AnnouncementRow[]>("fetch-announcements");
  }
  const client = requireClient();
  const [announcementsRes, users] = await Promise.all([
    client.from("announcements").select("*").order("created_at", { ascending: false }),
    getUsers(client),
  ]);
  if (announcementsRes.error) throw announcementsRes.error;
  const lookup = mapUsersToLookup(users);
  return ((announcementsRes.data || []) as SupabaseAnnouncementRow[]).map((row) => ({
    ...row,
    posted_by_name: row.posted_by ? lookup.get(row.posted_by)?.full_name || null : null,
  })) as AnnouncementRow[];
}

export async function createAnnouncementLive(payload: { title: string; body: string; is_pinned: boolean }) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<AnnouncementRow>("create-announcement", payload);
  }
  const client = requireClient();
  const currentUser = await resolveCurrentUser(client);
  const { data, error } = await client.from("announcements").insert({
    title: payload.title,
    body: payload.body,
    is_pinned: payload.is_pinned,
    posted_by: currentUser?.user_id || null,
  }).select("*").single();
  if (error) throw error;
  return data as AnnouncementRow;
}

export async function updateAnnouncementLive(id: string, payload: { title?: string; body?: string; is_pinned?: boolean }) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy<AnnouncementRow>("update-announcement", { id, ...payload });
  }
  const client = requireClient();
  const { data, error } = await client.from("announcements").update(payload).eq("announcement_id", Number(id)).select("*").single();
  if (error) throw error;
  return data as AnnouncementRow;
}

export async function deleteAnnouncementLive(id: string) {
  if (USE_ADMIN_PROXY) {
    return callSupabaseAdminProxy("delete-announcement", { id });
  }
  const client = requireClient();
  const { error } = await client.from("announcements").delete().eq("announcement_id", Number(id));
  if (error) throw error;
}
