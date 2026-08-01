import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import QRCode from "qrcode";

const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const publicSiteUrl = (process.env.PUBLIC_SITE_URL || process.env.VITE_PUBLIC_SITE_URL || "https://www.hjmpinventory.me").trim().replace(/\/$/, "");

function getSupabaseClient() {
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase configuration is not available.");
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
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

async function fetchImageDataUrl(imageUrl) {
  if (!imageUrl) return null;

  try {
    const response = await fetch(imageUrl);
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") || "image/jpeg";
    const bytes = await response.arrayBuffer();
    const base64 = Buffer.from(bytes).toString("base64");
    const format = contentType.includes("png") ? "PNG" : "JPEG";
    return { dataUrl: `data:${contentType};base64,${base64}`, format };
  } catch {
    return null;
  }
}

function fitContainedImage(imageWidth, imageHeight, boxWidth, boxHeight) {
  const scale = Math.min(boxWidth / imageWidth, boxHeight / imageHeight);
  return {
    width: imageWidth * scale,
    height: imageHeight * scale,
  };
}

function baseStyles() {
  return `:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,sans-serif;background:linear-gradient(180deg,#f7f4ee 0%,#ffffff 100%);color:#111}.shell{min-height:100vh;display:grid;place-items:center;padding:24px}.card{width:min(980px,100%);background:#fff;border:1px solid #e6e2da;border-radius:20px;padding:24px;box-shadow:0 24px 80px rgba(17,17,17,.08)}.hero{display:grid;grid-template-columns:160px 1fr;gap:20px;align-items:center;margin-bottom:24px}.photo{width:160px;height:160px;border-radius:18px;object-fit:cover;border:1px solid #e6e2da;background:#f6f6f6}.placeholder{display:grid;place-items:center;color:#7a7368;font-size:14px}.eyebrow{text-transform:uppercase;letter-spacing:.16em;font-size:11px;color:#7a7368;margin:0 0 8px}.subtle{color:#6d665d;margin:8px 0 0}.actions{margin-top:14px;display:flex;flex-wrap:wrap;gap:10px}.action{display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 16px;border-radius:999px;background:#111;color:#fff;text-decoration:none;font-size:13px;font-weight:600;transition:background .15s ease}.action:hover{background:#222}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:24px}.field{padding:14px;border:1px solid #ece7de;border-radius:14px;background:#fcfbf8}.field span{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:#8a8377;margin-bottom:6px}.field strong{font-size:14px;color:#111}.qr{margin-top:28px;display:flex;gap:16px;align-items:center}.qr img{width:120px;height:120px;border:1px solid #e6e2da;border-radius:14px;background:#fff;padding:8px}@media (max-width:640px){.hero{grid-template-columns:1fr}.photo{width:100%;height:auto;aspect-ratio:1}.grid{grid-template-columns:1fr}.qr{flex-direction:column;align-items:flex-start}}`;
}

function renderPage(title, body) {
  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>${escapeHtml(title)}</title><style>${baseStyles()}</style></head><body><main class="shell"><section class="card"><p class="eyebrow">Parish Inventory</p><h1>${escapeHtml(title)}</h1><p class="subtle">${escapeHtml(body)}</p></section></main></body></html>`;
}

function renderItemPage({ item, imageUrl, qrImage, downloadUrl }) {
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

  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>${escapeHtml(item.item_name)}</title><style>${baseStyles()}</style></head><body><main class="shell"><section class="card"><div class="hero">${imageUrl ? `<img class="photo" src="${escapeAttr(imageUrl)}" alt="${escapeAttr(item.item_name)}"/>` : `<div class="photo placeholder">No photo</div>`}<div><p class="eyebrow">Inventory Item</p><h1>${escapeHtml(item.item_name)}</h1><p class="subtle">Public QR page. No account required to view this item.</p><div class="actions"><a class="action" href="${escapeAttr(downloadUrl)}">Download PDF</a></div></div></div><div class="grid">${fields.map(([label, value]) => `<div class="field"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value || "—")}</strong></div>`).join("")}</div><div class="qr"><img src="${qrImage}" alt="QR code"/><p>${escapeHtml(item.qr_code_value || `ITEM-${item.item_id}`)}</p></div></section></main></body></html>`;
}

