import express from "express";
import { query } from "../db.js";
import { authMiddleware, hashPassword, requireRole } from "../middleware/auth.js";

const router = express.Router();

router.get("/", authMiddleware, requireRole(["admin"]), async (req, res, next) => {
  try {
    const result = await query(
      `SELECT user_id, full_name, email, role, is_active, created_at
       FROM users
       ORDER BY created_at DESC`,
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.post("/", authMiddleware, requireRole(["admin"]), async (req, res, next) => {
  try {
    const { full_name, username, email, role, password, confirm_password } = req.body;
    if (!full_name || !username || !email || !role || !password || !confirm_password) {
      return res.status(400).json({ error: "All fields are required." });
    }
    if (password !== confirm_password) {
      return res.status(400).json({ error: "Passwords do not match." });
    }
    const existing = await query(
      "SELECT user_id FROM users WHERE email = $1 OR username = $2",
      [email, username],
    );
    if (existing.rows.length) {
      return res.status(409).json({ error: "An account with that email or username already exists." });
    }
    const normalizedRole = role === "user" ? "contributor" : role;
    const created = await query(
      `INSERT INTO users (full_name, username, email, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, $5, true)
       RETURNING user_id, username, full_name, email, role, is_active, created_at`,
      [full_name, username, email, hashPassword(password), normalizedRole],
    );
    res.status(201).json(created.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.put("/:id", authMiddleware, requireRole(["admin"]), async (req, res, next) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId)) {
      return res.status(400).json({ error: "Invalid user id." });
    }

    const { role, is_active } = req.body;
    const updates = [];
    const values = [];

    if (role !== undefined) {
      const normalizedRole = role === "user" ? "contributor" : role;
      if (!(["admin", "approver", "contributor"].includes(normalizedRole))) {
        return res.status(400).json({ error: "Invalid role." });
      }
      updates.push(`role = $${values.length + 1}`);
      values.push(normalizedRole);
    }

    if (typeof is_active === "boolean") {
      updates.push(`is_active = $${values.length + 1}`);
      values.push(is_active);
    }

    if (!updates.length) {
      return res.status(400).json({ error: "No updates provided." });
    }

    values.push(userId);
    const result = await query(
      `UPDATE users
       SET ${updates.join(", ")}
       WHERE user_id = $${values.length}
       RETURNING user_id, username, full_name, email, role, is_active, created_at`,
      values,
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: "User not found." });
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

export default router;