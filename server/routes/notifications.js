import express from "express";
import { query } from "../db.js";
import { authMiddleware } from "../middleware/auth.js";

const router = express.Router();

router.get("/", authMiddleware, async (req, res, next) => {
  try {
    const { user_id } = req.query;
    const uid = user_id || req.user.user_id;
    const notifications = await query(
      `SELECT n.*, ii.item_name
       FROM notifications n
       LEFT JOIN inventory_items ii ON n.related_item_id = ii.item_id
       WHERE n.user_id = $1
       ORDER BY n.created_at DESC
       LIMIT 200`,
      [uid],
    );
    res.json(notifications.rows);
  } catch (error) {
    next(error);
  }
});

router.put("/:id/read", authMiddleware, async (req, res, next) => {
  try {
    const { id } = req.params;
    const updated = await query("UPDATE notifications SET is_read = true WHERE notification_id = $1 RETURNING *", [id]);
    if (!updated.rows.length) return res.status(404).json({ error: "Notification not found." });
    res.json(updated.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.get("/unread-count", authMiddleware, async (req, res, next) => {
  try {
    const result = await query("SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND is_read = false", [req.user.user_id]);
    res.json({ count: Number(result.rows[0].count) });
  } catch (error) {
    next(error);
  }
});

router.put("/read-all", authMiddleware, async (req, res, next) => {
  try {
    await query("UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false", [req.user.user_id]);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
