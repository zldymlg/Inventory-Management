import JSZip from "jszip";
import { buildItemQrScanUrl } from "./api";
import type { InventoryItem } from "../components/data";

function sanitizeFileName(value: string) {
  return value.trim().replace(/[^a-z0-9-_]+/gi, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "item";
}

function getFilenameFromContentDisposition(headerValue: string | null) {
  if (!headerValue) return null;
  const match = /filename="?([^";]+)"?/i.exec(headerValue);
  return match?.[1] || null;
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
  const blob = await response.blob();
  const fileName = getFilenameFromContentDisposition(response.headers.get("content-disposition"));
  return { blob, fileName };
}

export async function downloadItemSheetPdf(item: InventoryItem) {
  const { blob, fileName } = await fetchItemSheetBlob(item);
  downloadBlob(blob, fileName || `${sanitizeFileName(item.code)}.pdf`);
}

export async function downloadItemSheetZip(items: InventoryItem[]) {
  const zip = new JSZip();
  await Promise.all(
    items.map(async (item) => {
      const { blob, fileName } = await fetchItemSheetBlob(item);
      zip.file(fileName || `${sanitizeFileName(item.code)}.pdf`, blob);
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