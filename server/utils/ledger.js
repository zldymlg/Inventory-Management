import { query } from "../db.js";

export async function recordLedgerEntry({ item_id, action_type, performed_by, notes, previous_value, new_value }) {
  await query(
    `INSERT INTO inventory_ledger
      (item_id, action_type, performed_by, notes, previous_value, new_value)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [item_id, action_type, performed_by, notes || null, previous_value || null, new_value || null],
  );
}

export async function sendNotification({ user_id, type, title, message, related_item_id }) {
  await query(
    `INSERT INTO notifications
      (user_id, type, title, message, related_item_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [user_id, type, title, message, related_item_id || null],
  );
}

export async function notifyAllActiveUsers({ type, title, message, related_item_id }) {
  const result = await query("SELECT user_id FROM users WHERE is_active = true");
  await Promise.all(
    result.rows.map((row) =>
      query(
        `INSERT INTO notifications (user_id, type, title, message, related_item_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [row.user_id, type, title, message, related_item_id || null],
      ),
    ),
  );
}

export async function notifyRoles({ roles, type, title, message, related_item_id }) {
  const result = await query(
    "SELECT user_id FROM users WHERE is_active = true AND role = ANY($1::text[])",
    [roles],
  );
  await Promise.all(
    result.rows.map((row) =>
      query(
        `INSERT INTO notifications (user_id, type, title, message, related_item_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [row.user_id, type, title, message, related_item_id || null],
      ),
    ),
  );
}
