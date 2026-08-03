import { createClient } from "@supabase/supabase-js";

const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const defaultAdminEmail = (process.env.VITE_DEFAULT_ADMIN_EMAIL || "soccom@parish.org").trim().toLowerCase();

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

async function getProfileByEmail(supabase, email) {
  const { data, error } = await supabase
    .from("users")
    .select("user_id, username, full_name, email, role, is_active, created_at")
    .eq("email", email)
    .maybeSingle();
  if (error) throw error;
  return data || null;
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

  const fallbackRole = email.toLowerCase() === defaultAdminEmail ? "admin" : "contributor";
  return upsertProfileRow(supabase, {
    full_name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || email.split("@")[0] || email,
    email,
    password_hash: "",
    role: fallbackRole,
    username: authUser.user_metadata?.username || null,
  });
}

function normalizeTicketRows(rows, users) {
  const lookup = new Map(users.map((user) => [user.user_id, user]));
  return rows.map((row) => ({
    ...row,
    submitted_by_name: lookup.get(row.submitted_by)?.full_name || null,
    rejected_by_name: lookup.get(row.rejected_by)?.full_name || null,
  }));
}

function parseQueryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    json(res, 405, { error: "Method not allowed." });
    return;
  }

  try {
    const supabase = createSupabaseClient();
    const authUser = await getAuthedUser(supabase, req);
    const currentProfile = await ensureCurrentProfile(supabase, authUser);
    const { status, contributor, category, startDate, endDate, search } = req.query;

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

    const isAdminOrApprover =
      currentProfile.email.toLowerCase() === defaultAdminEmail ||
      currentProfile.role === "admin" ||
      currentProfile.role === "approver";

    if (!isAdminOrApprover) {
      rows = rows.filter((row) => String(row.submitted_by) === String(currentProfile.user_id));
    }

    const parsedStatus = parseQueryValue(status);
    const parsedContributor = parseQueryValue(contributor);
    const parsedCategory = parseQueryValue(category);
    const parsedStartDate = parseQueryValue(startDate);
    const parsedEndDate = parseQueryValue(endDate);
    const parsedSearch = parseQueryValue(search);

    if (parsedStatus) rows = rows.filter((row) => row.status === parsedStatus);
    if (parsedContributor) rows = rows.filter((row) => String(row.submitted_by) === String(parsedContributor));
    if (parsedCategory) rows = rows.filter((row) => row.category === parsedCategory);
    if (parsedStartDate) rows = rows.filter((row) => row.created_at >= parsedStartDate);
    if (parsedEndDate) rows = rows.filter((row) => row.created_at <= parsedEndDate);
    if (parsedSearch) {
      const q = String(parsedSearch).toLowerCase();
      rows = rows.filter((row) =>
        [row.item_name, row.reason, row.rejected_by_name, row.submitted_by_name].some((value) =>
          String(value || "").toLowerCase().includes(q),
        ),
      );
    }

    json(res, 200, normalizeTicketRows(rows, usersRes.data || []));
  } catch (error) {
    console.error("[api/rejection-tickets] error", error);
    json(res, error.statusCode || 500, { error: error.message || "Internal server error." });
  }
}
