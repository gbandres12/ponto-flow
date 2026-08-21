import { kindLabel } from "@/lib/leaveKinds";

// Cálculo do banco de horas por funcionário.
//
// Regras (definidas com o cliente):
//  - Contam apenas dias passados até hoje (inclusive). Dias futuros do período são ignorados.
//  - Jornada por loja (store.daily_hours, padrão 8h). Sábado conta como dia útil
//    quando store.works_saturday = true (compensa a jornada semanal); domingo é folga.
//  - Férias e atestados cobrindo o dia => "fora do cálculo" (justificado, excluído do saldo).
//  - Ajuste avulso do gerente:
//      kind "worked"            => conta como horas trabalhadas (saldo do dia = hours - 8)
//      kind "justified_absence" => fora do cálculo (excluído, não debita 8h)
//      kind "ferias"            => fora do cálculo (excluído, não debita 8h)
//      kind "other"            => fora do cálculo (excluído)
//  - Dia útil (seg-sex) sem marcação e sem justificativa => FALTA (-8h).
//  - Dia com marcações => trabalhado (saldo = horas reais - 8).

export const DAY_STATUS = {
  folga: "folga",
  folga_debitada: "folga_debitada",
  ferias: "ferias",
  atestado: "atestado",
  justificado: "justificado",
  ajustado: "ajustado",
  trabalhado: "trabalhado",
  falta: "falta",
};

export const EXPECTED_DAILY = 8;

export const WEEK_DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function shiftHours(shift) {
  if (!shift || !shift.start || !shift.end) return 0;
  const toMins = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + (m || 0); };
  let mins = toMins(shift.end) - toMins(shift.start);
  if (mins < 0) mins += 24 * 60;
  if (shift.break_start && shift.break_end) {
    let b = toMins(shift.break_end) - toMins(shift.break_start);
    if (b < 0) b += 24 * 60;
    mins -= b;
  }
  return Math.max(0, mins / 60);
}

// Horas esperadas para um dia da semana (0=domingo .. 6=sábado).
// Usa weekly_schedule da loja quando configurado; senão fallback em daily_hours/works_saturday.
export function expectedHoursForDay(store, dow) {
  const ws = store?.weekly_schedule;
  if (ws && ws[WEEK_DAYS[dow]]) {
    const cfg = ws[WEEK_DAYS[dow]];
    if (!cfg || !cfg.workday) return 0;
    if (typeof cfg.expected_hours === "number" && cfg.expected_hours > 0) return cfg.expected_hours;
    return (cfg.shifts || []).reduce((s, sh) => s + shiftHours(sh), 0);
  }
  const dailyHours = Number(store?.daily_hours) > 0 ? Number(store.daily_hours) : EXPECTED_DAILY;
  const worksSaturday = !!store?.works_saturday;
  if (dow === 0) return 0;
  if (dow === 6) return worksSaturday ? dailyHours : 0;
  return dailyHours;
}

export function weeklyExpectedHours(store) {
  let total = 0;
  for (let dow = 0; dow < 7; dow++) total += expectedHoursForDay(store, dow);
  return total;
}

export function defaultWeeklySchedule() {
  const weekdayShifts = [{ start: "08:30", end: "17:00", break_start: "12:00", break_end: "12:30" }];
  return {
    monday: { workday: true, shifts: weekdayShifts },
    tuesday: { workday: true, shifts: weekdayShifts },
    wednesday: { workday: true, shifts: weekdayShifts },
    thursday: { workday: true, shifts: weekdayShifts },
    friday: { workday: true, shifts: weekdayShifts },
    saturday: { workday: true, shifts: [{ start: "08:30", end: "12:00" }, { start: "12:30", end: "17:00" }] },
    sunday: { workday: false, shifts: [] },
  };
}

export function periodRange(period, periodDate) {
  if (period === "week") {
    const d = new Date(periodDate + "T00:00");
    const dow = (d.getDay() + 6) % 7; // segunda = 0
    const start = new Date(d); start.setDate(d.getDate() - dow);
    const end = new Date(start); end.setDate(start.getDate() + 6);
    return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
  }
  const [y, m] = periodDate.split("-").map(Number);
  return { start: `${y}-${String(m).padStart(2, "0")}-01`, end: new Date(y, m, 0).toISOString().slice(0, 10) };
}

function overlaps(vacation, dateStr) {
  const d = new Date(dateStr + "T00:00");
  const s = new Date(vacation.start_date + "T00:00");
  const e = new Date(vacation.end_date + "T00:00");
  return d >= s && d <= e;
}

