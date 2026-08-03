import express from "express";
import { query } from "../db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";
import { recordLedgerEntry, sendNotification } from "../utils/ledger.js";

const router = express.Router();

router.get("/", authMiddleware, async (req, res, next) => {
  try {
    const { user_id, status, contributor, category, start_date, end_date, search } = req.query;
    const conditions = ["1=1"];
    const params = [];
    const add = (sql, value) => {
      params.push(value);
      conditions.push(sql.replace("$n", `$${params.length}`));
    };

    if (req.user.role === "admin" || req.user.role === "approver") {
      if (status) add("rt.status = $n", status);
      if (contributor) add("ii.submitted_by = $n", contributor);
      if (category) add("ii.category = $n", category);
      if (start_date) add("rt.created_at >= $n", start_date);
      if (end_date) add("rt.created_at <= $n", end_date);
      if (search) {
        params.push(`%${search}%`);
        const idx = params.length;
        conditions.push(`(ii.item_name ILIKE $${idx} OR rt.reason ILIKE $${idx} OR u.full_name ILIKE $${idx})`);
      }
      const result = await query(
        `SELECT rt.*, ii.item_name, ii.category, ii.submitted_by, sb.full_name AS submitted_by_name, u.full_name AS rejected_by_name
         FROM rejection_tickets rt
         LEFT JOIN inventory_items ii ON rt.item_id = ii.item_id
         LEFT JOIN users sb ON ii.submitted_by = sb.user_id
         LEFT JOIN users u ON rt.rejected_by = u.user_id
         WHERE ${conditions.join(" AND ")}
         ORDER BY rt.created_at DESC`,
        params,
      );
      return res.json(result.rows);
    }
    const userId = user_id || req.user.user_id;
    conditions.push("ii.submitted_by = $1");
    const result = await query(
      `SELECT rt.*, ii.item_name, ii.category, ii.submitted_by, sb.full_name AS submitted_by_name, u.full_name AS rejected_by_name
       FROM rejection_tickets rt
       LEFT JOIN inventory_items ii ON rt.item_id = ii.item_id
       LEFT JOIN users sb ON ii.submitted_by = sb.user_id
       LEFT JOIN users u ON rt.rejected_by = u.user_id
       WHERE ii.submitted_by = $1
       ORDER BY rt.created_at DESC`,
      [userId],
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.put("/:id", authMiddleware, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason, status, decision } = req.body;
    const ticketRes = await query("SELECT rt.*, ii.submitted_by FROM rejection_tickets rt LEFT JOIN inventory_items ii ON rt.item_id = ii.item_id WHERE rt.ticket_id = $1", [id]);
    if (!ticketRes.rows.length) return res.status(404).json({ error: "Ticket not found." });
    const ticket = ticketRes.rows[0];
    if (req.user.role === "contributor") {
      if (ticket.submitted_by !== req.user.user_id) {
        return res.status(403).json({ error: "Cannot edit this ticket." });
      }
      if (decision === "approve") {
        return res.status(403).json({ error: "You cannot approve your own ticket." });
      }
    }
    if (!reason && !status && !decision) return res.status(400).json({ error: "Reason, status, or decision required." });
    const updates = [];
    const params = [];
    let idx = 1;
    if (reason) {
      updates.push(`reason = $${idx++}`);
      params.push(reason);
    }
    if (status) {
      updates.push(`status = $${idx++}`);
      params.push(status);
    }
    params.push(id);
    const updatedRes = await query(`UPDATE rejection_tickets SET ${updates.join(", ")} WHERE ticket_id = $${idx} RETURNING *`, params);
    const updated = updatedRes.rows[0];
    const itemBefore = await query("SELECT * FROM inventory_items WHERE item_id = $1", [ticket.item_id]);
    const item = itemBefore.rows[0] || ticket;

    if (decision === "approve") {
      await query(
        `UPDATE inventory_items SET status = 'approved', approved_by = $1, rejected_reason = NULL, updated_at = now() WHERE item_id = $2`,
        [req.user.user_id, ticket.item_id],
      );
      await query(
        `UPDATE rejection_tickets SET status = 'resolved', resolved_at = now() WHERE ticket_id = $1`,
        [id],
      );
      await recordLedgerEntry({
        item_id: ticket.item_id,
        action_type: "approved",
        performed_by: req.user.user_id,
        notes: reason || "Decision reversed to approved.",
        previous_value: item,
        new_value: { ...item, status: "approved" },
      });
      return res.json({ ...updated, status: "resolved" });
    }

    if (status === "resubmitted") {
      await query("UPDATE inventory_items SET status = 'pending', rejected_reason = NULL, updated_at = now() WHERE item_id = $1", [ticket.item_id]);
      await query("UPDATE rejection_tickets SET status = 'resubmitted' WHERE ticket_id = $1", [id]);
      await recordLedgerEntry({
        item_id: ticket.item_id,
        action_type: "updated",
        performed_by: req.user.user_id,
        notes: reason || "Ticket resubmitted.",
        previous_value: item,
        new_value: { ...item, status: "pending" },
      });
    } else {
      await recordLedgerEntry({
        item_id: ticket.item_id,
        action_type: "updated",
        performed_by: req.user.user_id,
        notes: reason || `Status updated to ${status}`,
        previous_value: item,
        new_value: updated,
      });
    }
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", authMiddleware, requireRole(["approver", "admin"]), async (req, res, next) => {
  try {
    const { id } = req.params;
    const ticketRes = await query(
      "SELECT rt.*, ii.item_name FROM rejection_tickets rt LEFT JOIN inventory_items ii ON rt.item_id = ii.item_id WHERE rt.ticket_id = $1",
      [id],
    );
    if (!ticketRes.rows.length) return res.status(404).json({ error: "Ticket not found." });
    const ticket = ticketRes.rows[0];
    await query("DELETE FROM rejection_tickets WHERE ticket_id = $1", [id]);
    await recordLedgerEntry({
      item_id: ticket.item_id,
      action_type: "ticket_removed",
      performed_by: req.user.user_id,
      notes: `Removed rejection ticket ${id}.`,
      previous_value: ticket,
      new_value: null,
    });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
