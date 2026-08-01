import express from "express";
import { query } from "../db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";
import { notifyAllActiveUsers } from "../utils/ledger.js";

const router = express.Router();

router.get("/", authMiddleware, async (req, res, next) => {
  try {
    const announcements = await query("SELECT a.*, u.full_name AS posted_by_name FROM announcements a LEFT JOIN users u ON a.posted_by = u.user_id ORDER BY a.is_pinned DESC, a.created_at DESC");
    res.json(announcements.rows);
  } catch (error) {
    next(error);
  }
});

router.post("/", authMiddleware, requireRole(["admin"]), async (req, res, next) => {
  try {
    const { title, body, is_pinned } = req.body;
    if (!title || !body) return res.status(400).json({ error: "Title and body are required." });
    const announcement = await query(
      `INSERT INTO announcements (title, body, posted_by, is_pinned) VALUES ($1,$2,$3,$4) RETURNING *`,
      [title, body, req.user.user_id, !!is_pinned],
    );
    await notifyAllActiveUsers({
      type: "announcement",
      title: `New announcement: ${title}`,
      message: body,
      related_item_id: null,
    });
    res.status(201).json(announcement.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.put("/:id", authMiddleware, requireRole(["admin"]), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { title, body, is_pinned } = req.body;
    const existing = await query("SELECT * FROM announcements WHERE announcement_id = $1", [id]);
    if (!existing.rows.length) return res.status(404).json({ error: "Announcement not found." });
    if (existing.rows[0].posted_by !== req.user.user_id) {
      return res.status(403).json({ error: "You can only edit your own announcements." });
    }
    const updated = await query(
      `UPDATE announcements
       SET title = COALESCE($1, title),
           body = COALESCE($2, body),
           is_pinned = COALESCE($3, is_pinned)
       WHERE announcement_id = $4
       RETURNING *`,
      [title || null, body || null, typeof is_pinned === "boolean" ? is_pinned : null, id],
    );
    res.json(updated.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", authMiddleware, requireRole(["admin"]), async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await query("SELECT * FROM announcements WHERE announcement_id = $1", [id]);
    if (!existing.rows.length) return res.status(404).json({ error: "Announcement not found." });
    if (existing.rows[0].posted_by !== req.user.user_id) {
      return res.status(403).json({ error: "You can only delete your own announcements." });
    }
    await query("DELETE FROM announcements WHERE announcement_id = $1", [id]);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
