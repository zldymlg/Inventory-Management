import express from "express";
import QRCode from "qrcode";
import { query } from "../db.js";
import { authMiddleware } from "../middleware/auth.js";

const PUBLIC_SITE_URL = (process.env.PUBLIC_SITE_URL || process.env.VITE_PUBLIC_SITE_URL || "https://www.hjmpinventory.me").replace(/\/$/, "");

const router = express.Router();

function getPublicSiteUrl() {
  return PUBLIC_SITE_URL;
}

router.get("/scan/:code", async (req, res, next) => {
  try {
    const { code } = req.params;
    const itemRes = await query(
      `SELECT ii.*, sb.full_name AS submitted_by_name, cu.full_name AS custodian_name, ap.full_name AS approver_name
       FROM inventory_items ii
       LEFT JOIN users sb ON ii.submitted_by = sb.user_id
       LEFT JOIN users cu ON ii.custodian_id = cu.user_id
       LEFT JOIN users ap ON ii.approved_by = ap.user_id
       WHERE ii.qr_code_value = $1 OR ii.item_name = $1
       LIMIT 1`,
      [code],
    );

    if (!itemRes.rows.length) {
      res.status(404).send(renderPage("Item not found", "The scanned QR code could not be matched to an inventory item."));
      return;
    }

    const item = itemRes.rows[0];
    const imageRes = await query("SELECT image_url FROM item_images WHERE item_id = $1 ORDER BY uploaded_at DESC LIMIT 1", [item.item_id]);
    const imageUrl = imageRes.rows[0]?.image_url || "";
    const scanUrl = `${getPublicSiteUrl()}/api/qr/scan/${encodeURIComponent(item.qr_code_value || item.item_name)}`;
    const qrImage = await QRCode.toDataURL(scanUrl, { type: "image/png", margin: 1, width: 220 });

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(renderItemPage({ item, imageUrl, qrImage }));
  } catch (error) {
    next(error);
  }
});

router.get("/:id", authMiddleware, async (req, res, next) => {
  try {
    const { id } = req.params;
    const itemRes = await query("SELECT * FROM inventory_items WHERE item_id = $1", [id]);
    if (!itemRes.rows.length) return res.status(404).json({ error: "Item not found." });
    const item = itemRes.rows[0];
    const data = `${getPublicSiteUrl()}/api/qr/scan/${encodeURIComponent(item.qr_code_value || `ITEM-${id}`)}`;
    const qr = await QRCode.toDataURL(data, { type: "image/png", margin: 1, width: 300 });
    const base64Data = qr.split(",")[1];
    const buffer = Buffer.from(base64Data, "base64");
    res.setHeader("Content-Type", "image/png");
    res.send(buffer);
  } catch (error) {
    next(error);
  }
});

router.get("/printable-qr", authMiddleware, async (req, res, next) => {
  try {
    const params = [req.user.user_id];
    const isAdmin = req.user.role === "admin";
    const result = await query(
      `SELECT * FROM inventory_items
       WHERE status = 'approved'
       ${isAdmin ? "" : "AND submitted_by = $1"}
       ORDER BY item_id DESC`,
      isAdmin ? [] : params,
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

function renderPage(title, body) {
  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>${escapeHtml(title)}</title><style>${baseStyles()}</style></head><body><main class="shell"><section class="card"><p class="eyebrow">Parish Inventory</p><h1>${escapeHtml(title)}</h1><p class="subtle">${escapeHtml(body)}</p></section></main></body></html>`;
}

function renderItemPage({ item, imageUrl, qrImage }) {
  const fields = [
    ["Item", item.item_name],
    ["Code", item.qr_code_value || `ITEM-${item.item_id}`],
    ["Category", item.category || "Uncategorized"],
    ["Location", item.location || "Unknown"],
    ["Condition", item.condition || "—"],
    ["Status", item.status || "—"],
    ["Submitted by", item.submitted_by_name || "—"],
    ["Custodian", item.custodian_name || "—"],
    ["Approver", item.approver_name || "—"],
  ];

  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>${escapeHtml(item.item_name)}</title><style>${baseStyles()}</style></head><body><main class="shell"><section class="card"><div class="hero">${imageUrl ? `<img class="photo" src="${escapeAttr(imageUrl)}" alt="${escapeAttr(item.item_name)}"/>` : `<div class="photo placeholder">No photo</div>`}<div><p class="eyebrow">Inventory Item</p><h1>${escapeHtml(item.item_name)}</h1><p class="subtle">Scanned from QR code</p></div></div><div class="grid">${fields.map(([label, value]) => `<div class="field"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value || "—")}</strong></div>`).join("")}</div><div class="qr"><img src="${qrImage}" alt="QR code"/><p>${escapeHtml(item.qr_code_value || `ITEM-${item.item_id}`)}</p></div></section></main></body></html>`;
}

function baseStyles() {
  return `:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,sans-serif;background:linear-gradient(180deg,#f7f4ee 0%,#ffffff 100%);color:#111}.shell{min-height:100vh;display:grid;place-items:center;padding:24px}.card{width:min(980px,100%);background:#fff;border:1px solid #e6e2da;border-radius:20px;padding:24px;box-shadow:0 24px 80px rgba(17,17,17,.08)}.hero{display:grid;grid-template-columns:160px 1fr;gap:20px;align-items:center;margin-bottom:24px}.photo{width:160px;height:160px;border-radius:18px;object-fit:cover;border:1px solid #e6e2da;background:#f6f6f6}.placeholder{display:grid;place-items:center;color:#7a7368;font-size:14px}.eyebrow{text-transform:uppercase;letter-spacing:.16em;font-size:11px;color:#7a7368;margin:0 0 8px}.subtle{color:#6d665d;margin:8px 0 0}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:24px}.field{padding:14px;border:1px solid #ece7de;border-radius:14px;background:#fcfbf8}.field span{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:#8a8377;margin-bottom:6px}.field strong{font-size:14px;color:#111}.qr{margin-top:28px;display:flex;gap:16px;align-items:center}.qr img{width:120px;height:120px;border:1px solid #e6e2da;border-radius:14px;background:#fff;padding:8px}@media (max-width:640px){.hero{grid-template-columns:1fr}.photo{width:100%;height:auto;aspect-ratio:1}.grid{grid-template-columns:1fr}.qr{flex-direction:column;align-items:flex-start}}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}

export default router;
