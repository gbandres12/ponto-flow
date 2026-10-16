// Compensação de turno noturno e bônus quinzenal.
// Cada função é um no-op quando a flag da loja está desligada — lojas sem as
// flags (todas exceto Borré Beach hoje) não são afetadas em nada.

import { addDaysStr, dowOfDateStr, lastDayOfMonthStr, resolveStoreTz, zonedTimeStr } from "@/lib/timezone";

const WEEK_DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const toMin = (t) => { const [h, m] = String(t).split(":").map(Number); return (h || 0) * 60 + (m || 0); };

// Atraso (minutos) da primeira entrada em relação ao início do primeiro turno.
// Usa o fuso da loja para extrair a hora local da batida.
export function lateMinutesForDay(dayPunches, store, dateStr, tz) {
  const dow = dowOfDateStr(dateStr);
  const cfg = store?.weekly_schedule?.[WEEK_DAYS[dow]];
  if (!cfg || !cfg.workday || !cfg.shifts?.length) return 0;
  const shiftStart = cfg.shifts[0].start;
  if (!shiftStart) return 0;
  const entries = (dayPunches || [])
    .filter((p) => p.punch_type === "entry" || p.punch_type === "in")
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  if (entries.length === 0) return 0;
  const entryMin = toMin(zonedTimeStr(entries[0].timestamp, tz));
  return Math.max(0, entryMin - toMin(shiftStart));
}

// Funcionário trabalhou o turno noturno: tem um segundo "entry" (após o diurno).
function workedNightShift(dayPunches) {
  const entries = (dayPunches || []).filter((p) => p.punch_type === "entry" || p.punch_type === "in");
  return entries.length >= 2;
}

// Aplica a compensação de turno noturno aos dias apurados.
//   Terça (dow=2) com turno noturno → Quarta vira folga (sem débito).
//   Sexta (dow=5) com turno noturno → meio sábado pago (special_day_rate / 2).
// Mutação apenas em lojas com night_compensation_enabled — demais lojas: no-op.
export function applyNightCompensation(days, store, punches, employee) {
  if (!store?.night_compensation_enabled) return { wednesdayOffCount: 0, fridayPayAmount: 0, fridayPending: false };
  const empPunches = (punches || []).filter((p) => p.employee_id === employee?.id);
  let wednesdayOffCount = 0;
  let fridayPayAmount = 0;
  let fridayPending = false;

  days.forEach((d) => {
    if (d.weekday !== 2 && d.weekday !== 5) return;
    const dayPunches = empPunches.filter((p) => (p.work_date || (p.timestamp || "").slice(0, 10)) === d.date);
    if (!workedNightShift(dayPunches)) return;

    if (d.weekday === 2) {
      const wed = days.find((dd) => dd.date === addDaysStr(d.date, 1));
      if (wed && (wed.status === "falta" || wed.status === "em_andamento")) {
        wed.status = "folga";
        wed.balanceMin = 0;
        wed.balance = 0;
        wed.note = "Folga compensada (turno noturno terça)";
        wed.closed = false;
        wednesdayOffCount++;
      }
    } else if (d.weekday === 5) {
      const rate = Number(employee?.special_day_rate);
      if (Number.isFinite(rate) && rate > 0) {
        fridayPayAmount += rate / 2;
      } else {
        fridayPending = true;
      }
    }
  });

  return { wednesdayOffCount, fridayPayAmount, fridayPending };
}

// Bônus quinzenal: sem faltas e sem atraso acima de 15 min em qualquer dia
// (diário, não acumulado). Retorna o valor por quinzena e os desqualificadores.
// Apenas lojas com fortnight_bonus_enabled.
export function computeFortnightBonus(employee, days, punches, store, monthStr) {
  if (!store?.fortnight_bonus_enabled) return { enabled: false, totalAmount: 0, fortnights: [] };
  const amount = Number(store.fortnight_bonus_amount) || 100;
  const tz = resolveStoreTz(store);
  const [y, m] = (monthStr || "").split("-").map(Number);
  if (!y || !m) return { enabled: true, totalAmount: 0, fortnights: [] };

  const fortnights = [
    { label: "1ª quinzena", start: `${y}-${String(m).padStart(2, "0")}-01`, end: `${y}-${String(m).padStart(2, "0")}-15` },
    { label: "2ª quinzena", start: `${y}-${String(m).padStart(2, "0")}-16`, end: lastDayOfMonthStr(y, m) },
  ];

  const empPunches = (punches || []).filter((p) => p.employee_id === employee?.id);

  const results = fortnights.map((f) => {
    const fDays = days.filter((d) => d.date >= f.start && d.date <= f.end);
    const disqualifiers = [];
    const faltas = fDays.filter((d) => d.status === "falta");
    if (faltas.length > 0) disqualifiers.push(`${faltas.length} falta(s)`);
    fDays.forEach((d) => {
      if (d.status !== "trabalhado" && d.status !== "ajustado") return;
      const dayPunches = empPunches.filter((p) => (p.work_date || (p.timestamp || "").slice(0, 10)) === d.date);
      const late = lateMinutesForDay(dayPunches, store, d.date, tz);
      if (late > 15) disqualifiers.push(`atraso ${late}min em ${d.date.slice(5)}`);
    });
    return { ...f, eligible: disqualifiers.length === 0, amount: disqualifiers.length === 0 ? amount : 0, disqualifiers };
  });

  return { enabled: true, totalAmount: results.reduce((s, r) => s + r.amount, 0), fortnights: results };
}