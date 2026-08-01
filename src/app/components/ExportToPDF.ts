export type ExportColumn<T> = {
  header: string;
  value: (row: T) => string;
  width?: number;
};

export type ExportPdfOptions<T> = {
  fileName: string;
  title: string;
  subtitle?: string;
  filters?: string[];
  columns: ExportColumn<T>[];
  rows: T[];
};

function cleanText(value: string | null | undefined) {
  return value?.toString().trim() ?? "";
}

export async function exportToPDF<T>({
  fileName,
  title,
  subtitle,
  filters = [],
  columns,
  rows,
}: ExportPdfOptions<T>) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const margin = 16;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const usableW = pageW - margin * 2;
  const visibleColumns = columns.filter((column) =>
    rows.some((row) => cleanText(column.value(row)) !== ""),
  );
  const displayColumns = visibleColumns.length > 0 ? visibleColumns : columns.slice(0, 1);
  const preferredWeights = displayColumns.map((column) => column.width || 1);
  const totalWeight = preferredWeights.reduce((sum, weight) => sum + weight, 0) || 1;
  const colWidths = preferredWeights.map((weight) => (usableW * weight) / totalWeight);

  const drawHeader = (topY: number) => {
    doc.setFillColor(245, 247, 250);
    doc.setDrawColor(223, 227, 232);
    doc.rect(margin, topY, usableW, 8, "FD");
    doc.setTextColor(17, 17, 17);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    displayColumns.forEach((column, index) => {
      const x = margin + colWidths.slice(0, index).reduce((sum, width) => sum + width, 0);
      doc.text(column.header, x + 2, topY + 5.2);
      doc.setDrawColor(223, 227, 232);
      doc.line(x + colWidths[index], topY, x + colWidths[index], topY + 8);
    });
  };

  const addPageHeader = (pageNumber: number) => {
    doc.setFillColor(17, 17, 17);
    doc.rect(0, 0, pageW, 24, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(title, margin, 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(cleanText(subtitle) || "Approved inventory items", margin, 18);
    doc.text(`Generated ${new Date().toLocaleString()} · Page ${pageNumber}`, pageW - margin, 18, { align: "right" });
    doc.setDrawColor(240, 240, 240);
    doc.line(margin, 24, pageW - margin, 24);
  };

  let pageNumber = 1;
  let y = 34;
  const rowHeight = 8;

  const startNewPage = () => {
    doc.addPage();
    pageNumber += 1;
    addPageHeader(pageNumber);
    y = 34;
    drawHeader(y);
    y += 8;
  };

  addPageHeader(pageNumber);
  drawHeader(y);
  y += 8;

  doc.setTextColor(17, 17, 17);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);

  if (filters.length) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("Filters", margin, 30);
    doc.setFont("helvetica", "normal");
    filters.forEach((filter, index) => {
      doc.text(`• ${filter}`, margin + 3, 30 + (index + 1) * 4);
    });
  }

  for (const row of rows) {
    const wrappedCells = displayColumns.map((column, index) => {
      const text = cleanText(column.value(row)) || "—";
      return doc.splitTextToSize(text, colWidths[index] - 4);
    });
    const rowContentHeight = Math.max(...wrappedCells.map((cell) => cell.length), 1) * 3.6 + 3;
    const rowHeight = Math.max(8, rowContentHeight);

    if (y > pageH - margin - rowHeight) {
      startNewPage();
    }

    const rowY = y;
    displayColumns.forEach((column, index) => {
      const x = margin + colWidths.slice(0, index).reduce((sum, width) => sum + width, 0);
      const wrapped = wrappedCells[index];
      doc.setDrawColor(231, 233, 238);
      doc.rect(x, rowY, colWidths[index], rowHeight, "S");
      doc.text(wrapped, x + 2, rowY + 4);
    });
    y += rowHeight;
  }

  doc.save(fileName);
}