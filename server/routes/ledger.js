import express from "express";
import { query } from "../db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";
import { jsPDF } from "jspdf";
import ExcelJS from "exceljs";

const router = express.Router();

function buildLedgerFilters(req) {
  const conditions = ["1=1"];
  const params = [];
  const add = (sql, value) => {
    params.push(value);
    conditions.push(sql.replace("$n", `$${params.length}`));
  };

  const { item_id, user_id, action_type, start_date, end_date, search } = req.query;
  if (item_id) add("il.item_id = $n", item_id);
  if (user_id) add("il.performed_by = $n", user_id);
  if (action_type) add("il.action_type = $n", action_type);
  if (start_date) add("il.created_at >= $n", start_date);
  if (end_date) add("il.created_at <= $n", end_date);
  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(`(ii.item_name ILIKE $${idx} OR u.full_name ILIKE $${idx} OR il.notes ILIKE $${idx})`);
  }

  return { conditions, params };
}

async function fetchLedgerRows(req) {
  const { conditions, params } = buildLedgerFilters(req);
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  const offset = (page - 1) * limit;

  const countResult = await query(
    `SELECT COUNT(*)
     FROM inventory_ledger il
     LEFT JOIN inventory_items ii ON il.item_id = ii.item_id
     LEFT JOIN users u ON il.performed_by = u.user_id
     WHERE ${conditions.join(" AND ")}`,
    params,
  );

  const rowsResult = await query(
    `SELECT il.*, ii.item_name, ii.category, ii.status AS item_status, u.full_name AS performer_name
     FROM inventory_ledger il
     LEFT JOIN inventory_items ii ON il.item_id = ii.item_id
     LEFT JOIN users u ON il.performed_by = u.user_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY il.created_at DESC
     LIMIT $${params.length + 1}
     OFFSET $${params.length + 2}`,
    [...params, limit, offset],
  );

  return { rows: rowsResult.rows, total: Number(countResult.rows[0].count), page, limit };
}

router.get("/", authMiddleware, async (req, res, next) => {
  try {
    res.json(await fetchLedgerRows(req));
  } catch (error) {
    next(error);
  }
});

router.get("/:itemId", authMiddleware, async (req, res, next) => {
  try {
    const { itemId } = req.params;
    const result = await query(
      `SELECT il.*, ii.item_name, u.full_name AS performer_name, u.role AS performer_role
       FROM inventory_ledger il
       LEFT JOIN inventory_items ii ON il.item_id = ii.item_id
       LEFT JOIN users u ON il.performed_by = u.user_id
       WHERE il.item_id = $1
       ORDER BY created_at DESC`,
      [itemId],
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.get("/export/pdf", authMiddleware, requireRole(["admin"]), async (req, res, next) => {
  try {
    const { rows } = await fetchLedgerRows(req);
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const margin = 16;
    const width = doc.internal.pageSize.getWidth() - margin * 2;
    doc.setFontSize(16);
    doc.text("Inventory Ledger Export", margin, 24);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toLocaleString()}`, margin, 30);
    let y = 38;
    doc.setFontSize(9);
    for (const row of rows) {
      const line = `${new Date(row.created_at).toLocaleString()} — ${row.item_name || "Unknown"} — ${row.action_type} — ${row.performer_name || "System"} — ${row.notes || ""}`;
      doc.text(line, margin, y, { maxWidth: width });
      y += 6;
      if (y > 280) {
        doc.addPage();
        y = 20;
      }
    }
    const buffer = doc.output("arraybuffer");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="ledger-export.pdf"`);
    res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
});

router.get("/export/excel", authMiddleware, requireRole(["admin"]), async (req, res, next) => {
  try {
    const { rows } = await fetchLedgerRows(req);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Inventory Ledger");
    sheet.columns = [
      { header: "Timestamp", key: "created_at", width: 22 },
      { header: "Item Name", key: "item_name", width: 30 },
      { header: "Category", key: "category", width: 18 },
      { header: "Status", key: "status", width: 14 },
      { header: "Action", key: "action_type", width: 18 },
      { header: "Performed By", key: "performer_name", width: 24 },
      { header: "Notes", key: "notes", width: 40 },
    ];
    rows.forEach((row) => {
      sheet.addRow({
        created_at: new Date(row.created_at).toISOString(),
        item_name: row.item_name,
        category: row.category,
        status: row.status,
        action_type: row.action_type,
        performer_name: row.performer_name,
        notes: row.notes,
      });
    });
    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="ledger-export.xlsx"`);
    res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
});

export default router;
