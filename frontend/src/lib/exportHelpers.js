import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { Document, Packer, Paragraph, Table, TableRow, TableCell, TextRun, HeadingLevel, AlignmentType, ShadingType, WidthType, BorderStyle } from "docx";
import { saveAs } from "file-saver";
import { gradeHexColor } from "@/lib/formula";

const SCHOOL = "متوسطة كريمة أل البيت";
const DEV = "تطوير المهندس معاد كاظم";
const MINISTRY_HEADER = "#0B2545";

/** hex helpers */
function hexToRgb(hex) {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/**
 * Export a table to PDF with colored grade cells.
 * @param {string} title
 * @param {Array<string>} headers
 * @param {Array<Array<any>>} rows
 * @param {Object} opts { gradeColIndexes: [], thresholds, maxScore }
 */
export function exportPDF(title, headers, rows, opts = {}) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(SCHOOL, doc.internal.pageSize.getWidth() / 2, 40, { align: "center" });
  doc.setFontSize(12);
  doc.text(title, doc.internal.pageSize.getWidth() / 2, 60, { align: "center" });

  const gradeCols = new Set(opts.gradeColIndexes || []);
  const thresholds = opts.thresholds;
  const maxScore = opts.maxScore || 100;

  autoTable(doc, {
    startY: 80,
    head: [headers],
    body: rows,
    styles: { font: "helvetica", fontSize: 10, halign: "center" },
    headStyles: { fillColor: hexToRgb(MINISTRY_HEADER), textColor: [255, 255, 255], fontStyle: "bold" },
    theme: "grid",
    didParseCell: (data) => {
      if (data.section === "body" && gradeCols.has(data.column.index)) {
        const raw = data.cell.raw;
        const val = typeof raw === "number" ? raw : parseFloat(raw);
        if (!isNaN(val)) {
          const hex = gradeHexColor(val, thresholds, maxScore);
          data.cell.styles.fillColor = hexToRgb(hex);
          data.cell.styles.fontStyle = "bold";
        }
      }
    },
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text(DEV, doc.internal.pageSize.getWidth() / 2, doc.internal.pageSize.getHeight() - 20, { align: "center" });
  }

  doc.save(`${title}.pdf`);
}

/**
 * Export to DOCX with colored grade cells.
 */
export async function exportDOCX(title, headers, rows, opts = {}) {
  const gradeCols = new Set(opts.gradeColIndexes || []);
  const thresholds = opts.thresholds;
  const maxScore = opts.maxScore || 100;

  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((h) => new TableCell({
      shading: { type: ShadingType.CLEAR, color: "auto", fill: "0B2545" },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(h), bold: true, color: "FFFFFF" })] })],
    })),
  });

  const bodyRows = rows.map((r) =>
    new TableRow({
      children: r.map((cell, idx) => {
        const isGrade = gradeCols.has(idx);
        const val = typeof cell === "number" ? cell : parseFloat(cell);
        const fill = isGrade && !isNaN(val) ? gradeHexColor(val, thresholds, maxScore).replace("#", "") : null;
        return new TableCell({
          shading: fill ? { type: ShadingType.CLEAR, color: "auto", fill } : undefined,
          children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(cell ?? ""), bold: isGrade })] })],
        });
      }),
    })
  );

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...bodyRows],
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: "888888" },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: "888888" },
      left: { style: BorderStyle.SINGLE, size: 4, color: "888888" },
      right: { style: BorderStyle.SINGLE, size: 4, color: "888888" },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "CCCCCC" },
      insideVertical: { style: BorderStyle.SINGLE, size: 2, color: "CCCCCC" },
    },
  });

  const doc = new Document({
    styles: {
      default: { document: { run: { font: "Calibri" } } },
    },
    sections: [{
      properties: { page: { size: { orientation: "landscape" } } },
      children: [
        new Paragraph({ alignment: AlignmentType.CENTER, heading: HeadingLevel.TITLE, children: [new TextRun({ text: SCHOOL, bold: true, size: 32 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: title, bold: true, size: 26 })] }),
        new Paragraph({ text: " " }),
        table,
        new Paragraph({ text: " " }),
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: DEV, italics: true, color: "888888", size: 20 })] }),
      ],
    }],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `${title}.docx`);
}

/** Print the current view via a printable window */
export function printReport(title, headers, rows, opts = {}) {
  const gradeCols = new Set(opts.gradeColIndexes || []);
  const thresholds = opts.thresholds;
  const maxScore = opts.maxScore || 100;

  const cellHTML = (cell, idx) => {
    if (gradeCols.has(idx)) {
      const val = typeof cell === "number" ? cell : parseFloat(cell);
      const fill = !isNaN(val) ? gradeHexColor(val, thresholds, maxScore) : "transparent";
      return `<td style="background:${fill};font-weight:700">${cell ?? ""}</td>`;
    }
    return `<td>${cell ?? ""}</td>`;
  };

  const win = window.open("", "_blank");
  win.document.write(`
    <!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/>
    <title>${title}</title>
    <style>
      body{font-family:'IBM Plex Sans Arabic','Segoe UI',sans-serif;padding:24px;color:#111}
      h1{text-align:center;margin:0}
      h2{text-align:center;color:#444;margin:8px 0 24px}
      table{width:100%;border-collapse:collapse;font-size:12px}
      th{background:#0B2545;color:#fff;padding:8px;border:1px solid #888}
      td{padding:6px;border:1px solid #ccc;text-align:center}
      footer{margin-top:16px;text-align:center;color:#888;font-size:11px}
    </style></head><body>
    <h1>${SCHOOL}</h1><h2>${title}</h2>
    <table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map(cellHTML).join("")}</tr>`).join("")}</tbody></table>
    <footer>${DEV}</footer>
    <script>window.onload=()=>{window.print();}</script>
    </body></html>
  `);
  win.document.close();
}
