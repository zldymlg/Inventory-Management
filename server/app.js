import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { authMiddleware, authOptional } from "./middleware/auth.js";
import { errorHandler } from "./middleware/errorHandler.js";
import authRoutes from "./routes/auth.js";
import itemRoutes from "./routes/items.js";
import userRoutes from "./routes/users.js";
import ledgerRoutes from "./routes/ledger.js";
import rejectRoutes from "./routes/rejectionTickets.js";
import notificationsRoutes from "./routes/notifications.js";
import announcementsRoutes from "./routes/announcements.js";
import reportsRoutes from "./routes/reports.js";
import qrRoutes from "./routes/qr.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use("/api/auth", authRoutes);
app.use("/api/items", itemRoutes);
app.use("/api/users", userRoutes);
app.use("/api/ledger", ledgerRoutes);
app.use("/api/rejection-tickets", rejectRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/announcements", announcementsRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/qr", qrRoutes);

app.get("/health", (req, res) => res.json({ status: "ok" }));

app.use(errorHandler);

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