function dayWorkedHours(recs) {
  let entry = null, lunchOut = null, lunchIn = null, exit = null;
  recs.forEach((r) => {
    const t = new Date(r.timestamp);
    if (r.punch_type === "entry" && (!entry || t < entry)) entry = t;
    else if (r.punch_type === "lunch_out" && (!lunchOut || t < lunchOut)) lunchOut = t;
    else if (r.punch_type === "lunch_in" && (!lunchIn || t < lunchIn)) lunchIn = t;
    else if (r.punch_type === "exit" && (!exit || t > exit)) exit = t;
  });
  // Legado in/out preenche só se faltar o tipo novo
  recs.forEach((r) => {
    const t = new Date(r.timestamp);
    if (r.punch_type === "in" && !entry) entry = t;
    else if (r.punch_type === "out" && !exit) exit = t;
  });
  const now = new Date();
  let hours = 0;
  if (entry && lunchOut && lunchIn && exit) {
    hours = (lunchOut - entry) / 3600000 + (exit - lunchIn) / 3600000;
  } else if (entry && lunchOut && lunchIn) {
    hours = (lunchOut - entry) / 3600000 + Math.max(0, ((exit || now) - lunchIn) / 3600000);
  } else if (entry && exit) {
    hours = (exit - entry) / 3600000;
  } else if (entry) {
    hours = (now - entry) / 3600000;
  }
  return Math.max(0, hours);
}

export function computeEmployeeDays({ employee, store, punches, absences, vacations, adjustments, start, end, today = new Date() }) {
  const todayStr = (today instanceof Date ? today : new Date()).toISOString().slice(0, 10);
  const empPunches = punches.filter((p) => p.employee_id === employee.id);
  const empAbs = absences.filter((a) => a.employee_id === employee.id);
  const empVac = vacations.filter((v) => v.employee_id === employee.id);
  const empAdj = adjustments.filter((a) => a.employee_id === employee.id);

  const days = [];
  const cursor = new Date(start + "T00:00");
  while (cursor.toISOString().slice(0, 10) <= end) {
    const ds = cursor.toISOString().slice(0, 10);
    if (ds > todayStr) break; // futuro: ignora
    const dow = cursor.getDay();
    const expectedHours = expectedHoursForDay(store, dow);
    const isWeekend = expectedHours <= 0;

    const vac = empVac.find((v) => overlaps(v, ds));
    const abs = empAbs.find((a) => a.date === ds);
    const adj = empAdj.find((a) => a.date === ds);
    const dayPunches = empPunches.filter((p) => (p.work_date || (p.timestamp || "").slice(0, 10)) === ds);

    let status, hours = 0, balance = 0, note = "";

    if (vac) {
      status = DAY_STATUS.ferias;
      note = kindLabel(vac.kind);
    } else if (abs) {
      status = DAY_STATUS.atestado;
      note = abs.reason || abs.type || "Atestado";
    } else if (adj) {
      if (adj.kind === "worked") {
        const h = Number(adj.hours) || 0;
        hours = h;
        status = DAY_STATUS.ajustado;
        balance = h - expectedHours;
        note = adj.reason || "Ajuste manual";
      } else if (adj.kind === "ferias") {
        status = DAY_STATUS.ferias;
        note = adj.reason || "Férias";
      } else if (adj.kind === "folga") {
        status = DAY_STATUS.folga_debitada;
        balance = -expectedHours;
        note = adj.reason || "Folga";
      } else {
        status = DAY_STATUS.justificado;
        note = adj.reason || "Falta justificada";
      }
    } else if (dayPunches.length > 0) {
      hours = dayWorkedHours(dayPunches);
      status = DAY_STATUS.trabalhado;
      balance = hours - expectedHours;
    } else if (isWeekend) {
      status = DAY_STATUS.folga;
    } else {
      status = DAY_STATUS.falta;
      balance = -expectedHours;
    }

    days.push({ date: ds, weekday: dow, status, hours, balance, note });
    cursor.setDate(cursor.getDate() + 1);
  }

  const counted = days.filter((d) => [DAY_STATUS.trabalhado, DAY_STATUS.ajustado, DAY_STATUS.falta, DAY_STATUS.folga_debitada].includes(d.status));
  const balance = counted.reduce((s, d) => s + d.balance, 0);
  const workedDays = days.filter((d) => d.status === DAY_STATUS.trabalhado || d.status === DAY_STATUS.ajustado).length;
  const faltas = days.filter((d) => d.status === DAY_STATUS.falta).length;
  const justificados = days.filter((d) => [DAY_STATUS.ferias, DAY_STATUS.atestado, DAY_STATUS.justificado].includes(d.status)).length;

  return { days, balance, workedDays, faltas, justificados, expected: weeklyExpectedHours(store) };
}

// Dias do período (para um funcionário) com conjunto de batidas incompleto:
// tem ao menos uma batida mas faltam tipos de entry/lunch_out/lunch_in/exit.
export function incompletePunchDaysForEmployee(punches, employeeId, start, end) {
  const byDate = {};
  punches.forEach((p) => {
    if (p.employee_id !== employeeId) return;
    const d = p.work_date || (p.timestamp || "").slice(0, 10);
    if (!d || d < start || d > end) return;
    (byDate[d] = byDate[d] || new Set()).add(p.punch_type);
  });
  const required = ["entry", "lunch_out", "lunch_in", "exit"];
  let count = 0;
  Object.values(byDate).forEach((types) => {
    if (types.size === 0) return;
    if (required.some((t) => !types.has(t))) count++;
  });
  return count;
}