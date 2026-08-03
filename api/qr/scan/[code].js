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

function sanitizeFileName(value) {
  return String(value || "item")
    .trim()
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "item";
}

function formatPdfImageType(contentType) {
  if (!contentType) return null;
  if (contentType.includes("png")) return "PNG";
  if (contentType.includes("jpeg") || contentType.includes("jpg")) return "JPEG";
  return null;
}

async function fetchImageDataUrl(imageUrl) {
  if (!imageUrl) return null;

  try {
    const response = await fetch(imageUrl);
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") || "image/jpeg";
    const format = formatPdfImageType(contentType);
    if (!format) return null;
    const bytes = await response.arrayBuffer();
    const base64 = Buffer.from(bytes).toString("base64");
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
  return `:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,sans-serif;background:radial-gradient(circle at top,#f3efe7 0,#f8f6f2 36%,#ffffff 100%);color:#111}.shell{min-height:100vh;display:grid;place-items:center;padding:24px}.card{width:min(1040px,100%);background:rgba(255,255,255,.96);border:1px solid #e7e1d7;border-radius:28px;padding:24px;box-shadow:0 28px 90px rgba(17,17,17,.08);backdrop-filter:blur(8px)}.hero{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:18px;align-items:stretch;margin-bottom:22px}.photoPanel{border:1px solid #e9e2d7;border-radius:22px;overflow:hidden;background:#f7f3ec;min-height:260px}.photo{width:100%;height:100%;object-fit:cover;display:block}.placeholder{display:grid;place-items:center;color:#7b7368;font-size:14px;min-height:260px}.content{display:flex;flex-direction:column;justify-content:space-between;padding:4px 2px}.eyebrow{display:inline-flex;align-items:center;gap:8px;text-transform:uppercase;letter-spacing:.16em;font-size:11px;color:#6f685f;margin:0 0 10px}.eyebrow::before{content:'';width:24px;height:1px;background:#111;opacity:.25}.title{margin:0;font-size:clamp(28px,3vw,42px);line-height:1.02;letter-spacing:-.04em}.subtle{color:#6d665d;margin:10px 0 0;max-width:56ch;line-height:1.6}.actions{margin-top:16px;display:flex;flex-wrap:wrap;gap:10px}.action{display:inline-flex;align-items:center;justify-content:center;height:42px;padding:0 18px;border-radius:999px;background:#111;color:#fff;text-decoration:none;font-size:13px;font-weight:700;transition:transform .15s ease,background .15s ease}.action:hover{background:#222;transform:translateY(-1px)}.metaRow{margin-top:18px;display:flex;flex-wrap:wrap;gap:10px}.chip{display:inline-flex;align-items:center;gap:6px;border:1px solid #dbd4c8;border-radius:999px;padding:8px 12px;font-size:12px;color:#111;background:#fff}.chipStrong{background:#111;color:#fff;border-color:#111}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:22px}.field{padding:15px;border:1px solid #ece7de;border-radius:16px;background:linear-gradient(180deg,#fff 0,#fbfaf7 100%)}.field span{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:#8a8377;margin-bottom:6px}.field strong{font-size:14px;color:#111;word-break:break-word}.qr{margin-top:22px;display:grid;grid-template-columns:140px 1fr;gap:16px;align-items:center;padding:16px;border:1px solid #ece7de;border-radius:20px;background:#fff}.qr img{width:140px;height:140px;border:1px solid #e6e2da;border-radius:16px;background:#fff;padding:8px}.qrCode{font-size:13px;color:#111;word-break:break-word}.note{margin-top:6px;color:#6d665d;font-size:12px;line-height:1.5}.stack{display:flex;flex-direction:column;gap:18px}@media (max-width:760px){.hero{grid-template-columns:1fr}.content{padding:0}.photoPanel,.placeholder{min-height:220px}.grid{grid-template-columns:1fr}.qr{grid-template-columns:1fr;justify-items:center;text-align:center}.qrCode{max-width:34ch}}`;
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
    ["Description", item.description || "—"],
    ["Status", item.status || "—"],
    ["Submitted by", item.submitted_by_name || "—"],
    ["Contributor (Username)", item.submitted_by_username || "—"],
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
  const innerW = contentW - 6;
  const imageData = await fetchImageDataUrl(imageUrl);
  const imageProps = imageData ? doc.getImageProperties(imageData.dataUrl) : null;

  const drawHeader = () => {
    doc.setFillColor(17, 17, 17);
    doc.rect(0, 0, pageW, 34, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(255, 255, 255);
    doc.text("Parish Inventory", margin, 12);
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.text("Public item sheet", margin, 19);
    doc.setFontSize(7.5);
    doc.setTextColor(212, 212, 212);
    doc.text("Generated from the scanned QR code", pageW - margin, 12, { align: "right" });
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

  const drawPill = (text, x, y, fillColor = [17, 17, 17], textColor = [255, 255, 255]) => {
    const textWidth = doc.getTextWidth(text) + 8;
    doc.setFillColor(fillColor[0], fillColor[1], fillColor[2]);
    doc.roundedRect(x, y, textWidth, 8, 4, 4, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(textColor[0], textColor[1], textColor[2]);
    doc.text(text, x + textWidth / 2, y + 5.4, { align: "center" });
    return textWidth;
  };

  drawHeader();

  let y = 40;

  drawCard(margin, y, contentW, 74);
  const photoX = margin + 4;
  const photoY = y + 4;
  const photoW = 72;
  const photoH = 66;
  doc.setFillColor(247, 243, 236);
  doc.roundedRect(photoX, photoY, photoW, photoH, 4, 4, "F");
  if (imageData && imageProps) {
    const fit = fitContainedImage(imageProps.width, imageProps.height, photoW, photoH);
    const imageX = photoX + (photoW - fit.width) / 2;
    const imageY = photoY + (photoH - fit.height) / 2;
    doc.addImage(imageData.dataUrl, imageData.format, imageX, imageY, fit.width, fit.height);
  } else {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(122, 115, 104);
    doc.text("No image attached", photoX + photoW / 2, photoY + 35, { align: "center" });
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(17, 17, 17);
  doc.text(item.item_name, photoX + photoW + 8, y + 14, { maxWidth: innerW - photoW - 20 });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(109, 102, 93);
  doc.text(item.description || "Public scan detail sheet for this inventory item.", photoX + photoW + 8, y + 22, {
    maxWidth: innerW - photoW - 20,
  });

  let pillX = photoX + photoW + 8;
  const pillY = y + 34;
  pillX += drawPill(item.status || "Unknown", pillX, pillY);
  pillX += 4;
  pillX += drawPill(item.category || "Uncategorized", pillX, pillY, [255, 255, 255], [17, 17, 17]);
  pillX += 4;
  if (item.location) {
    drawPill(item.location, pillX, pillY, [255, 255, 255], [17, 17, 17]);
  }

  const codeLine = item.qr_code_value || `ITEM-${item.item_id}`;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(122, 115, 104);
  doc.text("Reference", photoX + photoW + 8, y + 50);
  doc.setFontSize(11);
  doc.setTextColor(17, 17, 17);
  doc.text(codeLine, photoX + photoW + 8, y + 58, { maxWidth: innerW - photoW - 20 });

  y += 82;

  const fields = [
    ["Item", item.item_name],
    ["Code", item.qr_code_value || `ITEM-${item.item_id}`],
    ["Category", item.category || "Uncategorized"],
    ["Location", item.location || "Unknown"],
    ["Description", item.description || "—"],
    ["Status", item.status || "—"],
    ["Submitted by", item.submitted_by_name || "—"],
    ["Contributor (Username)", item.submitted_by_username || "—"],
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
  y += 4;

  const footerHeight = 50;
  if (y + footerHeight > pageH - 14) {
    // Keep the whole export on one page by compressing the layout instead of adding pages.
    y = pageH - 14 - footerHeight;
  }

  drawSectionTitle("QR", y);
  y += 4;
  drawCard(margin, y, contentW, footerHeight);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin + 4, y + 4, 42, 42, 4, 4, "F");
  doc.addImage(qrImage, "PNG", margin + 4, y + 4, 42, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(17, 17, 17);
  doc.text(item.item_name, margin + 52, y + 12, { maxWidth: contentW - 58 });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(122, 115, 104);
  doc.text(downloadUrl, margin + 52, y + 20, { maxWidth: contentW - 58 });
  doc.text("Scan the code to open the live item view.", margin + 52, y + 28, { maxWidth: contentW - 58 });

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
        ? supabase.from("users").select("user_id, username, full_name").in("user_id", userIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (imagesResult.error) {
      throw imagesResult.error;
    }
    if (usersResult.error) {
      throw usersResult.error;
    }

    const userLookup = new Map((usersResult.data || []).map((user) => [user.user_id, { full_name: user.full_name, username: user.username }]));
    const item = {
      ...selectedItem,
      submitted_by_name: userLookup.get(selectedItem.submitted_by)?.full_name || null,
      submitted_by_username: userLookup.get(selectedItem.submitted_by)?.username || null,
      custodian_name: userLookup.get(selectedItem.custodian_id)?.full_name || null,
      custodian_username: userLookup.get(selectedItem.custodian_id)?.username || null,
      approver_name: userLookup.get(selectedItem.approved_by)?.full_name || null,
      approver_username: userLookup.get(selectedItem.approved_by)?.username || null,
    };
    const imageUrl = imagesResult.data?.image_url || "";
    const scanUrl = `${publicSiteUrl}/api/qr/scan/${encodeURIComponent(item.qr_code_value || item.item_name)}`;
    const qrImage = await QRCode.toDataURL(scanUrl, { type: "image/png", margin: 1, width: 220 });
    const downloadUrl = `${scanUrl}?format=pdf`;

    if (String(req.query.format || "").toLowerCase() === "pdf") {
      const pdfBuffer = await createPdfBuffer({ item, qrImage, downloadUrl, imageUrl });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${sanitizeFileName(item.qr_code_value || item.item_name || "item")}.pdf"`);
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