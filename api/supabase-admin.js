import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const defaultAdminEmail = (process.env.VITE_DEFAULT_ADMIN_EMAIL || "soccom@parish.org").trim().toLowerCase();
const defaultAdminPassword = (process.env.VITE_DEFAULT_ADMIN_PASSWORD || "SOCCOM123").trim();
const publicSiteUrl = (process.env.PUBLIC_SITE_URL || process.env.VITE_PUBLIC_SITE_URL || "https://www.hjmpinventory.me").trim().replace(/\/$/, "");

function json(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

function createSupabaseClient() {
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase service role configuration is missing.");
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function sha256(value) {
  return crypto.createHash("sha256").update(String(value || "")).digest("hex");
}

function normalizeRole(value) {
  if (value === "user" || value === "contributor") {
    return "contributor";
  }
  return value;
}

async function getAuthedUser(supabase, req) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) {
    const error = new Error("Authentication required.");
    error.statusCode = 401;
    throw error;
  }
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    const authError = new Error(error?.message || "Authentication required.");
    authError.statusCode = 401;
    throw authError;
  }
  return data.user;
}

async function resolveLoginEmail(supabase, identifier) {
  const normalized = String(identifier || "").trim();
  if (!normalized) {
    return "";
  }
  if (normalized.toLowerCase() === "soccom") {
    return (process.env.VITE_DEFAULT_ADMIN_EMAIL || "soccom@parish.org").trim();
  }
  if (normalized.includes("@")) {
    return normalized;
  }

  const { data, error } = await supabase
    .from("users")
    .select("email")
    .or(`username.eq.${normalized},full_name.eq.${normalized}`)
    .maybeSingle();
  if (error) throw error;
  return data?.email || normalized;
}

async function loginWithSupabase(supabase, identifier, password) {
  const normalized = String(identifier || "").trim();
  const email = await resolveLoginEmail(supabase, normalized);

  let { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if ((authError || !authData?.session || !authData?.user) && email.trim().toLowerCase() === defaultAdminEmail && password === defaultAdminPassword) {
    const { error: bootstrapError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: "SOCCOM",
        username: "SOCCOM",
        role: "admin",
      },
    });

    if (!bootstrapError || !/already registered|already exists|duplicate/i.test(bootstrapError.message || "")) {
      const retry = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      authData = retry.data;
      authError = retry.error;
    }
  }

  if (authError || !authData.session || !authData.user) {
    const message = authError?.message || "Invalid credentials.";
    const error = new Error(message);
    error.statusCode = 401;
    throw error;
  }

  const profile = await ensureCurrentProfile(supabase, authData.user);

  return {
    token: authData.session.access_token,
    user: {
      user_id: profile.user_id,
      full_name: profile.full_name || email,
      email: profile.email,
      role: profile.role,
    },
  };
}

async function getProfileByEmail(supabase, email) {
  const byUsername = await supabase
    .from("users")
    .select("user_id, username, full_name, email, role, is_active, created_at")
    .eq("email", email)
    .maybeSingle();

  if (!byUsername.error) {
    return byUsername.data || null;
  }

  const fallback = await supabase
    .from("users")
    .select("user_id, full_name, email, role, is_active, created_at")
    .eq("email", email)
    .maybeSingle();

  if (fallback.error) throw fallback.error;
  return fallback.data ? { ...fallback.data, username: null } : null;
}

async function upsertProfileRow(supabase, profile) {
  const base = {
    full_name: profile.full_name,
    email: profile.email,
    password_hash: profile.password_hash,
    role: profile.role,
    is_active: true,
  };

  const withUsername = await supabase
    .from("users")
    .upsert({ ...base, username: profile.username }, { onConflict: "email" })
    .select("user_id, username, full_name, email, role, is_active, created_at")
    .single();

  if (!withUsername.error && withUsername.data) {
    return withUsername.data;
  }

  const withoutUsername = await supabase
    .from("users")
    .upsert(base, { onConflict: "email" })
    .select("user_id, full_name, email, role, is_active, created_at")
    .single();

  if (withoutUsername.error || !withoutUsername.data) {
    throw withoutUsername.error || new Error("Failed to save profile row.");
  }

  return { ...withoutUsername.data, username: null };
}

