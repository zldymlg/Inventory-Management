import JSZip from "jszip";
import { buildItemQrScanUrl } from "./api";
import type { InventoryItem } from "../components/data";

function sanitizeFileName(value: string) {
  return value.trim().replace(/[^a-z0-9-_]+/gi, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "item";
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

async function fetchItemSheetBlob(item: InventoryItem) {
  const response = await fetch(`${buildItemQrScanUrl(item.code)}?format=pdf`);
  if (!response.ok) {
    throw new Error(`Failed to fetch PDF for ${item.code}.`);
  }
  return response.blob();
}

export async function downloadItemSheetPdf(item: InventoryItem) {
  const blob = await fetchItemSheetBlob(item);
  downloadBlob(blob, `${sanitizeFileName(item.code)}-item-sheet.pdf`);
}

export async function downloadItemSheetZip(items: InventoryItem[]) {
  const zip = new JSZip();
  await Promise.all(
    items.map(async (item) => {
      const blob = await fetchItemSheetBlob(item);
      zip.file(`${sanitizeFileName(item.code)}-item-sheet.pdf`, blob);
    }),
  );
  const zipBlob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
  downloadBlob(zipBlob, `inventory-item-sheets-${new Date().toISOString().slice(0, 10)}.zip`);
}

export async function downloadItemSheetExport(items: InventoryItem[]) {
  if (items.length === 1) {
    await downloadItemSheetPdf(items[0]);
    return;
  }
  await downloadItemSheetZip(items);
}