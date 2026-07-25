import { qrModules } from "./QRCode";
import type { InventoryItem } from "./data";

// Renders a set of items into a grayscale PDF sheet: a grid of QR codes,
// each labelled with the item name and code. QR modules are drawn directly
// as PDF rectangles so the output stays vector-crisp and strictly black/white.
//
// jsPDF is imported lazily so the (large) library only loads when a user
// actually exports — keeping it off the app's initial module graph.

const MODULES = 25;

export async function exportQrPdf(
  items: InventoryItem[],
  fileName = "parish-qr-codes.pdf",
) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const margin = 15;
  const cols = 3;
  const gap = 8;
  const cellW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
  const qrSize = cellW; // square QR spanning the column width
  const labelH = 12;
  const cardH = qrSize + labelH;
  const rowGap = 10;

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(17, 17, 17);
  doc.text("Parish Inventory — QR Codes", margin, margin - 2);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(107, 107, 107);
  doc.text(
    `${items.length} item${items.length === 1 ? "" : "s"} · ${new Date()
      .toISOString()
      .slice(0, 10)}`,
    pageW - margin,
    margin - 2,
    { align: "right" },
  );

  let x = margin;
  let y = margin + 6;
  let col = 0;

  const drawQr = (value: string, ox: number, oy: number) => {
    const cell = qrSize / MODULES;
    // white background frame
    doc.setDrawColor(229, 229, 229);
    doc.setFillColor(255, 255, 255);
    doc.rect(ox, oy, qrSize, qrSize, "FD");
    doc.setFillColor(0, 0, 0);
    for (const m of qrModules(value)) {
      doc.rect(ox + m.x * cell, oy + m.y * cell, cell, cell, "F");
    }
  };

  for (const item of items) {
    if (y + cardH > pageH - margin) {
      doc.addPage();
      x = margin;
      y = margin + 6;
      col = 0;
    }

    drawQr(item.code, x, y);

    // Labels
    doc.setTextColor(17, 17, 17);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const name = doc.splitTextToSize(item.name, cellW);
    doc.text(name[0], x + cellW / 2, y + qrSize + 5, { align: "center" });
    doc.setFont("courier", "normal");
    doc.setFontSize(8);
    doc.setTextColor(107, 107, 107);
    doc.text(item.code, x + cellW / 2, y + qrSize + 9.5, { align: "center" });

    col++;
    if (col >= cols) {
      col = 0;
      x = margin;
      y += cardH + rowGap;
    } else {
      x += cellW + gap;
    }
  }

  doc.save(fileName);
}
