import jsPDF from "jspdf";
import { punchMeta } from "@/lib/punchTypes";
import { buildDailyMap, overtimeMinutes, workedMinutes } from "@/lib/timesheetExport";
import { zonedTimeStr, zonedDateTimeStr, zonedTodayStr } from "@/lib/timezone";
import { AVISO_ESCALA_TITULO, AVISO_ESCALA_TEXTO } from "@/lib/pontoAviso";

function fmtTime(ts) {
  return zonedTimeStr(ts);
}
function pad(n) { return String(n).padStart(2, "0"); }
function fmtDuration(min) {
  if (!min || min <= 0) return "00:00";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${pad(h)}:${pad(m)}`;
}

export function exportHistoryReport({ records }) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = 210, H = 297, m = 14;
  const cw = W - m * 2;
  let y = m;

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("VibePunch — Relatório de Ponto", m, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(`Gerado em ${zonedDateTimeStr(new Date())} (fuso da operação)`, m, y);
  doc.setTextColor(0);
  y += 6;

  // Aviso sobre a mudança de escala — sai em todo relatório impresso.
  const avisoLines = doc.splitTextToSize(AVISO_ESCALA_TEXTO, cw - 8);
  const avisoH = 9 + avisoLines.length * 3.6;
  doc.setFillColor(255, 250, 235);
  doc.setDrawColor(224, 202, 140);
  doc.roundedRect(m, y, cw, avisoH, 2, 2, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(120, 80, 0);
  doc.text(AVISO_ESCALA_TITULO.toUpperCase(), m + 4, y + 4.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(70, 50, 10);
  doc.text(avisoLines, m + 4, y + 8.8);
  doc.setTextColor(0);
  doc.setDrawColor(0);
  y += avisoH + 5;

  // Totais
  const daily = buildDailyMap(records);
  let totalWorked = 0, totalExtra = 0;
  Object.values(daily).forEach((dp) => {
    totalWorked += workedMinutes(dp) || 0;
    totalExtra += overtimeMinutes(dp) || 0;
  });
  const employees = new Set(records.map((r) => r.employee_id).filter(Boolean));
  const storesSet = new Set(records.map((r) => r.store_name).filter(Boolean));

  const cards = [
    { label: "Marcações", value: String(records.length) },
    { label: "Horas trab.", value: fmtDuration(totalWorked) },
    { label: "Horas extras", value: fmtDuration(totalExtra) },
    { label: "Funcionários", value: String(employees.size) },
  ];
  const cardW = cw / 4;
  cards.forEach((c, i) => {
    const x = m + i * cardW;
    doc.setFillColor(245, 245, 245);
    doc.roundedRect(x + 1, y, cardW - 2, 16, 2, 2, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(110);
    doc.text(c.label.toUpperCase(), x + 3, y + 5);
    doc.setTextColor(0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(c.value, x + 3, y + 12);
  });
  y += 21;

  // Agrupar por data
  const groups = {};
  records.forEach((r) => {
    const key = r.work_date || (r.timestamp || "").slice(0, 10);
    if (!groups[key]) groups[key] = [];
    groups[key].push(r);
  });
  const sortedDates = Object.keys(groups).sort((a, b) => b.localeCompare(a));

  const cols = [
    { label: "Tipo", w: 34 },
    { label: "Hora", w: 18 },
    { label: "Funcionário", w: 54 },
    { label: "Loja", w: 38 },
    { label: "Localização", w: 0 },
  ];
  let fixed = 0;
  cols.forEach((c) => { if (c.w) fixed += c.w; });
  cols[cols.length - 1].w = cw - fixed;
  const xs = [m];
  cols.forEach((c) => xs.push(xs[xs.length - 1] + c.w));

  const rowH = 5.5;
  sortedDates.forEach((date) => {
    if (y > H - 30) { doc.addPage(); y = m; }
    doc.setFillColor(240, 240, 240);
    doc.rect(m, y, cw, 7, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(new Date(date + "T00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }), m + 2, y + 5);
    y += 7;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(90);
    cols.forEach((c, i) => doc.text(c.label, xs[i] + 1.5, y + 3.5));
    doc.setTextColor(0);
    y += 4.5;

    const recs = groups[date].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    recs.forEach((r) => {
      if (y > H - 14) { doc.addPage(); y = m; }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.text(punchMeta(r.punch_type).label, xs[0] + 1.5, y + 3.5);
      doc.text(fmtTime(r.timestamp), xs[1] + 1.5, y + 3.5);
      doc.text((r.employee_name || "—").slice(0, 30), xs[2] + 1.5, y + 3.5);
      doc.text((r.store_name || "—").slice(0, 22), xs[3] + 1.5, y + 3.5);
      doc.text(r.latitude ? `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}` : "—", xs[4] + 1.5, y + 3.5);
      y += rowH;
    });
    doc.setDrawColor(220);
    doc.line(m, y, m + cw, y);
    y += 3;
  });

  if (y > H - 20) { doc.addPage(); y = m; }
  y += 4;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text(`Total: ${records.length} marcação(ões) · ${fmtDuration(totalWorked)} trabalhadas · ${fmtDuration(totalExtra)} extras · ${storesSet.size} loja(s)`, m, y);

  doc.save(`historico-ponto-${zonedTodayStr()}.pdf`);
}