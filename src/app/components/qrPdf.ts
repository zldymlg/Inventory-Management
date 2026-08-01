import QRCodeLib from "qrcode";
import type { InventoryItem } from "./data";
import { buildItemQrScanUrl } from "../lib/api";

async function resolveItemImageDataUrl(item: InventoryItem) {
  const fromData = item.photoDataUrl?.trim();
  if (fromData) return fromData;

  const fromUrl = item.photoUrl?.trim();
  if (!fromUrl) return null;

  try {
    const response = await fetch(fromUrl);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve("");
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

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
  const cardH = 86;
  const rowGap = 8;
  const photoH = 24;
  const qrSize = 30;

  doc.setFillColor(17, 17, 17);
  doc.rect(0, 0, pageW, 24, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("Parish Inventory — QR Reference Sheet", margin, 12);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    `${items.length} item${items.length === 1 ? "" : "s"} · ${new Date().toISOString().slice(0, 10)}`,
    pageW - margin,
    12,
    { align: "right" },
  );

  let x = margin;
  let y = 28;
  let col = 0;

  const drawQr = async (value: string, ox: number, oy: number) => {
    const dataUrl = await QRCodeLib.toDataURL(buildItemQrScanUrl(value), {
      margin: 1,
      width: 300,
      color: { dark: "#000000", light: "#ffffff" },
    });
    doc.addImage(dataUrl, "PNG", ox, oy, qrSize, qrSize);
  };

  for (const item of items) {
    if (y + cardH > pageH - margin) {
      doc.addPage();
      x = margin;
      y = 22;
      col = 0;
    }

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(224, 228, 232);
    doc.roundedRect(x, y, cellW, cardH, 2.5, 2.5, "FD");
    doc.setFillColor(247, 248, 250);
    doc.roundedRect(x, y, cellW, 13, 2.5, 2.5, "F");

    doc.setTextColor(17, 17, 17);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    const titleLines = doc.splitTextToSize(item.name, cellW - 6);
    doc.text(titleLines[0], x + 3, y + 8.2);

    const imageDataUrl = await resolveItemImageDataUrl(item);
    const mediaTop = y + 17;
    if (imageDataUrl) {
      doc.addImage(imageDataUrl, "JPEG", x + 3, mediaTop, cellW - 6, photoH);
    } else {
      doc.setDrawColor(212, 216, 220);
      doc.roundedRect(x + 3, mediaTop, cellW - 6, photoH, 1.8, 1.8, "S");
      doc.setTextColor(120, 124, 130);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.text("No image attached", x + cellW / 2, mediaTop + photoH / 2 + 1.5, { align: "center" });
    }

    const qrTop = mediaTop + photoH + 4;
    const qrX = x + (cellW - qrSize) / 2;
    await drawQr(item.code, qrX, qrTop);

    doc.setTextColor(107, 107, 107);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.3);
    const meta = [item.category, item.location].filter(Boolean).join(" • ");
    const metaText = doc.splitTextToSize(meta || item.code, cellW - 6);
    doc.text(metaText[0], x + cellW / 2, qrTop + qrSize + 4.5, { align: "center" });
    doc.setFont("courier", "normal");
    doc.setFontSize(7);
    doc.text(item.code, x + cellW / 2, qrTop + qrSize + 8.5, { align: "center" });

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
