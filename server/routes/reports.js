import express from "express";
import { query } from "../db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";
import { jsPDF } from "jspdf";
import ExcelJS from "exceljs";

const router = express.Router();

router.get("/summary", authMiddleware, requireRole(["admin"]), async (req, res, next) => {
  try {
    const counts = await query(`SELECT status, count(*) AS count FROM inventory_items GROUP BY status`);
    const categories = await query(`SELECT category, count(*) AS count FROM inventory_items GROUP BY category`);
    const recentLedger = await query(`SELECT il.*, ii.item_name, u.full_name AS performed_by_name FROM inventory_ledger il LEFT JOIN inventory_items ii ON il.item_id = ii.item_id LEFT JOIN users u ON il.performed_by = u.user_id ORDER BY il.created_at DESC LIMIT 10`);
    res.json({ counts: counts.rows, categories: categories.rows, recentLedger: recentLedger.rows });
  } catch (error) {
    next(error);
  }
});

async function getReportData(req) {
  const { start_date, end_date, category, status } = req.query;
  const conditions = ["1=1"];
  const params = [];
  if (start_date) {
    params.push(start_date);
    conditions.push(`il.created_at >= $${params.length}`);
  }
  if (end_date) {
    params.push(end_date);
    conditions.push(`il.created_at <= $${params.length}`);
  }
  if (category) {
    params.push(category);
    conditions.push(`ii.category = $${params.length}`);
  }
  if (status) {
    params.push(status);
    conditions.push(`ii.status = $${params.length}`);
  }
  return query(
    `SELECT il.*, ii.item_name, ii.category, ii.status, u.full_name AS performed_by_name
     FROM inventory_ledger il
     LEFT JOIN inventory_items ii ON il.item_id = ii.item_id
     LEFT JOIN users u ON il.performed_by = u.user_id
     WHERE ${conditions.join(" AND ")} ORDER BY il.created_at DESC`,
    params,
  );
}

router.get("/export/pdf", authMiddleware, requireRole(["admin"]), async (req, res, next) => {
  try {
    const result = await getReportData(req);
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const margin = 16;
    const width = doc.internal.pageSize.getWidth() - margin * 2;
    doc.setFontSize(16);
    doc.text("Inventory Activity Export", margin, 24);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toLocaleString()}`, margin, 30);
    let y = 38;
    doc.setFontSize(9);
    for (const row of result.rows) {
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
    res.setHeader("Content-Disposition", `attachment; filename="report-export.pdf"`);
    res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
});

router.get("/export/excel", authMiddleware, requireRole(["admin"]), async (req, res, next) => {
  try {
    const result = await getReportData(req);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Inventory Activity");
    sheet.columns = [
      { header: "Timestamp", key: "created_at", width: 22 },
      { header: "Item Name", key: "item_name", width: 30 },
      { header: "Category", key: "category", width: 18 },
      { header: "Status", key: "status", width: 14 },
      { header: "Action", key: "action_type", width: 18 },
      { header: "Performed By", key: "performer_name", width: 24 },
      { header: "Notes", key: "notes", width: 40 },
    ];
    result.rows.forEach((row) => {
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
    res.setHeader("Content-Disposition", `attachment; filename="report-export.xlsx"`);
    res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
});

export default router;