async function ensureCurrentProfile(supabase, authUser) {
  const email = authUser.email;
  const existing = await getProfileByEmail(supabase, email);
  if (existing) return existing;

  const fallbackRole = email.toLowerCase() === "soccom@parish.org" ? "admin" : "contributor";
  return upsertProfileRow(supabase, {
    full_name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || email.split("@")[0] || email,
    email,
    password_hash: "",
    role: fallbackRole,
    username: authUser.user_metadata?.username || null,
  });
}

function normalizeItemRows(rows, users, imageLookup = new Map()) {
  const lookup = new Map(users.map((user) => [user.user_id, user]));
  return rows.map((row) => ({
    ...row,
    submitted_by_name: lookup.get(row.submitted_by)?.full_name || null,
    custodian_name: lookup.get(row.custodian_id || -1)?.full_name || null,
    approver_name: lookup.get(row.approved_by || -1)?.full_name || null,
    image_url: imageLookup.get(row.item_id) || row.image_url || null,
  }));
}

async function fetchLatestImageLookup(supabase, itemIds = []) {
  const lookup = new Map();
  if (!itemIds.length) return lookup;
  const { data, error } = await supabase
    .from("item_images")
    .select("item_id, image_url, uploaded_at")
    .in("item_id", itemIds)
    .order("uploaded_at", { ascending: false });
  if (error) throw error;
  for (const row of data || []) {
    if (!lookup.has(row.item_id)) {
      lookup.set(row.item_id, row.image_url);
    }
  }
  return lookup;
}

