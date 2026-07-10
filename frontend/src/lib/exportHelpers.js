import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { Document, Packer, Paragraph, Table, TableRow, TableCell, TextRun, HeadingLevel, AlignmentType, ShadingType, WidthType, BorderStyle, Header } from "docx";
import { saveAs } from "file-saver";
import { gradeHexColor } from "@/lib/formula";

const SCHOOL_FALLBACK = "متوسطة كريمة أل البيت";
const DEV_FALLBACK = "تطوير المهندس معاد كاظم";
const HEADER_COLOR = "#35704E";

function getSchoolMeta() {
  try {
    const raw = localStorage.getItem("school-settings");
    if (raw) {
      const s = JSON.parse(raw);
      return {
        school: s?.school_name || SCHOOL_FALLBACK,
        subtitle: s?.subtitle || "",
        footer: s?.footer_note || DEV_FALLBACK,
        color: s?.primary_color || HEADER_COLOR,
      };
    }
  } catch { /* ignore */ }
  return { school: SCHOOL_FALLBACK, subtitle: "", footer: DEV_FALLBACK, color: HEADER_COLOR };
}

function buildPageHTML({ school, subtitle, footer, color }, title, headers, rows, opts, pageInfo, contextLines = []) {
  const gradeCols = new Set(opts.gradeColIndexes || []);
  const thresholds = opts.thresholds;
  const maxScore = opts.maxScore || 100;

  const cellHTML = (cell, idx) => {
    if (gradeCols.has(idx)) {
      const val = typeof cell === "number" ? cell : parseFloat(cell);
      const fill = !isNaN(val) ? gradeHexColor(val, thresholds, maxScore) : "transparent";
      return `<td style="background:${fill};font-weight:700;padding:6px;border:1px solid #ccc;text-align:center">${cell ?? ""}</td>`;
    }
    return `<td style="padding:6px;border:1px solid #ccc;text-align:center">${cell ?? ""}</td>`;
  };

  const contextHTML = contextLines.length
    ? `<div style="text-align:center;margin:6px 0 12px 0;font-size:12px;color:#333">${contextLines.map((l) => `<span style="margin:0 8px">${l}</span>`).join("|")}</div>`
    : "";

  return `
    <div dir="rtl" lang="ar" style="font-family:'IBM Plex Sans Arabic','Segoe UI Arabic',Arial,sans-serif;padding:24px;background:#fff;color:#111;width:1100px">
      <div style="border-bottom:2px solid ${color};padding-bottom:8px;margin-bottom:10px">
        <h1 style="text-align:center;margin:0;font-size:20px;color:${color}">${school}</h1>
        ${subtitle ? `<div style="text-align:center;font-size:12px;color:#666;margin-top:2px">${subtitle}</div>` : ""}
        <h2 style="text-align:center;margin:6px 0 0 0;font-size:15px;color:#333;font-weight:600">${title}</h2>
      </div>
      ${contextHTML}
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <thead>
          <tr>${headers.map((h) => `<th style="background:${color};color:#fff;padding:8px;border:1px solid #666;font-weight:700">${h}</th>`).join("")}</tr>
        </thead>
        <tbody>
          ${rows.map((r) => `<tr>${r.map((cell, idx) => cellHTML(cell, idx)).join("")}</tr>`).join("")}
        </tbody>
      </table>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;color:#888;font-size:11px">
        <span>${footer}</span>
        <span>صفحة ${pageInfo.current} من ${pageInfo.total}</span>
      </div>
    </div>
  `;
}

async function renderCanvas(html) {
  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.left = "-99999px";
  container.style.top = "0";
  container.innerHTML = html;
  document.body.appendChild(container);
  try {
    const target = container.firstElementChild;
    const canvas = await html2canvas(target, { scale: 2, backgroundColor: "#ffffff", useCORS: true });
    return canvas;
  } finally {
    document.body.removeChild(container);
  }
}

/**
 * Export as PDF with headers repeated on every page.
 * Splits rows into chunks so each page includes the school header + column headers.
 */
export async function exportPDF(title, headers, rows, opts = {}) {
  const meta = getSchoolMeta();
  const rowsPerPage = opts.rowsPerPage || 18;
  const contextLines = opts.contextLines || [];
  const chunks = [];
  if (rows.length === 0) {
    chunks.push([]);
  } else {
    for (let i = 0; i < rows.length; i += rowsPerPage) chunks.push(rows.slice(i, i + rowsPerPage));
  }
  const total = chunks.length;
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  for (let i = 0; i < chunks.length; i++) {
    const html = buildPageHTML(meta, title, headers, chunks[i], opts, { current: i + 1, total }, contextLines);
    const canvas = await renderCanvas(html);
    const imgWidth = pageWidth - 40;
    let imgHeight = (canvas.height * imgWidth) / canvas.width;
    // Ensure fits vertically; if not, downscale
    if (imgHeight > pageHeight - 40) imgHeight = pageHeight - 40;
    const imgData = canvas.toDataURL("image/png");
    if (i > 0) pdf.addPage();
    pdf.addImage(imgData, "PNG", 20, 20, imgWidth, imgHeight);
  }
  pdf.save(`${title}.pdf`);
}

