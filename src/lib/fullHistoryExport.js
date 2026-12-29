import jsPDF from "jspdf";
import { computeEmployeeDays, DAY_STATUS, weeklyExpectedMinutes } from "@/lib/hourBankCalc";
import { buildDailyMap } from "@/lib/timesheetExport";
import { minToHHmm } from "@/lib/hourFormat";
import { resolveStoreTz, zonedTimeStr, zonedTodayStr, dowOfDateStr } from "@/lib/timezone";

// Exportação do HISTÓRICO COMPLETO de um funcionário (desde a admissão até hoje):
//  - Página de resumo: totais mês a mês e saldo acumulado do banco de horas.
//  - Páginas seguintes: detalhamento diário com marcações, horas e situação.
// Usa exatamente o mesmo motor do Banco de Horas, então os números batem com a tela.

const STATUS_LABEL = {
  trabalhado: "Trabalhado",
  ajustado: "Ajustado",
  falta: "Falta não justificada",
  folga: "Folga",
  folga_debitada: "Folga",
  ferias: "Férias",
  feriado: "Feriado",
  atestado: "Atestado",
  justificado: "Justificado",
  em_andamento: "Em andamento",
};

const DOW_LABEL = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function fmtDate(d) {
  return d ? String(d).split("-").reverse().join("/") : "—";
}

