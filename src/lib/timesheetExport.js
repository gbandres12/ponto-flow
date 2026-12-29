import jsPDF from "jspdf";
import { computeEmployeeDays, expectedHoursForDay, weeklyExpectedMinutes, journeyFactorForDate } from "@/lib/hourBankCalc";
import { punchMeta } from "@/lib/punchTypes";
import { epiDayLabel } from "@/lib/epiCheck";
import { reasonDisplay } from "@/lib/adjustmentReasons";
import { zonedTimeStr, zonedToISO, addDaysStr, dowOfDateStr, resolveStoreTz } from "@/lib/timezone";
import { nightShiftRate } from "@/lib/nightShift";
import { dayCoverage } from "@/lib/abonoWindow";
import { partialAbsencePeriod, PARTIAL } from "@/lib/partialAbsence";

// Hora exibida no fuso da loja do funcionário (fuso próprio ou padrão da operação).
function fmtTime(ts, tz) {
  if (!ts) return "";
  return zonedTimeStr(ts, tz);
}

function pad(n) { return String(n).padStart(2, "0"); }

function fmtDuration(min) {
  if (min == null || min === 0) return "";
  const sign = min < 0 ? "-" : "";
  const abs = Math.abs(Math.round(min));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${pad(h)}:${pad(m)}`;
}

// Jornada semanal no formato "42h00" (linha de mudança de jornada no cabeçalho).
function fmtWeekHours(min) {
  const total = Math.max(0, Math.round(min || 0));
  return `${Math.floor(total / 60)}h${pad(total % 60)}`;
}

// Motivo exibido no extrato para dias sem marcação (espelha o banco de horas).
function emptyDayLabel(st) {
  if (!st) return "";
  switch (st.status) {
    case "folga": return "Folga";
    case "folga_debitada": return st.note ? `Folga — ${st.note}` : "Folga";
    case "ferias": return st.note || "Férias";
    case "feriado": return st.note ? `Feriado — ${st.note}` : "Feriado";
    case "atestado": return st.note ? `Atestado — ${st.note}` : "Atestado";
    case "justificado": return st.note ? `Falta justificada — ${st.note}` : "Falta justificada";
    case "falta": return "Falta";
    default: return "";
  }
}

// Declaração de Comparecimento com abono PARCIAL: mostra o intervalo abonado e
// o restante da jornada que ficou devendo (o dia não é mais abonado inteiro).
function partialAbonoLabel(st, store, dow) {
  const win = st.abonoStart != null && st.abonoEnd != null
    ? ` ${fmtDuration(st.abonoStart)}–${fmtDuration(st.abonoEnd)}`
    : "";
  const parts = [`${st.note || "Atestado"}${win} (${fmtDuration(st.partialAbonoMin)} abonadas)`];
  const missing = Math.round((st.expectedMin || 0) - (st.workedMin || 0) - (st.partialAbonoMin || 0));
  if (missing > 0) {
    const cov = dayCoverage({ store, dow });
    const gap = cov && st.abonoEnd != null && st.abonoEnd < cov.end
      ? ` ${fmtDuration(st.abonoEnd)}–${fmtDuration(cov.end)}`
      : "";
    parts.push(`falta${gap} ${fmtDuration(missing)}`);
  }
  return parts.join(" · ");
}

function periodText(start, end) {
  const fmt = (s) => s.split("-").reverse().join("/");
  return `De ${fmt(start)} a ${fmt(end)}`;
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

// Horas extras em minutos (trabalhado - jornada esperada do dia), ou null se faltam marcações.
// Usa a jornada semanal configurada na loja (weekly_schedule) em vez de 8h fixo, respeitando
// frações de 30 min e a compensação de sábado. Quando store/dow não são informados (ex.: relatório
// do Histórico), cai no fallback de 8h — comportamento anterior mantido.
export function overtimeMinutes(dp, store, dow, dateStr) {
  const e1 = dp.entry, s1 = dp.lunch_out, e2 = dp.lunch_in, s2 = dp.exit;
  const expectedMin = expectedHoursForDay(store, dow, dateStr) * 60;
  if (e1 && s1 && e2 && s2) {
    const worked = (s1 - e1) + (s2 - e2);
    const extra = worked / 60000 - expectedMin;
    return extra > 0 ? extra : 0;
  }
  if (e1 && s2 && !s1 && !e2) {
    const extra = (s2 - e1) / 60000 - expectedMin;
    return extra > 0 ? extra : 0;
  }
  return null;
}

// Total de minutos trabalhados no dia (ou 0 se faltam marcações)
export function workedMinutes(dp) {
  const e1 = dp.entry, s1 = dp.lunch_out, e2 = dp.lunch_in, s2 = dp.exit;
  if (e1 && s1 && e2 && s2) return ((s1 - e1) + (s2 - e2)) / 60000;
  // Saiu no almoço e não voltou à tarde: a manhã conta como trabalhada.
  if (e1 && s1 && !e2 && !s2) return (s1 - e1) / 60000;
  if (e1 && s2 && !s1 && !e2) return (s2 - e1) / 60000;
  return 0;
}

// "Saiu pela manhã e não voltou à tarde": há marcações, nenhuma delas depois do
// almoço (13:00) e ficou faltando jornada. Retorna os minutos faltantes da tarde.
export function afternoonMissMinutes(dp, store, dow, tz, dateStr) {
  const expectedMin = Math.round(expectedHoursForDay(store, dow, dateStr) * 60);
  if (!expectedMin) return 0;
  // Com volta do almoço registrada, a tarde teve movimento — não é falta da tarde.
  if (dp.lunch_in) return 0;
  const times = [dp.entry, dp.lunch_out, dp.exit].filter(Boolean);
  if (!times.length) return 0;
  const toMin = (d) => {
    const [h, m] = zonedTimeStr(d, tz).split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  if (Math.max(...times.map(toMin)) > 13 * 60) return 0;
  const missing = Math.round(expectedMin - (workedMinutes(dp) || 0));
  return missing > 0 ? missing : 0;
}

// Saldo diário com sinal (banco de horas): minutos trabalhados - jornada esperada.
// Negativo quando o funcionário sai mais cedo / fica devendo horas. null se faltam marcações.
export function dailyBalanceMinutes(dp, store, dow, dateStr) {
  const e1 = dp.entry, s1 = dp.lunch_out, e2 = dp.lunch_in, s2 = dp.exit;
  const expectedMin = expectedHoursForDay(store, dow, dateStr) * 60;
  if (e1 && s1 && e2 && s2) return ((s1 - e1) + (s2 - e2)) / 60000 - expectedMin;
  // Saiu no almoço e não voltou à tarde: saldo = manhã trabalhada - jornada.
  if (e1 && s1 && !e2 && !s2) return (s1 - e1) / 60000 - expectedMin;
  if (e1 && s2 && !s1 && !e2) return (s2 - e1) / 60000 - expectedMin;
  return null;
}

function fmtMoney(v) {
  return (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// Horário do ajuste interpretado no fuso da loja (não do navegador).
function timeOnDate(dateStr, timeStr, tz) {
  if (!timeStr) return null;
  const iso = zonedToISO(dateStr, timeStr, tz);
  return iso ? new Date(iso) : null;
}

export function exportFrequencySheet({ employee, store, start, end, punches, adjustments, vacations, absences, holidays, schedules }) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  // Todo o extrato usa o fuso da loja (próprio, ou o padrão da operação).
  const tz = resolveStoreTz(store);
  const W = 297, H = 210, m = 8;
  const cw = W - m * 2;
  const daily = buildDailyMap(punches);
  // Lista de datas do período (start..end) — suporta mês ou semana.
  const dateList = [];
  { let ds = start; while (ds <= end) { dateList.push(ds); ds = addDaysStr(ds, 1); } }
  const dayCount = dateList.length;
  // Ajustes manuais do gerente (DayAdjustment) têm precedência sobre as marcações,
  // espelhando o cálculo do banco de horas. "worked" preenche os horários do dia;
  // férias/falta justificada suspendem o dia (sem horários no extrato).
  (adjustments || []).forEach((a) => {
    if (!a.date) return;
    if (a.kind === "worked") {
      daily[a.date] = {
        entry: a.entry_time ? timeOnDate(a.date, a.entry_time, tz) : null,
        lunch_out: a.lunch_out_time ? timeOnDate(a.date, a.lunch_out_time, tz) : null,
        lunch_in: a.lunch_in_time ? timeOnDate(a.date, a.lunch_in_time, tz) : null,
        exit: a.exit_time ? timeOnDate(a.date, a.exit_time, tz) : null,
      };
    } else {
      daily[a.date] = { entry: null, lunch_out: null, lunch_in: null, exit: null };
    }
  });
  // Saldo do banco de horas do período (idêntico ao cálculo do Banco de Horas):
  // trabalhado/ajustado contam horas, falta debita jornada, férias/atestado/folga são excluídos.
  const periodStart = start;
  const periodEnd = end;
  const { balance: periodBalance, balanceMin: periodBalanceMin, days: periodDays, holidayWorkedMin, overtimeWorkedMin, weeklyCompensationMin, folgaDebitMin, overtimePayableMin, nightOvertimeMin } = computeEmployeeDays({
    employee, store, punches, absences: absences || [], vacations: vacations || [], adjustments,
    holidays: holidays || [], schedules: schedules || [], start: periodStart, end: periodEnd, today: new Date(),
  });
  const dayStatus = {};
  periodDays.forEach((d) => { dayStatus[d.date] = d; });
  // Saldo exibido em HH:mm (minutos inteiros) — evita o arredondamento decimal que
  // fazia -5h39 aparecer como "-5.7h" no rodapé do extrato.
  const saldoStr = fmtDuration(periodBalanceMin) || "00:00";
  // Extras do turno noturno (loja com o recurso ativo) — taxa especial opcional.
  const nightMin = nightOvertimeMin || 0;
  const nightRate = nightShiftRate(store);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("CONTROLE DE FREQUÊNCIA", W / 2, m + 4, { align: "center" });
  let y = m + 7;

  const rowH = 6, half = cw / 2;
  const rows = [
    ["Empregador", store?.name || "—", "CNPJ/CEI", store?.cnpj || "—"],
    ["Endereço", store?.address || "—", "Período", periodText(start, end)],
    ["Atividade", store?.activity || "—", "Lotação", employee?.department || "—"],
    ["Empregado", `${employee?.employee_code ? employee.employee_code + " " : ""}${employee?.full_name || "—"}`, "Cargo / CTPS", `${employee?.role || "—"}${employee?.ctps ? "  ·  CTPS: " + employee.ctps : ""}`],
  ];
  // Mudança de jornada semanal da loja (ex.: 42h em vez de 44h): registrada na
  // loja e impressa no extrato, com a data em que a nova jornada passou a valer.
  const journeyChange = store?.journey_change_date || "";
  const previousJourney = Number(store?.journey_previous_hours) || 0;
  // Jornada semanal em vigor no período: meses anteriores à mudança usam a
  // jornada antiga (ex.: 44h) em vez da nova (42h).
  const weekLabel = fmtWeekHours(weeklyExpectedMinutes(store) * journeyFactorForDate(store, end));
  if (journeyChange) {
    const changeLabel = journeyChange.split("-").reverse().join("/");
    rows.push([
      "Jornada semanal",
      `${weekLabel} por semana`,
      "Mudança de jornada",
      `A partir de ${changeLabel}${previousJourney ? ` (antes ${previousJourney}h semanais)` : ""}`,
    ]);
  }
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
    { key: "he", label: "Saldo", w: 24 },
    ...(store?.require_epi ? [{ key: "epi", label: "EPI (cap./colete/bota)", w: 46 }] : []),
    { key: "ass", label: "Assinatura", w: 0 },
  ];
  const punchesByDay = {};
  (punches || []).forEach((p) => {
    const d = p.work_date || (p.timestamp || "").slice(0, 10);
    (punchesByDay[d] = punchesByDay[d] || []).push(p);
  });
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
  const rowH2 = Math.max(4, (footerY - 2 - headerBottom) / dayCount);
  const bottomY = headerBottom + dayCount * rowH2;

  let totalWorkedMin = 0;
  let faltaTardeMin = 0;
  for (let i = 0; i < dayCount; i++) {
    const dstr = dateList[i];
    const dow = dowOfDateStr(dstr);
    const isSunday = dow === 0;
    const ry = headerBottom + i * rowH2;
    if (isSunday) {
      doc.setFillColor(228, 228, 228);
      doc.rect(m, ry, cw, rowH2, "F");
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    const dp = daily[dstr] || {};
    const st = dayStatus[dstr];
    // Horas em feriado não entram nas horas normais — são pagas à parte.
    if ((!st || st.closed) && !st?.isHoliday) totalWorkedMin += workedMinutes(dp) || 0;
    const balance = dailyBalanceMinutes(dp, store, dow, dstr);
    // Saiu de manhã e não voltou à tarde: falta do turno da tarde, com as horas devendo.
    const missTarde = st && st.closed !== false && !st?.isHoliday ? afternoonMissMinutes(dp, store, dow, tz, dstr) : 0;
    if (missTarde > 0) faltaTardeMin += missTarde;
    // Falta parcial (só exibição): presença em um período e nenhuma no outro,
    // com a manhã/tarde dividida pelos horários de intervalo da escala.
    const partial = st && st.closed !== false && !st?.isHoliday
      ? partialAbsencePeriod({ punches: punchesByDay[dstr] || [], employee, store, dow, tz })
      : null;
    const vals = {
      dia: String(parseInt(dstr.slice(8), 10)),
      e1: dp.entry ? fmtTime(dp.entry, tz) : "",
      s1: dp.lunch_out ? fmtTime(dp.lunch_out, tz) : "",
      e2: dp.lunch_in ? fmtTime(dp.lunch_in, tz) : "",
      s2: dp.exit ? fmtTime(dp.exit, tz) : "",
      // Dia com abono parcial: o saldo vem do motor (trabalhado + abonado - jornada).
      he: st?.isHoliday ? "" : fmtDuration(st?.partialAbonoMin > 0 ? st.balanceMin : balance),
      epi: epiDayLabel(punchesByDay[dstr]),
    };
    cols.forEach((c, i) => {
      if (c.key === "ass") {
        let text = st?.partialAbonoMin > 0 ? partialAbonoLabel(st, store, dow) : "";
        if (!text && st) text = emptyDayLabel(st);
        if (!text && st?.isHoliday) text = st.note ? `Feriado — ${st.note}` : "Feriado";
        if (!text && st && st.closed === false) text = "Em andamento";
        if (!text && partial === "morning") text = PARTIAL.morning;
        if (!text && partial === "afternoon") {
          text = missTarde > 0 ? `${PARTIAL.afternoon} (${fmtDuration(missTarde)})` : PARTIAL.afternoon;
        }
        if (!text && missTarde > 0) text = `Falta no turno da tarde (${fmtDuration(missTarde)})`;
        if (!text && isSunday) text = "Domingo";
        // Dia em que a nova jornada semanal passou a valer — fica marcado no extrato.
        if (journeyChange && dstr === journeyChange) {
          const label = `Nova jornada ${weekLabel}/semana`;
          text = text ? `${text} · ${label}` : label;
        }
        if (text) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7);
          const colW = xs[i + 1] - xs[i] - 3;
          const lines = doc.splitTextToSize(text, colW);
          doc.text(lines[0] || text, xs[i] + 1.5, ry + rowH2 / 2 + 0.5, { baseline: "middle" });
        }
      } else {
        doc.text(vals[c.key] || "", xs[i] + c.w / 2, ry + rowH2 / 2 + 0.5, { align: "center", baseline: "middle" });
      }
    });
  }

  // grid lines
  xs.forEach((x) => doc.line(x, tableTop, x, bottomY));
  for (let i = 0; i <= dayCount; i++) {
    doc.line(m, headerBottom + i * rowH2, m + cw, headerBottom + i * rowH2);
  }
  doc.rect(m, tableTop, cw, bottomY - tableTop);

  // Saldo de horas do período (banco de horas) — pode ser negativo (devido) ou positivo.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text(`Saldo de horas no período: ${saldoStr}`, m, bottomY + 5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  // Horas extras a pagar = overtime trabalhado líquido da folga de compensação.
  // Folgas de compensação consomem o crédito de extras — não são pagas em dinheiro.
  const extraPayStr = fmtDuration(overtimePayableMin) || "00:00";
  const footParts = [`a pagar (líquido): ${extraPayStr}`, `trabalhadas: ${fmtDuration(overtimeWorkedMin) || "00:00"}`];
  if (weeklyCompensationMin > 0) footParts.push(`comp. semana: ${fmtDuration(weeklyCompensationMin)}`);
  if (folgaDebitMin > 0) footParts.push(`comp. folga: ${fmtDuration(folgaDebitMin)}`);
  if (nightMin > 0) footParts.push(`turno noturno: ${fmtDuration(nightMin)}${nightRate ? "" : " (taxa a definir)"}`);
  if (faltaTardeMin > 0) footParts.push(`falta turno tarde: ${fmtDuration(-faltaTardeMin)}`);
  doc.text(`Horas extras — ${footParts.join("  ·  ")}`, m + cw * 0.5, bottomY + 5);
  if (holidayWorkedMin > 0) {
    doc.text(`Horas em feriado (a pagar à parte): ${fmtDuration(holidayWorkedMin)}`, m + cw * 0.5, bottomY + 10);
  }

  // assinatura do colaborador
  const fy = H - 8;
  doc.setDrawColor(0);
  doc.line(m + cw * 0.32, fy, m + cw * 0.68, fy);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Assinatura do Colaborador", W / 2, fy + 4, { align: "center" });

  // ---- Página 2: Resumo de remuneração (fechamento da folha) ----
  doc.addPage();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("RESUMO DE REMUNERAÇÃO", W / 2, m + 5, { align: "center" });
  let ry2 = m + 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`${employee?.full_name || "—"}  ·  ${employee?.role || "—"}  ·  ${store?.name || "—"}`, m, ry2);
  doc.text(`Período: ${periodText(start, end)}`, m, ry2 + 5);
  ry2 += 14;

  const base = Number(employee?.base_salary) || 0;
  const pct = Number(employee?.additional_percent) || 0;
  const effSalary = base * (1 + pct / 100);
  const hourly = Number(employee?.hourly_rate) || 0;
  const overtime = Number(employee?.overtime_rate) || 0;
  const normalMin = Math.max(0, totalWorkedMin - overtimeWorkedMin);
  const normalHours = normalMin / 60;
  const payableHours = overtimePayableMin / 60;
  const normalValue = normalHours * hourly;
  // Extras comuns pagos na taxa padrão; o bloco do turno noturno, na taxa
  // especial da loja. Taxa não definida: horas listadas como pendentes.
  const commonPayableMin = Math.max(0, overtimePayableMin - nightMin);
  const nightValue = nightRate ? (nightMin / 60) * nightRate : 0;
  const extraValue = (commonPayableMin / 60) * overtime + nightValue;
  const transport = Number(employee?.transport_allowance) || 0;
  const meal = Number(employee?.meal_allowance) || 0;
  const totalGross = effSalary + extraValue + transport + meal;

  const sumRows = [
    ["Salário base", fmtMoney(base)],
    [`Adicional (${pct}%)`, fmtMoney(effSalary - base)],
    ["Salário efetivo", fmtMoney(effSalary)],
    ["Horas normais trabalhadas", `${fmtDuration(normalMin) || "00:00"} (${normalHours.toFixed(2)}h)`],
    ["Valor de horas normais", fmtMoney(normalValue)],
    ["Horas extras trabalhadas (bruto)", `${fmtDuration(overtimeWorkedMin) || "00:00"} (${(overtimeWorkedMin / 60).toFixed(2)}h)`],
  ];
  if (weeklyCompensationMin > 0) {
    sumRows.push(["Compensadas na semana", `-${fmtDuration(weeklyCompensationMin) || "00:00"}`]);
  }
  if (folgaDebitMin > 0) {
    sumRows.push(["Compensadas por folga", `-${fmtDuration(folgaDebitMin) || "00:00"}`]);
  }
  if (faltaTardeMin > 0) {
    sumRows.push(["Faltas — turno da tarde", `-${fmtDuration(faltaTardeMin) || "00:00"}`]);
  }
  if (holidayWorkedMin > 0) {
    sumRows.push(["Horas em feriado (a pagar à parte)", fmtDuration(holidayWorkedMin) || "00:00"]);
  }
  sumRows.push(
    ["Horas extras a pagar (líquido)", `${fmtDuration(overtimePayableMin) || "00:00"} (${payableHours.toFixed(2)}h)`],
  );
  if (nightMin > 0) {
    sumRows.push([
      "Extras turno noturno",
      `${fmtDuration(nightMin) || "00:00"} (${(nightMin / 60).toFixed(2)}h)${nightRate ? ` — ${fmtMoney(nightValue)}` : " — taxa a definir"}`,
    ]);
  }
  sumRows.push(
    ["Valor de horas extras", fmtMoney(extraValue)],
    ["Saldo de horas (banco)", saldoStr],
    ["Vale-transporte", fmtMoney(transport)],
    ["Vale-alimentação", fmtMoney(meal)],
  );
  doc.setDrawColor(180);
  sumRows.forEach((r, i) => {
    const yy = ry2 + i * 7;
    doc.line(m, yy, m + cw, yy);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(r[0], m + 2, yy + 2);
    doc.setFont("helvetica", "bold");
    doc.text(r[1], m + cw - 2, yy + 2, { align: "right" });
  });
  const totalY = ry2 + sumRows.length * 7;
  doc.line(m, totalY, m + cw, totalY);
  doc.setFillColor(235, 235, 235);
  doc.rect(m, totalY, cw, 10, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("TOTAL GERAL", m + 2, totalY + 3.5, { baseline: "middle" });
  doc.text(fmtMoney(totalGross), m + cw - 2, totalY + 3.5, { align: "right", baseline: "middle" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  let calcNote = "Cálculo automático: hora normal = salário efetivo ÷ 220h · hora extra = hora normal × 1,5";
  if (nightMin > 0 && nightRate) calcNote += ` · turno noturno: R$ ${nightRate.toFixed(2)}/h`;
  doc.text(calcNote, m, H - 6);

  // ---- Seção de alterações no rodapé do extrato (ajustes de dia + edições de marcação) ----
  const DAY_ADJ_KIND_LABEL = {
    worked: "Trabalhado",
    falta: "Falta não justificada",
    justified_absence: "Falta justificada",
    ferias: "Férias",
    folga: "Folga",
    feriado: "Feriado",
    other: "Outro",
  };
  const alteracoes = [];
  (adjustments || []).forEach((a) => {
    if (!a.date || a.date < periodStart || a.date > periodEnd) return;
    alteracoes.push({
      date: a.date,
      tipo: `Ajuste de dia — ${DAY_ADJ_KIND_LABEL[a.kind] || a.kind}`,
      motivo: reasonDisplay(a.adjustment_reason, a.reason),
    });
  });
  (punches || []).forEach((p) => {
    if (!p.edit_reason_key) return;
    const d = p.work_date || (p.timestamp || "").slice(0, 10);
    if (d < periodStart || d > periodEnd) return;
    alteracoes.push({
      date: d,
      tipo: `Edição de marcação — ${punchMeta(p.punch_type).label}`,
      motivo: reasonDisplay(p.edit_reason_key, p.edit_reason),
    });
  });
  alteracoes.sort((a, b) => a.date.localeCompare(b.date));

  if (alteracoes.length > 0) {
    doc.addPage();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("ALTERAÇÕES REGISTRADAS NO PERÍODO", W / 2, m + 5, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`Período: ${periodText(start, end)}`, m, m + 11);
    let ay = m + 18;
    const colDate = m, colTipo = m + 38, motivoX = m + 120;
    const motivoW = m + cw - motivoX;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("DATA", colDate, ay);
    doc.text("TIPO", colTipo, ay);
    doc.text("MOTIVO", motivoX, ay);
    doc.setDrawColor(120);
    doc.line(m, ay + 1.5, m + cw, ay + 1.5);
    ay += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    alteracoes.forEach((a) => {
      const motivoLines = doc.splitTextToSize(a.motivo || "—", motivoW - 2);
      const tipoLines = doc.splitTextToSize(a.tipo, motivoX - colTipo - 2);
      const rowH = Math.max(5, Math.max(motivoLines.length, tipoLines.length) * 3.6);
      if (ay + rowH > H - m) { doc.addPage(); ay = m + 5; }
      doc.text(a.date.split("-").reverse().join("/"), colDate, ay);
      doc.text(tipoLines, colTipo, ay);
      doc.text(motivoLines, motivoX, ay);
      ay += rowH;
      doc.setDrawColor(225);
      doc.line(m, ay, m + cw, ay);
    });
  }

  const name = (employee?.full_name || "funcionario").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  doc.save(`controle-frequencia-${name}-${start}.pdf`);
}

function drawCell(doc, x, y, w, h, label, value) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text(label + ":", x + 1.5, y + h / 2 + 1, { baseline: "middle" });
  const lw = doc.getTextWidth(label + ":");
  doc.setFont("helvetica", "normal");
  doc.text(String(value ?? ""), x + 1.5 + lw + 1, y + h / 2 + 1, { baseline: "middle" });
}