/**
 * Export as DOCX with RTL Arabic support and colored grade cells.
 */
export async function exportDOCX(title, headers, rows, opts = {}) {
  const meta = getSchoolMeta();
  const gradeCols = new Set(opts.gradeColIndexes || []);
  const thresholds = opts.thresholds;
  const maxScore = opts.maxScore || 100;
  const color = (meta.color || HEADER_COLOR).replace("#", "");

  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((h) => new TableCell({
      shading: { type: ShadingType.CLEAR, color: "auto", fill: color },
      children: [new Paragraph({
        alignment: AlignmentType.CENTER,
        bidirectional: true,
        children: [new TextRun({ text: String(h), bold: true, color: "FFFFFF", rightToLeft: true })],
      })],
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
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            bidirectional: true,
            children: [new TextRun({ text: String(cell ?? ""), bold: isGrade, rightToLeft: true })],
          })],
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

  const contextPara = (opts.contextLines || []).map((line) => new Paragraph({
    alignment: AlignmentType.CENTER,
    bidirectional: true,
    children: [new TextRun({ text: line, size: 22, rightToLeft: true })],
  }));

  const doc = new Document({
    styles: { default: { document: { run: { font: "Arial" } } } },
    sections: [{
      properties: { page: { size: { orientation: "landscape" } } },
      headers: {
        default: new Header({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            bidirectional: true,
            children: [new TextRun({ text: meta.school, bold: true, size: 24, color, rightToLeft: true })],
          })],
        }),
      },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          heading: HeadingLevel.TITLE,
          bidirectional: true,
          children: [new TextRun({ text: meta.school, bold: true, size: 32, rightToLeft: true })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          bidirectional: true,
          children: [new TextRun({ text: title, bold: true, size: 26, rightToLeft: true })],
        }),
        ...contextPara,
        new Paragraph({ text: " " }),
        table,
        new Paragraph({ text: " " }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          bidirectional: true,
          children: [new TextRun({ text: meta.footer, italics: true, color: "888888", size: 20, rightToLeft: true })],
        }),
      ],
    }],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `${title}.docx`);
}

/** Print via a printable window with Arabic support & repeated header via CSS thead */
export function printReport(title, headers, rows, opts = {}) {
  const meta = getSchoolMeta();
  const gradeCols = new Set(opts.gradeColIndexes || []);
  const thresholds = opts.thresholds;
  const maxScore = opts.maxScore || 100;
  const contextLines = opts.contextLines || [];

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
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet"/>
    <style>
      @page { size: A4 landscape; margin: 1.5cm 1cm; }
      body { margin: 0; font-family: 'IBM Plex Sans Arabic', Arial, sans-serif; color:#111; }
      .doc-header { border-bottom: 2px solid ${meta.color}; padding-bottom: 8px; margin-bottom: 8px; }
      .doc-header h1 { text-align:center; margin:0; font-size:20px; color:${meta.color}; }
      .doc-header .sub { text-align:center; font-size:12px; color:#666; margin-top:2px; }
      .doc-header h2 { text-align:center; margin:6px 0 0 0; font-size:15px; color:#333; font-weight:600; }
      .doc-context { text-align:center; margin: 4px 0 12px 0; font-size: 12px; color:#333; }
      .doc-context span { margin: 0 8px; }
      table { width:100%; border-collapse:collapse; font-size:12px; }
      thead { display: table-header-group; } /* repeat header on every printed page */
      tfoot { display: table-footer-group; }
      tr { page-break-inside: avoid; }
      th { background:${meta.color}; color:#fff; padding:8px; border:1px solid #666; font-weight:700; }
      td { padding:6px; border:1px solid #ccc; text-align:center; }
      .footer-note { text-align:center; color:#888; font-size:11px; margin-top: 20px; }
    </style>
    </head><body>
      <div class="doc-header">
        <h1>${meta.school}</h1>
        ${meta.subtitle ? `<div class="sub">${meta.subtitle}</div>` : ""}
        <h2>${title}</h2>
      </div>
      ${contextLines.length ? `<div class="doc-context">${contextLines.map((l) => `<span>${l}</span>`).join("|")}</div>` : ""}
      <table>
        <thead>
          <tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr>
        </thead>
        <tbody>
          ${rows.map((r) => `<tr>${r.map((cell, idx) => cellHTML(cell, idx)).join("")}</tr>`).join("")}
        </tbody>
      </table>
      <div class="footer-note">${meta.footer}</div>
      <script>window.onload=()=>{setTimeout(()=>window.print(),300);}</script>
    </body></html>
  `);
  win.document.close();
}