function monthLabel(ym) {
  const [y, mo] = ym.split("-").map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

function fmtWeekHours(min) {
  const total = Math.max(0, Math.round(min || 0));
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, "0")}`;
}

// Dia que entra no saldo do banco de horas (mesma regra do motor).
function countsInBalance(d) {
  const st = d.status;
  return ([DAY_STATUS.trabalhado, DAY_STATUS.ajustado, DAY_STATUS.falta, DAY_STATUS.folga_debitada].includes(st) ||
    (d.partialAbonoMin || 0) > 0) && d.closed;
}

export function exportFullHistory({
  employee, store, punches = [], adjustments = [], vacations = [], absences = [], holidays = [], schedules = [],
}) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const tz = resolveStoreTz(store);
  const W = 297, H = 210, m = 8;
  const cw = W - m * 2;
  const todayStr = zonedTodayStr();

  // Início do histórico: admissão, ou a primeira marcação/ajuste existente.
  const dates = [];
  punches.forEach((p) => {
    const d = p.work_date || (p.timestamp || "").slice(0, 10);
    if (d) dates.push(d);
  });
  adjustments.forEach((a) => { if (a.date) dates.push(a.date); });
  if (employee?.hire_date) dates.push(employee.hire_date);
  const start = dates.length ? dates.sort()[0] : todayStr;
  const end = todayStr;

  const res = computeEmployeeDays({
    employee, store, punches, absences, vacations, adjustments, holidays, schedules,
    start, end, today: new Date(),
  });

  // ---------- Cabeçalho ----------
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("HISTÓRICO COMPLETO DE HORAS", W / 2, m + 3, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`${employee?.full_name || "—"} · ${employee?.role || "—"} · ${store?.name || "—"}`, m, m + 9);
  doc.text(`Período: ${fmtDate(start)} a ${fmtDate(end)}`, m + cw, m + 9, { align: "right" });
  doc.setFontSize(8);
  doc.text(
    `Admissão: ${fmtDate(employee?.hire_date)}  ·  Jornada semanal: ${fmtWeekHours(weeklyExpectedMinutes(store))}  ·  Saldo acumulado: ${minToHHmm(res.balanceMin)}`,
    m, m + 13.5,
  );

  // ---------- Resumo mês a mês ----------
  const months = [];
  const monthIdx = {};
  res.days.forEach((d) => {
    const key = d.date.slice(0, 7);
    if (!(key in monthIdx)) {
      monthIdx[key] = months.length;
      months.push({ key, workedDays: 0, faltas: 0, worked: 0, extras: 0, balance: 0 });
    }
    const row = months[monthIdx[key]];
    const isWork = (d.status === DAY_STATUS.trabalhado || d.status === DAY_STATUS.ajustado) && d.closed;
    if (isWork) { row.workedDays += 1; row.worked += d.workedMin; }
    if (d.status === DAY_STATUS.falta) row.faltas += 1;
    if (isWork && d.balanceMin > 0) row.extras += d.balanceMin;
    if (countsInBalance(d)) row.balance += d.balanceMin;
  });

  const sumCols = [
    { label: "Mês", w: 60, align: "left" },
    { label: "Dias trab.", w: 30 },
    { label: "Faltas", w: 25 },
    { label: "Trabalhado", w: 40 },
    { label: "Extras", w: 35 },
    { label: "Saldo do mês", w: 45 },
    { label: "Saldo acumulado", w: 46 },
  ];
  const sxs = [m];
  sumCols.forEach((c) => sxs.push(sxs[sxs.length - 1] + c.w));
  const sRowH = 5.5;
  let y = m + 18;

  const drawSumHeader = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    sumCols.forEach((c, i) => {
      const cx = c.align === "left" ? sxs[i] + 1.5 : sxs[i] + c.w / 2;
      doc.text(c.label, cx, y + sRowH / 2 + 1, { align: c.align || "center", baseline: "middle" });
    });
    doc.setDrawColor(150);
    doc.line(m, y + sRowH, m + cw, y + sRowH);
    y += sRowH;
  };
  drawSumHeader();

  let acc = 0;
  let totDays = 0, totFaltas = 0, totWorked = 0, totExtras = 0;
  doc.setFont("helvetica", "normal");
  months.forEach((row) => {
    acc += row.balance;
    totDays += row.workedDays;
    totFaltas += row.faltas;
    totWorked += row.worked;
    totExtras += row.extras;
    if (y + sRowH > H - 22) { doc.addPage(); y = m + 6; drawSumHeader(); doc.setFont("helvetica", "normal"); }
    const vals = [
      monthLabel(row.key),
      String(row.workedDays),
      row.faltas ? String(row.faltas) : "—",
      minToHHmm(row.worked),
      row.extras > 0 ? minToHHmm(row.extras) : "—",
      minToHHmm(row.balance),
      minToHHmm(acc),
    ];
    vals.forEach((v, i) => {
      const c = sumCols[i];
      const cx = c.align === "left" ? sxs[i] + 1.5 : sxs[i] + c.w / 2;
      doc.text(v, cx, y + sRowH / 2 + 1, { align: c.align || "center", baseline: "middle" });
    });
    y += sRowH;
  });

  // Totais do histórico
  doc.setDrawColor(120);
  doc.line(m, y, m + cw, y);
  doc.setFont("helvetica", "bold");
  const totVals = ["TOTAL DO HISTÓRICO", String(totDays), totFaltas ? String(totFaltas) : "—",
    minToHHmm(totWorked), totExtras > 0 ? minToHHmm(totExtras) : "—", minToHHmm(res.balanceMin), minToHHmm(res.balanceMin)];
  totVals.forEach((v, i) => {
    const c = sumCols[i];
    const cx = c.align === "left" ? sxs[i] + 1.5 : sxs[i] + c.w / 2;
    doc.text(v, cx, y + sRowH / 2 + 1, { align: c.align || "center", baseline: "middle" });
  });
  y += sRowH;
  doc.line(m, y, m + cw, y);

  // ---------- Detalhamento diário ----------
  doc.addPage();
  const dayCols = [
    { label: "Data", w: 22, align: "left" },
    { label: "Dia", w: 18 },
    { label: "Entrada", w: 20 },
    { label: "Saída", w: 20 },
    { label: "Volta", w: 20 },
    { label: "Saída", w: 20 },
    { label: "Trabalhado", w: 24 },
    { label: "Saldo", w: 22 },
    { label: "Situação", w: cw - 166, align: "left" },
  ];
  const dxs = [m];
  dayCols.forEach((c) => dxs.push(dxs[dxs.length - 1] + c.w));
  let dy = m + 4;

  const drawDayHeader = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("DETALHAMENTO DIÁRIO", W / 2, dy, { align: "center" });
    dy += 5;
    doc.setFontSize(8);
    dayCols.forEach((c, i) => {
      const cx = c.align === "left" ? dxs[i] + 1.5 : dxs[i] + c.w / 2;
      doc.text(c.label, cx, dy, { align: c.align || "center" });
    });
    dy += 2;
    doc.setDrawColor(150);
    doc.line(m, dy, m + cw, dy);
    dy += 3.5;
  };
  drawDayHeader();

  const daily = buildDailyMap(punches);
  const adjByDate = {};
  adjustments.forEach((a) => { if (a.date) adjByDate[a.date] = a; });

  const rowH = 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);

  res.days
    .filter((d) => d.status !== DAY_STATUS.folga)
    .forEach((d) => {
      if (dy + rowH > H - 8) { doc.addPage(); dy = m + 4; drawDayHeader(); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); }
      const adj = adjByDate[d.date];
      const dp = daily[d.date] || {};
      // Ajuste "trabalhou" manda nos horários do dia (igual ao extrato de frequência).
      const useAdj = adj && adj.kind === "worked";
      const t1 = useAdj ? adj.entry_time : (dp.entry ? zonedTimeStr(dp.entry, tz) : "");
      const t2 = useAdj ? adj.lunch_out_time : (dp.lunch_out ? zonedTimeStr(dp.lunch_out, tz) : "");
      const t3 = useAdj ? adj.lunch_in_time : (dp.lunch_in ? zonedTimeStr(dp.lunch_in, tz) : "");
      const t4 = useAdj ? adj.exit_time : (dp.exit ? zonedTimeStr(dp.exit, tz) : "");
      const isWork = d.status === DAY_STATUS.trabalhado || d.status === DAY_STATUS.ajustado;
      const saldo = countsInBalance(d) ? minToHHmm(d.balanceMin) : "—";
      const situacao = `${STATUS_LABEL[d.status] || "—"}${d.note ? ` — ${d.note}` : ""}`;
      const vals = [
        fmtDate(d.date),
        DOW_LABEL[dowOfDateStr(d.date)],
        t1 || "—",
        t2 || "—",
        t3 || "—",
        t4 || "—",
        isWork ? minToHHmm(d.workedMin) : "—",
        saldo,
        situacao,
      ];
      vals.forEach((v, i) => {
        const c = dayCols[i];
        if (c.align === "left") {
          const lines = doc.splitTextToSize(String(v), c.w - 3);
          doc.text(lines[0] || String(v), dxs[i] + 1.5, dy + rowH / 2 + 1, { baseline: "middle" });
        } else {
          doc.text(String(v), dxs[i] + c.w / 2, dy + rowH / 2 + 1, { align: "center", baseline: "middle" });
        }
      });
      dy += rowH;
      doc.setDrawColor(228);
      doc.line(m, dy, m + cw, dy);
    });

  const name = (employee?.full_name || "funcionario").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  doc.save(`historico-horas-${name}-${start}.pdf`);
}