async function createPdfBuffer({ item, qrImage, downloadUrl, imageUrl }) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const imageData = await fetchImageDataUrl(imageUrl);
  const imageProps = imageData ? doc.getImageProperties(imageData.dataUrl) : null;

  const drawHeader = () => {
    doc.setFillColor(17, 17, 17);
    doc.rect(0, 0, pageW, 24, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text("Parish Inventory", margin, 11);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.text("Public item sheet", margin, 17.5);
  };

  const drawSectionTitle = (text, y) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(122, 115, 104);
    doc.text(text.toUpperCase(), margin, y);
  };

  const drawCard = (x, y, w, h) => {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(230, 226, 218);
    doc.roundedRect(x, y, w, h, 4, 4, "FD");
  };

  drawHeader();

  let y = 30;

  drawSectionTitle("Item", y);
  y += 4;
  const imageBoxH = 46;
  drawCard(margin, y, contentW, 52);
  if (imageData && imageProps) {
    const fit = fitContainedImage(imageProps.width, imageProps.height, contentW - 6, imageBoxH);
    const imageX = margin + 3 + (contentW - 6 - fit.width) / 2;
    const imageY = y + 3 + (imageBoxH - fit.height) / 2;
    doc.addImage(imageData.dataUrl, imageData.format, imageX, imageY, fit.width, fit.height);
  } else {
    doc.setFillColor(246, 246, 246);
    doc.roundedRect(margin + 3, y + 3, contentW - 6, 46, 3, 3, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(122, 115, 104);
    doc.text("No image attached", pageW / 2, y + 28, { align: "center" });
  }

  y += 60;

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

  drawSectionTitle("Details", y);
  y += 4;

  const detailCols = 2;
  const detailGap = 4;
  const detailColW = (contentW - detailGap) / detailCols;
  const detailRowH = 15;

  fields.forEach(([label, value], index) => {
    const col = index % detailCols;
    const row = Math.floor(index / detailCols);
    const x = margin + col * (detailColW + detailGap);
    const detailY = y + row * (detailRowH + 3);
    drawCard(x, detailY, detailColW, detailRowH);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(122, 115, 104);
    doc.text(label.toUpperCase(), x + 3, detailY + 5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(17, 17, 17);
    const valueText = doc.splitTextToSize(String(value || "—"), detailColW - 6);
    doc.text(valueText.slice(0, 2), x + 3, detailY + 10.5);
  });

  y += Math.ceil(fields.length / detailCols) * (detailRowH + 3);
  y += 2;

  const footerHeight = 50;
  if (y + footerHeight > pageH - 14) {
    // Keep the whole export on one page by compressing the layout instead of adding pages.
    y = pageH - 14 - footerHeight;
  }

  drawSectionTitle("QR", y);
  y += 4;
  drawCard(margin, y, contentW, footerHeight);
  doc.addImage(qrImage, "PNG", margin + 4, y + 4, 42, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(17, 17, 17);
  doc.text(item.item_name, margin + 52, y + 12, { maxWidth: contentW - 58 });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(122, 115, 104);
  doc.text(downloadUrl, margin + 52, y + 20, { maxWidth: contentW - 58 });

  return Buffer.from(doc.output("arraybuffer"));
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).send(renderPage("Method not allowed", "Only GET is supported for QR scans."));
    return;
  }

  try {
    const code = String(req.query.code || "").trim();
    if (!code) {
      res.status(400).send(renderPage("Invalid QR code", "The scanned QR code did not include an item code."));
      return;
    }

    const supabase = getSupabaseClient();
    const primary = await supabase.from("inventory_items").select("*").eq("qr_code_value", code).maybeSingle();
    let selectedItem = primary.data || null;

    if (primary.error) {
      throw primary.error;
    }

    if (!selectedItem) {
      const fallback = await supabase.from("inventory_items").select("*").eq("item_name", code).maybeSingle();
      if (fallback.error) {
        throw fallback.error;
      }
      selectedItem = fallback.data || null;
    }

    if (!selectedItem) {
      res.status(404).send(renderPage("Item not found", "The scanned QR code could not be matched to an inventory item."));
      return;
    }

    const userIds = [selectedItem.submitted_by, selectedItem.custodian_id, selectedItem.approved_by].filter((value) => value != null);
    const [imagesResult, usersResult] = await Promise.all([
      supabase
        .from("item_images")
        .select("image_url")
        .eq("item_id", selectedItem.item_id)
        .order("uploaded_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      userIds.length
        ? supabase.from("users").select("user_id, full_name").in("user_id", userIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (imagesResult.error) {
      throw imagesResult.error;
    }
    if (usersResult.error) {
      throw usersResult.error;
    }

    const userLookup = new Map((usersResult.data || []).map((user) => [user.user_id, user.full_name]));
    const item = {
      ...selectedItem,
      submitted_by_name: userLookup.get(selectedItem.submitted_by) || null,
      custodian_name: userLookup.get(selectedItem.custodian_id) || null,
      approver_name: userLookup.get(selectedItem.approved_by) || null,
    };
    const imageUrl = imagesResult.data?.image_url || "";
    const scanUrl = `${publicSiteUrl}/api/qr/scan/${encodeURIComponent(item.qr_code_value || item.item_name)}`;
    const qrImage = await QRCode.toDataURL(scanUrl, { type: "image/png", margin: 1, width: 220 });
    const downloadUrl = `${scanUrl}?format=pdf`;

    if (String(req.query.format || "").toLowerCase() === "pdf") {
      const pdfBuffer = await createPdfBuffer({ item, qrImage, downloadUrl, imageUrl });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${(item.qr_code_value || item.item_name || "item").replace(/[^a-z0-9-_]+/gi, "-")}.pdf"`);
      res.setHeader("Cache-Control", "no-store");
      res.status(200).send(pdfBuffer);
      return;
    }

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(renderItemPage({ item, imageUrl, qrImage, downloadUrl }));
  } catch (error) {
    const errorId = crypto.randomUUID?.() || Date.now().toString(36);
    res.status(500).send(renderPage("Scan error", `Unable to load this QR scan right now. Reference: ${errorId}`));
  }
}