function normalizeTicketRows(rows, users) {
  const lookup = new Map(users.map((user) => [user.user_id, user]));
  return rows.map((row) => ({
    ...row,
    submitted_by_name: lookup.get(row.submitted_by)?.full_name || null,
    rejected_by_name: lookup.get(row.rejected_by)?.full_name || null,
  }));
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    json(res, 405, { error: "Method not allowed." });
    return;
  }

  try {
    const supabase = createSupabaseClient();
    const { action, payload } = req.body || {};

    if (action === "login") {
      const { identifier, password } = payload || {};
      if (!identifier || !password) {
        json(res, 400, { error: "Username and password are required." });
        return;
      }
      const result = await loginWithSupabase(supabase, identifier, password);
      json(res, 200, result);
      return;
    }

    const authUser = await getAuthedUser(supabase, req);

    if (action === "create-user") {
      if (authUser.email.toLowerCase() !== "soccom@parish.org") {
        json(res, 403, { error: "Insufficient permissions." });
        return;
      }

      const { full_name, username, email, role, password } = payload || {};
      if (!full_name || !email || !role || !password) {
        json(res, 400, { error: "All fields are required." });
        return;
      }
      const normalizedRole = normalizeRole(role);

      const { data: authCreate, error: authCreateError } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name, username, role: normalizedRole },
      });

      if (authCreateError || !authCreate.user) {
        json(res, 400, { error: authCreateError?.message || "Failed to create auth user." });
        return;
      }

      const profile = await upsertProfileRow(supabase, {
        full_name,
        email,
        password_hash: sha256(password),
        role: normalizedRole,
        username: username || null,
      });

      json(res, 201, profile);
      return;
    }

    if (action === "list-users") {
      const { data, error } = await supabase
        .from("users")
        .select("user_id, full_name, email, role, is_active, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      json(res, 200, (data || []).map((row) => ({ ...row, role: normalizeRole(row.role), username: null })));
      return;
    }

    if (action === "update-user") {
      const currentProfile = await ensureCurrentProfile(supabase, authUser);
      if (currentProfile.role !== "admin") {
        json(res, 403, { error: "Insufficient permissions." });
        return;
      }

      const { user_id, role, is_active } = payload || {};
      if (!user_id) {
        json(res, 400, { error: "user_id is required." });
        return;
      }

      const updates = {};
      if (role !== undefined) {
        updates.role = normalizeRole(role);
      }
      if (typeof is_active === "boolean") {
        updates.is_active = is_active;
      }
      if (!Object.keys(updates).length) {
        json(res, 400, { error: "No updates provided." });
        return;
      }

      const { data, error } = await supabase
        .from("users")
        .update(updates)
        .eq("user_id", Number(user_id))
        .select("user_id, full_name, email, role, is_active, created_at")
        .single();
      if (error || !data) {
        json(res, 400, { error: error?.message || "Failed to update user." });
        return;
      }

      json(res, 200, { ...data, role: normalizeRole(data.role), username: null });
      return;
    }

if (action === "approve-item") {
      const currentProfile = await ensureCurrentProfile(supabase, authUser);
      const { id } = payload || {};
      if (!id) {
        json(res, 400, { error: "id is required." });
        return;
      }
      const { data: item, error: itemError } = await supabase
        .from("inventory_items")
        .select("*")
        .eq("item_id", Number(id))
        .maybeSingle();
      if (itemError) throw itemError;
      if (!item) {
        json(res, 404, { error: "Item not found." });
        return;
      }
      const { data, error } = await supabase
        .from("inventory_items")
        .update({ status: "approved", approved_by: currentProfile.user_id, updated_at: new Date().toISOString() })
        .eq("item_id", Number(id))
        .select("*")
        .single();
      if (error || !data) {
        json(res, 400, { error: error?.message || "Failed to approve item." });
        return;
      }
      await supabase.from("inventory_ledger").insert({
        item_id: data.item_id,
        action_type: "approved",
        performed_by: currentProfile.user_id,
        notes: "Item approved.",
        previous_value: item,
        new_value: data,
      });
      if (item.submitted_by) {
        await supabase.from("notifications").insert({
          user_id: item.submitted_by,
          type: "approval",
          title: "Inventory item approved",
          message: `${currentProfile.full_name} approved ${item.item_name}.`,
          related_item_id: item.item_id,
        });
      }
      json(res, 200, data);
      return;
    }

if (action === "reject-item") {
      const currentProfile = await ensureCurrentProfile(supabase, authUser);
      const { id, reason } = payload || {};
      if (!id || !reason) {
        json(res, 400, { error: "id and reason are required." });
        return;
      }
      const { data: item, error: itemError } = await supabase
        .from("inventory_items")
        .select("*")
        .eq("item_id", Number(id))
        .maybeSingle();
      if (itemError) throw itemError;
      if (!item) {
        json(res, 404, { error: "Item not found." });
        return;
      }
      const { data, error } = await supabase
        .from("inventory_items")
        .update({ status: "rejected", rejected_reason: reason, updated_at: new Date().toISOString() })
        .eq("item_id", Number(id))
        .select("*")
        .single();
      if (error || !data) {
        json(res, 400, { error: error?.message || "Failed to reject item." });
        return;
      }
      await supabase.from("rejection_tickets").insert({ item_id: item.item_id, rejected_by: currentProfile.user_id, reason, status: "open" });
      await supabase.from("inventory_ledger").insert({
        item_id: item.item_id,
        action_type: "rejected",
        performed_by: currentProfile.user_id,
        notes: reason,
        previous_value: item,
        new_value: data,
      });
      if (item.submitted_by) {
        await supabase.from("notifications").insert({
          user_id: item.submitted_by,
          type: "rejection",
          title: "Inventory item rejected",
          message: `${currentProfile.full_name} rejected ${item.item_name}. Reason: ${reason}`,
          related_item_id: item.item_id,
        });
      }
      json(res, 200, data);
      return;
    }

if (action === "reprint-qr") {
      const currentProfile = await ensureCurrentProfile(supabase, authUser);
      const { id } = payload || {};
      if (!id) {
        json(res, 400, { error: "id is required." });
        return;
      }
      const { data: item, error: itemError } = await supabase
        .from("inventory_items")
        .select("*")
        .eq("item_id", Number(id))
        .maybeSingle();
      if (itemError) throw itemError;
      if (!item) {
        json(res, 404, { error: "Item not found." });
        return;
      }
      const qrCodeValue = item.qr_code_value || `ITEM-${item.item_id}`;
      const qrImage = await QRCode.toDataURL(`${publicSiteUrl}/api/qr/scan/${encodeURIComponent(qrCodeValue)}`, {
        type: "image/png",
        margin: 1,
        width: 300,
      });
      await supabase.from("inventory_ledger").insert({
        item_id: item.item_id,
        action_type: "qr_reprinted",
        performed_by: currentProfile.user_id,
        notes: "QR code reprinted.",
        previous_value: item,
        new_value: { ...item, qr_code_value: qrCodeValue },
      });
      json(res, 200, { qr_code_value: qrCodeValue, qr_image: qrImage, item });
      return;
    }

if (action === "list-notifications") {
      const currentProfile = await ensureCurrentProfile(supabase, authUser);
      const [notificationsRes, itemsRes] = await Promise.all([
        supabase.from("notifications").select("*").eq("user_id", currentProfile.user_id).order("created_at", { ascending: false }),
        supabase.from("inventory_items").select("item_id, item_name"),
      ]);
      if (notificationsRes.error) throw notificationsRes.error;
      if (itemsRes.error) throw itemsRes.error;
      const itemLookup = new Map((itemsRes.data || []).map((row) => [row.item_id, row.item_name]));
      json(res, 200, (notificationsRes.data || []).map((row) => ({
        ...row,
        item_name: row.related_item_id ? itemLookup.get(row.related_item_id) || null : null,
      })));
      return;
    }

if (action === "unread-notification-count") {
      const currentProfile = await ensureCurrentProfile(supabase, authUser);
      const { count, error } = await supabase
        .from("notifications")
        .select("notification_id", { count: "exact", head: true })
        .eq("user_id", currentProfile.user_id)
        .eq("is_read", false);
      if (error) throw error;
      json(res, 200, { count: count || 0 });
      return;
    }

if (action === "mark-notification-read") {
      const currentProfile = await ensureCurrentProfile(supabase, authUser);
      const { id } = payload || {};
      const { data, error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("notification_id", Number(id))
        .eq("user_id", currentProfile.user_id)
        .select("*")
        .single();
      if (error || !data) {
        json(res, 400, { error: error?.message || "Failed to mark notification as read." });
        return;
      }
      json(res, 200, data);
      return;
    }

if (action === "mark-all-notifications-read") {
      const currentProfile = await ensureCurrentProfile(supabase, authUser);
      const { error } = await supabase.from("notifications").update({ is_read: true }).eq("user_id", currentProfile.user_id);
      if (error) throw error;
      json(res, 200, { success: true });
      return;
    }

    if (action === "fetch-ledger") {
      const [ledgerRes, itemsRes, usersRes] = await Promise.all([
        supabase.from("inventory_ledger").select("*").order("created_at", { ascending: false }),
        supabase.from("inventory_items").select("item_id, item_name, category, status"),
        supabase.from("users").select("user_id, full_name, email, role, is_active, created_at"),
      ]);
      if (ledgerRes.error) throw ledgerRes.error;
      if (itemsRes.error) throw itemsRes.error;
      if (usersRes.error) throw usersRes.error;
      const itemLookup = new Map((itemsRes.data || []).map((row) => [row.item_id, row]));
      const userLookup = new Map((usersRes.data || []).map((row) => [row.user_id, row]));
      const rows = (ledgerRes.data || []).map((row) => {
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
        };
      });
      json(res, 200, rows);
      return;
    }

    if (action === "fetch-item-ledger") {
      const { itemId } = payload || {};
      const result = await supabase
        .from("inventory_ledger")
        .select("*")
        .eq("item_id", Number(itemId))
        .order("created_at", { ascending: false });
      if (result.error) throw result.error;
      json(res, 200, result.data || []);
      return;
    }

    if (action === "fetch-announcements") {
      const [announcementsRes, usersRes] = await Promise.all([
        supabase.from("announcements").select("*").order("created_at", { ascending: false }),
        supabase.from("users").select("user_id, full_name, email, role, is_active, created_at"),
      ]);
      if (announcementsRes.error) throw announcementsRes.error;
      if (usersRes.error) throw usersRes.error;
      const userLookup = new Map((usersRes.data || []).map((row) => [row.user_id, row]));
      json(res, 200, (announcementsRes.data || []).map((row) => ({
        ...row,
        posted_by_name: row.posted_by ? userLookup.get(row.posted_by)?.full_name || null : null,
      })));
      return;
    }

if (action === "create-announcement") {
      const currentProfile = await ensureCurrentProfile(supabase, authUser);
      const { title, body, is_pinned } = payload || {};
      const { data, error } = await supabase
        .from("announcements")
        .insert({ title, body, is_pinned: !!is_pinned, posted_by: currentProfile.user_id })
        .select("*")
        .single();
      if (error || !data) {
        json(res, 400, { error: error?.message || "Failed to create announcement." });
        return;
      }
      json(res, 201, data);
      return;
    }

    if (action === "update-announcement") {
      const { id, ...updates } = payload || {};
      const { data, error } = await supabase
        .from("announcements")
        .update(updates)
        .eq("announcement_id", Number(id))
        .select("*")
        .single();
      if (error || !data) {
        json(res, 400, { error: error?.message || "Failed to update announcement." });
        return;
      }
      json(res, 200, data);
      return;
    }

    if (action === "delete-announcement") {
      const { id } = payload || {};
      const { error } = await supabase.from("announcements").delete().eq("announcement_id", Number(id));
      if (error) throw error;
      json(res, 200, { success: true });
      return;
    }

if (action === "update-rejection-ticket") {
      const currentProfile = await ensureCurrentProfile(supabase, authUser);
      const { id, reason, status, decision } = payload || {};
      const { data: ticket, error: ticketError } = await supabase.from("rejection_tickets").select("*").eq("ticket_id", Number(id)).maybeSingle();
      if (ticketError) throw ticketError;
      if (!ticket) {
        json(res, 404, { error: "Ticket not found." });
        return;
      }
      const { data: item, error: itemError } = await supabase.from("inventory_items").select("*").eq("item_id", Number(ticket.item_id)).maybeSingle();
      if (itemError) throw itemError;
      if (!item) {
        json(res, 404, { error: "Item not found." });
        return;
      }

      let updatedTicket = ticket;
      if (reason || status) {
        const { data, error } = await supabase
          .from("rejection_tickets")
          .update({ ...(reason ? { reason } : {}), ...(status ? { status } : {}) })
          .eq("ticket_id", Number(id))
          .select("*")
          .single();
        if (error || !data) {
          json(res, 400, { error: error?.message || "Failed to update ticket." });
          return;
        }
        updatedTicket = data;
      }

if (decision === "approve") {
        await supabase.from("inventory_items").update({ status: "approved", approved_by: currentProfile.user_id, rejected_reason: null, updated_at: new Date().toISOString() }).eq("item_id", item.item_id);
        await supabase.from("rejection_tickets").update({ status: "resolved", resolved_at: new Date().toISOString() }).eq("ticket_id", Number(id));
        json(res, 200, { ...updatedTicket, status: "resolved" });
        return;
      }

      if (status === "resubmitted") {
        await supabase.from("inventory_items").update({ status: "pending", rejected_reason: null, updated_at: new Date().toISOString() }).eq("item_id", item.item_id);
        await supabase.from("rejection_tickets").update({ status: "resubmitted" }).eq("ticket_id", Number(id));
      }

      json(res, 200, updatedTicket);
      return;
    }

    if (action === "delete-rejection-ticket") {
      const { id } = payload || {};
      const { error } = await supabase.from("rejection_tickets").delete().eq("ticket_id", Number(id));
      if (error) throw error;
      json(res, 200, { success: true });
      return;
    }

    if (action === "create-item") {
      const currentProfile = await ensureCurrentProfile(supabase, authUser);
      const item = payload || {};
      const { data, error } = await supabase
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
          submitted_by: currentProfile.user_id,
          status: item.status || "pending",
        })
        .select("*")
        .single();

      if (error || !data) {
        json(res, 400, { error: error?.message || "Failed to create item." });
        return;
      }

      await supabase.from("inventory_ledger").insert({
        item_id: data.item_id,
        action_type: "created",
        performed_by: currentProfile.user_id,
        notes: "Item submitted to inventory.",
        previous_value: null,
        new_value: data,
      });

      if (item.photoDataUrl) {
        await supabase.from("item_images").insert({
          item_id: data.item_id,
          image_url: item.photoDataUrl,
          uploaded_by: currentProfile.user_id,
        });
      }

      const { data: users } = await supabase
        .from("users")
        .select("user_id, full_name, email, role, is_active, created_at");
      const [enriched] = normalizeItemRows([data], users || []);
      json(res, 201, enriched);
      return;
    }

    if (action === "upload-item-image") {
      const currentProfile = await ensureCurrentProfile(supabase, authUser);
      const { id, image_url } = payload || {};
      if (!id || !image_url) {
        json(res, 400, { error: "id and image_url are required." });
        return;
      }
      const { data, error } = await supabase
        .from("item_images")
        .insert({ item_id: Number(id), image_url, uploaded_by: currentProfile.user_id })
        .select("*")
        .single();
      if (error || !data) {
        json(res, 400, { error: error?.message || "Failed to upload item photo." });
        return;
      }
      await supabase.from("inventory_ledger").insert({
        item_id: Number(id),
        action_type: "image_added",
        performed_by: currentProfile.user_id,
        notes: "Image uploaded.",
        previous_value: null,
        new_value: data,
      });
      json(res, 201, data);
      return;
    }

    if (action === "list-items") {
      const [itemsRes, usersRes] = await Promise.all([
        supabase
          .from("inventory_items")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from("users").select("user_id, full_name, email, role, is_active, created_at"),
      ]);
      if (itemsRes.error) throw itemsRes.error;
      if (usersRes.error) throw usersRes.error;
      const imagesLookup = await fetchLatestImageLookup(supabase, (itemsRes.data || []).map((row) => row.item_id));
      json(res, 200, normalizeItemRows(itemsRes.data || [], usersRes.data || [], imagesLookup));
      return;
    }

    if (action === "list-rejection-tickets") {
      const params = payload || {};
      const [ticketsRes, itemsRes, usersRes] = await Promise.all([
        supabase
          .from("rejection_tickets")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from("inventory_items").select("item_id, item_name, category, submitted_by"),
        supabase.from("users").select("user_id, full_name, email, role, is_active, created_at"),
      ]);

      if (ticketsRes.error) throw ticketsRes.error;
      if (itemsRes.error) throw itemsRes.error;
      if (usersRes.error) throw usersRes.error;

      const itemLookup = new Map((itemsRes.data || []).map((row) => [row.item_id, row]));
      const userLookup = new Map((usersRes.data || []).map((row) => [row.user_id, row]));
      let rows = (ticketsRes.data || []).map((row) => {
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
        };
      });

