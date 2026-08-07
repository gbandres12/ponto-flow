import jsPDF from "jspdf";

function fmtTime(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function pad(n) { return String(n).padStart(2, "0"); }

function fmtDuration(min) {
  if (min == null || min <= 0) return "";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${pad(h)}:${pad(m)}`;
}

function periodText(year, month) {
  const days = new Date(year, month + 1, 0).getDate();
  const mm = pad(month + 1);
  return `De 01/${mm}/${year} a ${pad(days)}/${mm}/${year}`;
}

export function buildDailyMap(punches) {
  const map = {};
  punches.forEach((r) => {
    const d = r.work_date || (r.timestamp || "").slice(0, 10);
    if (!d) return;
    if (!map[d]) map[d] = { entry: null, lunch_out: null, lunch_in: null, exit: null };
    const t = new Date(r.timestamp);
    const pt = r.punch_type;
    if (pt === "entry" && (!map[d].entry || t < map[d].entry)) map[d].entry = t;
    else if (pt === "lunch_out" && (!map[d].lunch_out || t < map[d].lunch_out)) map[d].lunch_out = t;
    else if (pt === "lunch_in" && (!map[d].lunch_in || t < map[d].lunch_in)) map[d].lunch_in = t;
    else if (pt === "exit" && (!map[d].exit || t > map[d].exit)) map[d].exit = t;
    else if (pt === "in" && !map[d].entry) map[d].entry = t;
    else if (pt === "out" && !map[d].exit) map[d].exit = t;
  });
  return map;
}

// Horas extras em minutos (trabalhado - 8h), ou null se faltam marcações
export function overtimeMinutes(dp) {
  const e1 = dp.entry, s1 = dp.lunch_out, e2 = dp.lunch_in, s2 = dp.exit;
  if (e1 && s1 && e2 && s2) {
    const worked = (s1 - e1) + (s2 - e2);
    const extra = worked / 60000 - 8 * 60;
    return extra > 0 ? extra : 0;
  }
  if (e1 && s2 && !s1 && !e2) {
    const extra = (s2 - e1) / 60000 - 8 * 60;
    return extra > 0 ? extra : 0;
  }
  return null;
}

export function exportFrequencySheet({ employee, store, year, month, punches }) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const W = 297, H = 210, m = 8;
  const cw = W - m * 2;
  const daily = buildDailyMap(punches);
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("CONTROLE DE FREQUÊNCIA", W / 2, m + 4, { align: "center" });
  let y = m + 7;

  const rowH = 6, half = cw / 2;
  const rows = [
    ["Empregador", store?.name || "—", "CNPJ/CEI", store?.cnpj || "—"],
    ["Endereço", store?.address || "—", "Período", periodText(year, month)],
    ["Atividade", store?.activity || "—", "Lotação", employee?.department || "—"],
    ["Empregado", `${employee?.employee_code ? employee.employee_code + " " : ""}${employee?.full_name || "—"}`, "Cargo / CTPS", `${employee?.role || "—"}${employee?.ctps ? "  ·  CTPS: " + employee.ctps : ""}`],
  ];
  const headerH = rows.length * rowH;
  doc.rect(m, y, cw, headerH);
  doc.line(m + half, y, m + half, y + headerH);
  rows.forEach((r, i) => {
    const ry = y + i * rowH;
    if (i > 0) doc.line(m, ry, m + cw, ry);
    drawCell(doc, m, ry, half, rowH, r[0], r[1]);
    drawCell(doc, m + half, ry, half, rowH, r[2], r[3]);
  });
  y += headerH + 3;

  const cols = [
    { key: "dia", label: "Dia", w: 10 },
    { key: "e1", label: "Entrada", w: 18 },
    { key: "s1", label: "Saída", w: 18 },
    { key: "e2", label: "Entrada", w: 18 },
    { key: "s2", label: "Saída", w: 18 },
    { key: "he", label: "Horas Extras", w: 24 },
    { key: "ass", label: "Assinatura", w: 0 },
  ];
  let totalFixed = 0;
  cols.forEach((c) => { if (c.w) totalFixed += c.w; });
  cols[cols.length - 1].w = cw - totalFixed;
  const xs = [m];
  cols.forEach((c) => xs.push(xs[xs.length - 1] + c.w));

  const headerH2 = 8;
  const tableTop = y;
  const headerBottom = tableTop + headerH2;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  cols.forEach((c, i) => {
    if (c.key === "ass") {
      doc.text(c.label, xs[i] + 1.5, tableTop + headerH2 / 2 + 1, { baseline: "middle" });
    } else {
      doc.text(c.label, xs[i] + c.w / 2, tableTop + headerH2 / 2 + 1, { align: "center", baseline: "middle" });
    }
  });

  const footerY = H - 18;
  const rowH2 = Math.max(4, (footerY - 2 - headerBottom) / daysInMonth);
  const bottomY = headerBottom + daysInMonth * rowH2;

  let totalExtraMin = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month, day);
    const dow = date.getDay();
    const dstr = `${year}-${pad(month + 1)}-${pad(day)}`;
    const isSunday = dow === 0;
    const ry = headerBottom + (day - 1) * rowH2;
    if (isSunday) {
      doc.setFillColor(228, 228, 228);
      doc.rect(m, ry, cw, rowH2, "F");
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    const dp = daily[dstr] || {};
    const extra = overtimeMinutes(dp);
    if (extra) totalExtraMin += extra;
    const vals = {
      dia: String(day),
      e1: dp.entry ? fmtTime(dp.entry) : "",
      s1: dp.lunch_out ? fmtTime(dp.lunch_out) : "",
      e2: dp.lunch_in ? fmtTime(dp.lunch_in) : "",
      s2: dp.exit ? fmtTime(dp.exit) : "",
      he: fmtDuration(extra),
    };
    cols.forEach((c, i) => {
      if (c.key === "ass") {
        if (isSunday) doc.text("Domingo", xs[i] + 1.5, ry + rowH2 / 2 + 0.5, { baseline: "middle" });
      } else {
        doc.text(vals[c.key] || "", xs[i] + c.w / 2, ry + rowH2 / 2 + 0.5, { align: "center", baseline: "middle" });
      }
    });
  }

  // grid lines
  xs.forEach((x) => doc.line(x, tableTop, x, bottomY));
  for (let i = 0; i <= daysInMonth; i++) {
    doc.line(m, headerBottom + i * rowH2, m + cw, headerBottom + i * rowH2);
  }
  doc.rect(m, tableTop, cw, bottomY - tableTop);

  // total de horas extras
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text(`Total de horas extras no período: ${fmtDuration(totalExtraMin) || "00:00"}`, m, bottomY + 5);

  // assinatura do colaborador
  const fy = H - 8;
  doc.setDrawColor(0);
  doc.line(m + cw * 0.32, fy, m + cw * 0.68, fy);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Assinatura do Colaborador", W / 2, fy + 4, { align: "center" });

  const name = (employee?.full_name || "funcionario").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  doc.save(`controle-frequencia-${name}-${year}-${pad(month + 1)}.pdf`);
}

function drawCell(doc, x, y, w, h, label, value) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text(label + ":", x + 1.5, y + h / 2 + 1, { baseline: "middle" });
  const lw = doc.getTextWidth(label + ":");
  doc.setFont("helvetica", "normal");
  doc.text(String(value ?? ""), x + 1.5 + lw + 1, y + h / 2 + 1, { baseline: "middle" });
}