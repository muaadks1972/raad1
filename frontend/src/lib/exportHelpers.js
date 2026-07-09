import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { Document, Packer, Paragraph, Table, TableRow, TableCell, TextRun, HeadingLevel, AlignmentType, ShadingType, WidthType, BorderStyle } from "docx";
import { saveAs } from "file-saver";
import { gradeHexColor } from "@/lib/formula";

const SCHOOL = "متوسطة كريمة أل البيت";
const DEV = "تطوير المهندس معاد كاظم";
const HEADER_COLOR = "#35704E";

function makeHTMLReport(title, headers, rows, opts = {}) {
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

  return `
    <div dir="rtl" lang="ar" style="font-family:'IBM Plex Sans Arabic','Segoe UI Arabic',Arial,sans-serif;padding:24px;background:#fff;color:#111;width:1100px">
      <h1 style="text-align:center;margin:0 0 4px 0;font-size:22px">${SCHOOL}</h1>
      <h2 style="text-align:center;color:#555;margin:0 0 20px 0;font-size:16px;font-weight:600">${title}</h2>
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <thead>
          <tr>${headers.map((h) => `<th style="background:${HEADER_COLOR};color:#fff;padding:8px;border:1px solid #666;font-weight:700">${h}</th>`).join("")}</tr>
        </thead>
        <tbody>
          ${rows.map((r) => `<tr>${r.map((cell, idx) => {
            if (gradeCols.has(idx)) {
              const val = typeof cell === "number" ? cell : parseFloat(cell);
              const fill = !isNaN(val) ? gradeHexColor(val, thresholds, maxScore) : "transparent";
              return `<td style="background:${fill};font-weight:700;padding:6px;border:1px solid #ccc;text-align:center">${cell ?? ""}</td>`;
            }
            return `<td style="padding:6px;border:1px solid #ccc;text-align:center">${cell ?? ""}</td>`;
          }).join("")}</tr>`).join("")}
        </tbody>
      </table>
      <p style="margin-top:20px;text-align:center;color:#888;font-size:11px">${DEV}</p>
    </div>
  `;
}

/**
 * Export as PDF using html2canvas to preserve Arabic rendering.
 */
export async function exportPDF(title, headers, rows, opts = {}) {
  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.left = "-99999px";
  container.style.top = "0";
  container.innerHTML = makeHTMLReport(title, headers, rows, opts);
  document.body.appendChild(container);
  try {
    const target = container.firstElementChild;
    const canvas = await html2canvas(target, { scale: 2, backgroundColor: "#ffffff", useCORS: true });
    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pageWidth - 40;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    if (imgHeight <= pageHeight - 40) {
      pdf.addImage(imgData, "PNG", 20, 20, imgWidth, imgHeight);
    } else {
      // Multi-page: split by cutting the canvas vertically
      const totalPages = Math.ceil(imgHeight / (pageHeight - 40));
      const sliceHeight = canvas.height / totalPages;
      for (let i = 0; i < totalPages; i++) {
        const sliceCanvas = document.createElement("canvas");
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = sliceHeight;
        const ctx = sliceCanvas.getContext("2d");
        ctx.drawImage(canvas, 0, i * sliceHeight, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
        const sliceData = sliceCanvas.toDataURL("image/png");
        const h = (sliceHeight * imgWidth) / canvas.width;
        if (i > 0) pdf.addPage();
        pdf.addImage(sliceData, "PNG", 20, 20, imgWidth, h);
      }
    }
    pdf.save(`${title}.pdf`);
  } finally {
    document.body.removeChild(container);
  }
}

/**
 * Export as DOCX with RTL Arabic support and colored grade cells.
 */
export async function exportDOCX(title, headers, rows, opts = {}) {
  const gradeCols = new Set(opts.gradeColIndexes || []);
  const thresholds = opts.thresholds;
  const maxScore = opts.maxScore || 100;

  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((h) => new TableCell({
      shading: { type: ShadingType.CLEAR, color: "auto", fill: "35704E" },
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

  const doc = new Document({
    styles: { default: { document: { run: { font: "Arial" } } } },
    sections: [{
      properties: { page: { size: { orientation: "landscape" } } },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          heading: HeadingLevel.TITLE,
          bidirectional: true,
          children: [new TextRun({ text: SCHOOL, bold: true, size: 32, rightToLeft: true })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          bidirectional: true,
          children: [new TextRun({ text: title, bold: true, size: 26, rightToLeft: true })],
        }),
        new Paragraph({ text: " " }),
        table,
        new Paragraph({ text: " " }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          bidirectional: true,
          children: [new TextRun({ text: DEV, italics: true, color: "888888", size: 20, rightToLeft: true })],
        }),
      ],
    }],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `${title}.docx`);
}

/** Print via a printable window with Arabic support */
export function printReport(title, headers, rows, opts = {}) {
  const html = makeHTMLReport(title, headers, rows, opts);
  const win = window.open("", "_blank");
  win.document.write(`
    <!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/>
    <title>${title}</title>
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet"/>
    <style>@page{size:A4 landscape;margin:1cm}body{margin:0;font-family:'IBM Plex Sans Arabic',Arial,sans-serif}</style>
    </head><body>${html}<script>window.onload=()=>{setTimeout(()=>window.print(),300);}</script></body></html>
  `);
  win.document.close();
}
