export function downloadFile(filename: string, content: string, mime: string) {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function toCSV(rows: Record<string, string | number>[], sep = ",") {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v: string | number) => {
    const s = String(v ?? "");
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    headers.join(sep),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(sep)),
  ].join("\n");
}

export function exportCSV(name: string, rows: Record<string, string | number>[]) {
  downloadFile(`${name}.csv`, toCSV(rows), "text/csv;charset=utf-8");
}

/** Excel-compatible export (SpreadsheetML table opened natively by Excel). */
export function exportExcel(name: string, rows: Record<string, string | number>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const esc = (v: string | number) =>
    String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"/></head><body><table border="1"><thead><tr>${headers
    .map((h) => `<th>${esc(h)}</th>`)
    .join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${headers.map((h) => `<td>${esc(r[h])}</td>`).join("")}</tr>`)
    .join("")}</tbody></table></body></html>`;
  downloadFile(`${name}.xls`, html, "application/vnd.ms-excel");
}

/** Word-compatible export. */
export function exportWord(name: string, title: string, bodyHtml: string) {
  const html = `<html xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"/><title>${title}</title></head><body><h1>${title}</h1>${bodyHtml}</body></html>`;
  downloadFile(`${name}.doc`, html, "application/msword");
}

export function printReport() {
  if (typeof window !== "undefined") window.print();
}

export function waLink(phone: string, message: string) {
  const normalized = phone.replace(/[^0-9]/g, "").replace(/^0/, "62");
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
