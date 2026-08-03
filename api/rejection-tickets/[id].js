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

async function insertLedgerEntry(supabase, entry) {
  await supabase.from("inventory_ledger").insert({
    item_id: entry.item_id,
    action_type: entry.action_type,
    performed_by: entry.performed_by,
    notes: entry.notes || null,
    previous_value: entry.previous_value ?? null,
    new_value: entry.new_value ?? null,
  });
}

function parseQueryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function handler(req, res) {
  const id = String(req.query.id || "").trim();
  if (!id) {
    json(res, 400, { error: "Ticket id is required." });
    return;
  }

  if (req.method !== "PUT" && req.method !== "DELETE") {
    json(res, 405, { error: "Method not allowed." });
    return;
  }

  try {
    const supabase = createSupabaseClient();
    const authUser = await getAuthedUser(supabase, req);
    const currentProfile = await ensureCurrentProfile(supabase, authUser);
    const ticketRes = await supabase.from("rejection_tickets").select("*").eq("ticket_id", Number(id)).maybeSingle();
    if (ticketRes.error) throw ticketRes.error;
    if (!ticketRes.data) {
      json(res, 404, { error: "Ticket not found." });
      return;
    }

    const ticket = ticketRes.data;
    const itemRes = await supabase.from("inventory_items").select("*").eq("item_id", ticket.item_id).maybeSingle();
    if (itemRes.error) throw itemRes.error;
    if (!itemRes.data) {
      json(res, 404, { error: "Item not found." });
      return;
    }

    const item = itemRes.data;

    if (req.method === "PUT") {
      const { reason, status, decision } = req.body || {};
      if (currentProfile.role === "contributor" && item.submitted_by !== currentProfile.user_id) {
        json(res, 403, { error: "Cannot edit this ticket." });
        return;
      }
      if (!reason && !status && decision !== "approve") {
        json(res, 400, { error: "Reason, status, or decision required." });
        return;
      }

      let updatedTicket = ticket;
      if (reason || status) {
        const { data, error } = await supabase
          .from("rejection_tickets")
          .update({
            ...(reason ? { reason } : {}),
            ...(status ? { status } : {}),
          })
          .eq("ticket_id", Number(id))
          .select("*")
          .single();

        if (error) throw error;
        if (data) updatedTicket = data;
      }

      if (decision === "approve") {
        await supabase
          .from("inventory_items")
          .update({
            status: "approved",
            approved_by: currentProfile.user_id,
            rejected_reason: null,
            updated_at: new Date().toISOString(),
          })
          .eq("item_id", item.item_id);

        const { error: ticketUpdateError } = await supabase
          .from("rejection_tickets")
          .update({ status: "resolved", resolved_at: new Date().toISOString() })
          .eq("ticket_id", Number(id));
        if (ticketUpdateError) throw ticketUpdateError;

        await insertLedgerEntry(supabase, {
          item_id: item.item_id,
          action_type: "approved",
          performed_by: currentProfile.user_id,
          notes: reason || "Decision reversed to approved.",
          previous_value: item,
          new_value: { ...item, status: "approved" },
        });

        json(res, 200, { ...updatedTicket, status: "resolved" });
        return;
      }

      if (status === "resubmitted") {
        await supabase
          .from("inventory_items")
          .update({ status: "pending", rejected_reason: null, updated_at: new Date().toISOString() })
          .eq("item_id", item.item_id);

        const { error: ticketUpdateError } = await supabase
          .from("rejection_tickets")
          .update({ status: "resubmitted" })
          .eq("ticket_id", Number(id));
        if (ticketUpdateError) throw ticketUpdateError;

        await insertLedgerEntry(supabase, {
          item_id: item.item_id,
          action_type: "updated",
          performed_by: currentProfile.user_id,
          notes: reason || "Ticket resubmitted.",
          previous_value: item,
          new_value: { ...item, status: "pending" },
        });
      } else {
        await insertLedgerEntry(supabase, {
          item_id: item.item_id,
          action_type: "updated",
          performed_by: currentProfile.user_id,
          notes: reason || `Status updated to ${status}`,
          previous_value: item,
          new_value: updatedTicket,
        });
      }

      json(res, 200, updatedTicket);
      return;
    }

    if (req.method === "DELETE") {
      if (currentProfile.role !== "admin" && currentProfile.role !== "approver") {
        json(res, 403, { error: "Insufficient permissions." });
        return;
      }

      const { error: deleteError } = await supabase
        .from("rejection_tickets")
        .delete()
        .eq("ticket_id", Number(id));
      if (deleteError) throw deleteError;

      await insertLedgerEntry(supabase, {
        item_id: item.item_id,
        action_type: "ticket_removed",
        performed_by: currentProfile.user_id,
        notes: `Removed rejection ticket ${id}.`,
        previous_value: ticket,
        new_value: null,
      });

      json(res, 200, { success: true });
      return;
    }
  } catch (error) {
    console.error("[api/rejection-tickets/[id]] error", error);
    json(res, error.statusCode || 500, { error: error.message || "Internal server error." });
  }
}
