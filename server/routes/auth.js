import express from "express";
import { query } from "../db.js";
import { authMiddleware, createSession, deleteSession, verifyUser } from "../middleware/auth.js";

const router = express.Router();

router.post("/login", async (req, res, next) => {
  try {
    const { username, email, password } = req.body;
    const identifier = username || email;
    if (!identifier || !password) {
      return res.status(400).json({ error: "Username and password are required." });
    }
    const user = await verifyUser(identifier, password);
    if (!user) {
      return res.status(401).json({ error: "Invalid credentials." });
    }
    const token = await createSession(user);
    res.json({
      token,
      user: {
        user_id: user.user_id,
        full_name: user.full_name,
        email: user.email,
        role: user.role === "contributor" ? "user" : user.role,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.post("/logout", authMiddleware, async (req, res) => {
  const token = req.token;
  if (token) {
    deleteSession(token);
  }
  res.json({ success: true });
});

router.get("/session", authMiddleware, async (req, res) => {
  res.json({ user: req.user });
});

export default router;