const currentProfile = await ensureCurrentProfile(supabase, authUser);
      const isAdminOrApprover = currentProfile.email.toLowerCase() === "soccom@parish.org" || currentProfile.role === "admin" || currentProfile.role === "approver";
      if (!isAdminOrApprover) {
        rows = rows.filter((row) => String(row.submitted_by) === String(currentProfile.user_id));
      }

      const { status, contributor, category, startDate, endDate, search } = params;
      if (status) rows = rows.filter((row) => row.status === status);
      if (contributor) rows = rows.filter((row) => String(row.submitted_by) === String(contributor));
      if (category) rows = rows.filter((row) => row.category === category);
      if (startDate) rows = rows.filter((row) => row.created_at >= startDate);
      if (endDate) rows = rows.filter((row) => row.created_at <= endDate);
      if (search) {
        const q = String(search).toLowerCase();
        rows = rows.filter((row) =>
          [row.item_name, row.reason, row.rejected_by_name, row.submitted_by_name].some((value) => String(value || "").toLowerCase().includes(q)),
        );
      }

      json(res, 200, normalizeTicketRows(rows, usersRes.data || []));
      return;
    }

    json(res, 400, { error: `Unknown action: ${action}` });
  } catch (error) {
    json(res, error.statusCode || 500, { error: error.message || "Internal server error." });
  }
}
