import express from "express";
import { query } from "../db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";
import { recordLedgerEntry, sendNotification } from "../utils/ledger.js";
import QRCode from "qrcode";
import { jsPDF } from "jspdf";
import ExcelJS from "exceljs";

const PUBLIC_SITE_URL = (process.env.PUBLIC_SITE_URL || process.env.VITE_PUBLIC_SITE_URL || "https://www.hjmpinventory.me").replace(/\/$/, "");

const router = express.Router();

function getPublicSiteUrl() {
  return PUBLIC_SITE_URL;
}

function buildQrScanUrl(code) {
  return `${getPublicSiteUrl()}/api/qr/scan/${encodeURIComponent(code)}`;
}

router.get("/", authMiddleware, async (req, res, next) => {
  try {
    const { status, category, submitted_by } = req.query;
    const conditions = ["1=1"];
    const params = [];
    if (status) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (category) {
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }
    if (submitted_by) {
      params.push(submitted_by);
      conditions.push(`submitted_by = $${params.length}`);
    }
    const result = await query(
      `SELECT ii.*, 
              sb.full_name AS submitted_by_name,
              cu.full_name AS custodian_name,
              ap.full_name AS approver_name,
              img.image_url AS image_url
       FROM inventory_items ii
       LEFT JOIN users sb ON ii.submitted_by = sb.user_id
       LEFT JOIN users cu ON ii.custodian_id = cu.user_id
       LEFT JOIN users ap ON ii.approved_by = ap.user_id
       LEFT JOIN LATERAL (
         SELECT image_url
         FROM item_images
         WHERE item_id = ii.item_id
         ORDER BY uploaded_at DESC
         LIMIT 1
       ) img ON TRUE
       WHERE ${conditions.join(" AND ")}
       ORDER BY ii.created_at DESC`,
      params,
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.get("/printable-qr", authMiddleware, async (req, res, next) => {
  try {
    const isAdmin = req.user.role === "admin";
    const result = await query(
      `SELECT * FROM inventory_items
       WHERE status = 'approved'
       ${isAdmin ? "" : "AND submitted_by = $1"}
       ORDER BY created_at DESC`,
      isAdmin ? [] : [req.user.user_id],
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.get("/:id", authMiddleware, async (req, res, next) => {
  try {
    const { id } = req.params;
    const item = await query(
      `SELECT ii.*, 
              sb.full_name AS submitted_by_name,
              cu.full_name AS custodian_name,
              ap.full_name AS approver_name,
              img.image_url AS image_url
       FROM inventory_items ii
       LEFT JOIN users sb ON ii.submitted_by = sb.user_id
       LEFT JOIN users cu ON ii.custodian_id = cu.user_id
       LEFT JOIN users ap ON ii.approved_by = ap.user_id
       LEFT JOIN LATERAL (
         SELECT image_url
         FROM item_images
         WHERE item_id = ii.item_id
         ORDER BY uploaded_at DESC
         LIMIT 1
       ) img ON TRUE
       WHERE ii.item_id = $1`,
      [id],
    );
    if (!item.rows.length) return res.status(404).json({ error: "Item not found" });
    res.json(item.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.post("/", authMiddleware, requireRole(["contributor", "approver", "admin"]), async (req, res, next) => {
  try {
    const { item_name, category, description, condition, location, custodian_id, date_acquired, qr_code_value } = req.body;
    const submitted_by = req.user.user_id;
    const result = await query(
      `INSERT INTO inventory_items
        (item_name, category, description, condition, location, custodian_id, date_acquired, qr_code_value, submitted_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [item_name, category, description, condition, location, custodian_id, date_acquired, qr_code_value || null, submitted_by],
    );
    const item = result.rows[0];
    await recordLedgerEntry({
      item_id: item.item_id,
      action_type: "created",
      performed_by: submitted_by,
      notes: "Item submitted to inventory.",
      previous_value: null,
      new_value: item,
    });
    res.status(201).json(item);
  } catch (error) {
    next(error);
  }
});

router.put("/:id", authMiddleware, requireRole(["contributor", "approver", "admin"]), async (req, res, next) => {
  try {
    const { id } = req.params;
    const currentItemRes = await query("SELECT * FROM inventory_items WHERE item_id = $1", [id]);
    if (!currentItemRes.rows.length) return res.status(404).json({ error: "Item not found." });
    const currentItem = currentItemRes.rows[0];
    const updates = req.body;
    const fields = [];
    const params = [];
    let idx = 1;
    const allowed = ["item_name", "category", "description", "condition", "location", "custodian_id", "date_acquired", "status", "rejected_reason"];
    for (const key of allowed) {
      if (key in updates) {
        params.push(updates[key]);
        fields.push(`${key} = $${idx}`);
        idx += 1;
      }
    }
    if (!fields.length) return res.status(400).json({ error: "No allowed fields provided." });
    params.push(new Date());
    params.push(id);
    const updated = await query(
      `UPDATE inventory_items SET ${fields.join(", ")}, updated_at = $${idx} WHERE item_id = $${idx + 1} RETURNING *`,
      params,
    );
    const actionType = fields.some((field) => field.startsWith("location =")) ? "moved" : "updated";
    await recordLedgerEntry({
      item_id: Number(id),
      action_type: actionType,
      performed_by: req.user.user_id,
      notes: "Item metadata edited.",
      previous_value: currentItem,
      new_value: updated.rows[0],
    });
    res.json(updated.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.post("/:id/approve", authMiddleware, requireRole(["approver", "admin"]), async (req, res, next) => {
  try {
    const { id } = req.params;
    const itemRes = await query("SELECT * FROM inventory_items WHERE item_id = $1", [id]);
    if (!itemRes.rows.length) return res.status(404).json({ error: "Item not found." });
    const item = itemRes.rows[0];
    const qrValue = item.qr_code_value || `ITEM-${id}`;
    const approved = await query(
      `UPDATE inventory_items SET status = 'approved', approved_by = $1, qr_code_value = $2, updated_at = now() WHERE item_id = $3 RETURNING *`,
      [req.user.user_id, qrValue, id],
    );
    const updated = approved.rows[0];
    await recordLedgerEntry({
      item_id: Number(id),
      action_type: "approved",
      performed_by: req.user.user_id,
      notes: "Item approved.",
      previous_value: item,
      new_value: updated,
    });
    await sendNotification({
      user_id: item.submitted_by,
      type: "approval",
      title: "Inventory item approved",
      message: `${req.user.full_name} approved ${item.item_name}.`,
      related_item_id: item.item_id,
    });
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

router.post("/:id/reject", authMiddleware, requireRole(["approver", "admin"]), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    if (!reason) return res.status(400).json({ error: "Rejection reason is required." });
    const itemRes = await query("SELECT * FROM inventory_items WHERE item_id = $1", [id]);
    if (!itemRes.rows.length) return res.status(404).json({ error: "Item not found." });
    const item = itemRes.rows[0];
    const rejected = await query(
      `UPDATE inventory_items SET status = 'rejected', rejected_reason = $1, updated_at = now() WHERE item_id = $2 RETURNING *`,
      [reason, id],
    );
    const updated = rejected.rows[0];
    await recordLedgerEntry({
      item_id: Number(id),
      action_type: "rejected",
      performed_by: req.user.user_id,
      notes: reason,
      previous_value: item,
      new_value: updated,
    });
    await query(
      `INSERT INTO rejection_tickets (item_id, rejected_by, reason, status) VALUES ($1,$2,$3,'open')`,
      [id, req.user.user_id, reason],
    );
    await sendNotification({
      user_id: item.submitted_by,
      type: "rejection",
      title: "Inventory item rejected",
      message: `${req.user.full_name} rejected ${item.item_name}. Reason: ${reason}`,
      related_item_id: Number(id),
    });
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

router.get("/:id/images", authMiddleware, async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await query("SELECT * FROM item_images WHERE item_id = $1 ORDER BY uploaded_at DESC", [id]);
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.post("/:id/images", authMiddleware, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { image_url } = req.body;
    if (!image_url) return res.status(400).json({ error: "image_url is required." });
    const result = await query(
      `INSERT INTO item_images (item_id, image_url, uploaded_by) VALUES ($1,$2,$3) RETURNING *`,
      [id, image_url, req.user.user_id],
    );
    await recordLedgerEntry({
      item_id: Number(id),
      action_type: "image_added",
      performed_by: req.user.user_id,
      notes: "Image uploaded.",
      previous_value: null,
      new_value: result.rows[0],
    });
    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.get("/:id/qr-image", authMiddleware, async (req, res, next) => {
  try {
    const { id } = req.params;
    const itemRes = await query("SELECT * FROM inventory_items WHERE item_id = $1", [id]);
    if (!itemRes.rows.length) return res.status(404).json({ error: "Item not found." });
    const item = itemRes.rows[0];
    const value = buildQrScanUrl(req, item.qr_code_value || `ITEM-${id}`);
    const qr = await QRCode.toDataURL(value, { type: "image/png", margin: 1, width: 300 });
    const base64Data = qr.split(",")[1];
    const buffer = Buffer.from(base64Data, "base64");
    res.setHeader("Content-Type", "image/png");
    res.send(buffer);
  } catch (error) {
    next(error);
  }
});

router.post("/:id/qr-reprint", authMiddleware, async (req, res, next) => {
  try {
    const { id } = req.params;
    const itemRes = await query("SELECT * FROM inventory_items WHERE item_id = $1", [id]);
    if (!itemRes.rows.length) return res.status(404).json({ error: "Item not found." });
    const item = itemRes.rows[0];
    const scanValue = item.qr_code_value || `ITEM-${id}`;
    const value = buildQrScanUrl(req, scanValue);
    const qr = await QRCode.toDataURL(value, { type: "image/png", margin: 1, width: 300 });
    await recordLedgerEntry({
      item_id: Number(id),
      action_type: "qr_reprinted",
      performed_by: req.user.user_id,
      notes: "QR code reprinted.",
      previous_value: item,
      new_value: { ...item, qr_code_value: scanValue },
    });
    res.json({ qr_code_value: scanValue, qr_image: qr, item });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/pdf", authMiddleware, async (req, res, next) => {
  try {
    const { id } = req.params;
    const itemRes = await query("SELECT ii.*, u.full_name as custodian_name, a.full_name as approver_name FROM inventory_items ii LEFT JOIN users u ON ii.custodian_id = u.user_id LEFT JOIN users a ON ii.approved_by = a.user_id WHERE ii.item_id = $1", [id]);
    if (!itemRes.rows.length) return res.status(404).json({ error: "Item not found" });
    const item = itemRes.rows[0];
    const ledgerRes = await query("SELECT * FROM inventory_ledger WHERE item_id = $1 ORDER BY created_at DESC LIMIT 5", [id]);
    const imagesRes = await query("SELECT * FROM item_images WHERE item_id = $1 ORDER BY uploaded_at DESC", [id]);
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const margin = 16;
    const width = doc.internal.pageSize.getWidth() - margin * 2;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("Parish Inventory Item Detail", margin, 24);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toLocaleString()}`, margin, 30);
    doc.setFontSize(12);
    doc.text(`Item: ${item.item_name}`, margin, 40);
    doc.setFontSize(10);
    doc.text(`Category: ${item.category || "—"}`, margin, 46);
    doc.text(`Condition: ${item.condition || "—"}`, margin + width / 2, 46);
    doc.text(`Location: ${item.location || "—"}`, margin, 52);
    doc.text(`Date acquired: ${item.date_acquired || "—"}`, margin + width / 2, 52);
    doc.text(`Custodian: ${item.custodian_name || "—"}`, margin, 58);
    doc.text(`Status: ${item.status || "—"}`, margin + width / 2, 58);
    doc.text(`Approver: ${item.approver_name || "—"}`, margin, 64);
    doc.text(`Approved at: ${item.updated_at || "—"}`, margin + width / 2, 64);
    const qrData = buildQrScanUrl(req, item.qr_code_value || `ITEM-${id}`);
    const qrImage = await QRCode.toDataURL(qrData, { type: "image/png", margin: 1, width: 180 });
    doc.addImage(qrImage, "PNG", margin, 70, 34, 34);
    doc.setFontSize(10);
    doc.text(`Description:`, margin + 42, 74);
    doc.setFont("helvetica", "normal");
    doc.text(item.description || "No description provided.", margin + 42, 79, { maxWidth: width - 42 });
    doc.setFont("helvetica", "bold");
    doc.text(`Ledger (last 5 actions)`, margin, 118);
    doc.setFont("helvetica", "normal");
    let y = 124;
    for (const entry of ledgerRes.rows) {
      doc.text(
        `${new Date(entry.created_at).toLocaleDateString()} ${entry.action_type.toUpperCase()} — ${entry.notes || ""}`,
        margin,
        y,
        { maxWidth: width },
      );
      y += 6;
      if (y > 280) {
        doc.addPage();
        y = 20;
      }
    }
    if (imagesRes.rows.length) {
      doc.addPage();
      doc.setFont("helvetica", "bold");
      doc.text("Attached Photos", margin, 24);
      let ix = margin;
      let iy = 32;
      for (const image of imagesRes.rows.slice(0, 4)) {
        if (typeof image.image_url === "string" && image.image_url.startsWith("data:image/")) {
          doc.addImage(image.image_url, ix, iy, 80, 60);
          ix += 90;
          if (ix + 90 > doc.internal.pageSize.getWidth() - margin) {
            ix = margin;
            iy += 70;
          }
        }
      }
    }
    const buffer = doc.output("arraybuffer");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="item-${id}-detail.pdf"`);
    res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
});

export default router;
