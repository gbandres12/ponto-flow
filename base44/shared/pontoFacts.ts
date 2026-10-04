// Fatos do dia para os avisos do Telegram.
//
// Espelha as regras do motor de banco de horas (src/lib/hourBankCalc.js)
// para UM dia: dia útil pela jornada da loja (weekly_schedule, com fallback
// daily_hours/works_saturday), exclusões de férias, atestado, ajuste manual,
// feriado, folga e limite pela data de admissão. Tudo em minutos inteiros.

export const WEEK_DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const formatterCache = {};
function zonedParts(dateOrIso, tz) {
  if (!formatterCache[tz]) {
    formatterCache[tz] = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      hour12: false,
    });
  }
  const parts = formatterCache[tz].formatToParts(new Date(dateOrIso));
  const o = {};
  parts.forEach((p) => { if (p.type !== "literal") o[p.type] = p.value; });
  if (o.hour === "24") o.hour = "00";
  return o;
}

// "Hoje" no fuso fixo da operação: data (YYYY-MM-DD) e hora (0-23).
export function zonedToday(tz) {
  const p = zonedParts(new Date(), tz);
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    hour: Number(p.hour),
    minute: Number(p.minute),
  };
}

// Hora (HH:mm) do instante no fuso fixo da operação.
export function zonedTimeOf(iso, tz) {
  const p = zonedParts(iso, tz);
  return `${p.hour}:${p.minute}`;
}

function toMin(t) {
  const [h, m] = String(t).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function dowOf(dateStr) {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay();
}

function shiftMinutes(shift) {
  if (!shift || !shift.start || !shift.end) return 0;
  let mins = toMin(shift.end) - toMin(shift.start);
  if (mins < 0) mins += 24 * 60;
  if (shift.break_start && shift.break_end) {
    let b = toMin(shift.break_end) - toMin(shift.break_start);
    if (b < 0) b += 24 * 60;
    mins -= b;
  }
  return Math.max(0, mins);
}

// Minutos esperados para o dia da semana (0=domingo) — igual ao motor.
export function expectedMinutesForDay(store, dow) {
  const ws = store && store.weekly_schedule;
  if (ws && ws[WEEK_DAYS[dow]]) {
    const cfg = ws[WEEK_DAYS[dow]];
    if (!cfg || !cfg.workday) return 0;
    if (typeof cfg.expected_hours === "number" && cfg.expected_hours > 0) {
      return Math.round(cfg.expected_hours * 60);
    }
    return (cfg.shifts || []).reduce((s, sh) => s + shiftMinutes(sh), 0);
  }
  const dailyHours = Number(store && store.daily_hours) > 0 ? Number(store.daily_hours) : 8;
  const worksSaturday = !!(store && store.works_saturday);
  if (dow === 0) return 0;
  if (dow === 6) return worksSaturday ? Math.round(dailyHours * 60) : 0;
  return Math.round(dailyHours * 60);
}

// Início esperado do primeiro turno do dia, quando a jornada define turnos.
// Lojas só com daily_hours (fallback) não têm horário de entrada conhecido.
export function firstShiftStart(store, dow) {
  const ws = store && store.weekly_schedule;
  if (ws && ws[WEEK_DAYS[dow]]) {
    const cfg = ws[WEEK_DAYS[dow]];
    if (!cfg || !cfg.workday) return null;
    const shifts = cfg.shifts || [];
    return shifts.length > 0 ? shifts[0].start : null;
  }
  return null;
}

// Fim da manhã e início da tarde da jornada do dia (null = loja sem almoço).
function afternoonBounds(store, dow) {
  const cfg = store && store.weekly_schedule && store.weekly_schedule[WEEK_DAYS[dow]];
  const shifts = (cfg && cfg.workday && cfg.shifts) || [];
  if (shifts.length >= 2) return { cutoff: shifts[0].end, start: shifts[1].start };
  if (shifts[0] && shifts[0].break_start && shifts[0].break_end) return { cutoff: shifts[0].break_start, start: shifts[0].break_end };
  if (cfg && shifts.length === 1) return null;
  return { cutoff: "12:00", start: null };
}

// Feriado em vigor na data para a loja: lista geral + feriados da própria loja.
export function findHoliday(holidays, dateStr, storeId) {
  return (holidays || []).find(
    (h) =>
      (!h.store_id || h.store_id === storeId) &&
      (h.date === dateStr || (!!h.recurring && String(h.date).slice(5) === dateStr.slice(5)))
  ) || null;
}

export const MISSING_LABELS = {
  entry: "entrada",
  lunch_out: "saída para o almoço",
  lunch_in: "volta do almoço",
  exit: "saída",
};

// Fatos de um funcionário em uma data, para o aviso do fim do dia.
// Retorna { skip: motivo } quando o dia não se aplica ao aviso.
export function dayFactsForEmployee({ employee, store, punches, absences, vacations, adjustments, holidays, dateStr, tz }) {
  const hire = employee.hire_date;
  if (hire && dateStr < hire) return { skip: "antes_da_admissao" };

  const vac = (vacations || []).find(
    (v) => v.employee_id === employee.id && v.start_date <= dateStr && v.end_date >= dateStr
  );
  if (vac) return { skip: "ferias" };

  const abs = (absences || []).find((a) => a.employee_id === employee.id && a.date === dateStr);
  if (abs) return { skip: "atestado" };

  const adj = (adjustments || []).find((a) => a.employee_id === employee.id && a.date === dateStr);
  if (adj) return { skip: "ajuste_manual" };

  const holiday = findHoliday(holidays, dateStr, employee.store_id);
  const dow = dowOf(dateStr);
  const expectedMin = holiday ? 0 : expectedMinutesForDay(store, dow);

  const dayPunches = (punches || []).filter(
    (p) => p.employee_id === employee.id && (p.work_date || String(p.timestamp || "").slice(0, 10)) === dateStr
  );

  if (dayPunches.length === 0) {
    if (holiday) return { skip: "feriado" };
    if (expectedMin <= 0) return { skip: "folga" };
    return { falta: true };
  }

  // Tipos presentes no dia (tipos legados in/out contam como entrada/saída).
  const types = new Set();
  let entryIso = null;
  dayPunches.forEach((p) => {
    let t = p.punch_type;
    if (t === "in") t = "entry";
    if (t === "out") t = "exit";
    types.add(t);
    if (t === "entry" && (!entryIso || p.timestamp < entryIso)) entryIso = p.timestamp;
  });

  // Chegou só à tarde: entrada depois do fim da manhã vira turno de tarde
  // (só entrada e saída; atraso medido pelo início da tarde).
  const bounds = afternoonBounds(store, dow);
  const afternoon = !!(bounds && entryIso && toMin(zonedTimeOf(entryIso, tz)) >= toMin(bounds.cutoff));
  const twoPunch = employee.two_punch || afternoon;
  const required = twoPunch ? ["entry", "exit"] : ["entry", "lunch_out", "lunch_in", "exit"];
  const missing = required
    .filter((t) => !types.has(t))
    .map((t) => MISSING_LABELS[t]);

  let lateMin = 0;
  const shiftStart = employee.two_punch ? employee.shift_start || null : afternoon ? bounds.start : firstShiftStart(store, dow);
  const expectedStart = !holiday && expectedMin > 0 && types.has("entry") ? shiftStart : null;
  if (expectedStart && entryIso) {
    const late = toMin(zonedTimeOf(entryIso, tz)) - toMin(expectedStart);
    if (late > 0) lateMin = late;
  }

  return {
    falta: false,
    entryTime: entryIso ? zonedTimeOf(entryIso, tz) : null,
    lateMin,
    missing,
  };
}