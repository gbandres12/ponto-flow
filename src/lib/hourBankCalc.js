import { kindLabel } from "@/lib/leaveKinds";
import { abonoWindow } from "@/lib/abonoWindow";
import { applyNightCompensation } from "@/lib/nightCompensation";
import { isNightShiftDay } from "@/lib/nightShift";
import { addDaysStr, dowOfDateStr, lastDayOfMonthStr, resolveStoreTz, zonedDateStr, zonedTodayStr } from "@/lib/timezone";

// Cálculo do banco de horas por funcionário.
//
// Toda a apuração é feita em MINUTOS INTEIROS. A exibição converte para HH:mm
// (via @/lib/hourFormat). Nunca usamos conversão centesimal (0-100).
//
// Regras:
//  - Contam apenas dias passados até hoje (inclusive). Dias futuros do período são ignorados.
//  - Jornada esperada por dia vem da ESCALA DO FUNCIONÁRIO (WorkSchedule) quando
//    ele tem dias cadastrados; dia sem escala cadastrada é folga. Sem escala
//    nenhuma, cai no padrão da loja: expectedMinutesForDay (weekly_schedule da
//    loja, fallback daily_hours/works_saturday, fallback 480 min).
//  - Férias e atestados cobrindo o dia => fora do cálculo (justificado, excluído do saldo).
//  - Atestado/Declaração de Comparecimento PARCIAL (hours_covered < jornada do dia)
//    => abona só as horas informadas; o restante da jornada fica devido (saldo negativo).
//  - Ajuste avulso do gerente:
//      kind "worked"            => conta como trabalhado (saldo = hours - esperado)
//      kind "falta"             => falta não justificada: debita a jornada esperada
//      kind "justified_absence" => fora do cálculo (excluído)
//      kind "ferias"            => fora do cálculo (excluído)
//      kind "folga"             => debita a jornada esperada (folga_debitada)
//      kind "folga_concedida"   => folga avulsa do mês: dia fora do cálculo (sem débito)
//      kind "other"             => fora do cálculo (excluído)
//  - Dia útil (seg-sex) sem marcação e sem justificativa => FALTA (-esperado).
//  - Dia com marcações => trabalhado (saldo = trabalhado - esperado).
//  - Sábado: o excedente além da jornada esperada ABATE o déficit acumulado de seg-sex
//    da mesma semana (compensação). Apenas o excedente remanescente fica como saldo positivo.

export const DAY_STATUS = {
  feriado: "feriado",
  folga: "folga",
  folga_debitada: "folga_debitada",
  ferias: "ferias",
  atestado: "atestado",
  justificado: "justificado",
  ajustado: "ajustado",
  trabalhado: "trabalhado",
  falta: "falta",
  em_andamento: "em_andamento",
};

export const EXPECTED_DAILY = 8; // horas (legado)
export const EXPECTED_DAILY_MIN = 480; // minutos
export const WEEK_DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

// Aceita os dois formatos de turno do sistema:
//  - escala da LOJA (weekly_schedule): { start, end, break_start, break_end }
//  - escala do FUNCIONÁRIO (WorkSchedule): { start_time, end_time, break_start, break_end }
// Ler só um dos formatos zerava a jornada esperada do dia e transformava
// todas as horas trabalhadas em saldo positivo.
export function shiftMinutes(shift) {
  const start = shift?.start ?? shift?.start_time;
  const end = shift?.end ?? shift?.end_time;
  if (!start || !end) return 0;
  const toMins = (t) => {
    const [h, m] = String(t).split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  let mins = toMins(end) - toMins(start);
  if (mins < 0) mins += 24 * 60;
  if (shift.break_start && shift.break_end) {
    let b = toMins(shift.break_end) - toMins(shift.break_start);
    if (b < 0) b += 24 * 60;
    mins -= b;
  }
  return Math.max(0, mins);
}

// Horas (decimal) — legado para componentes que ainda usam horas.
export function shiftHours(shift) {
  return shiftMinutes(shift) / 60;
}

// Fator da jornada em vigor numa data. Antes da data de mudança registrada na
// loja (journey_change_date) vale a jornada ANTERIOR (journey_previous_hours),
// proporcional aos dias da escala. Sem isso o relatório de meses anteriores
// passava a usar a jornada nova (ex.: 8:24) em dias que ainda eram 8:48.
export function journeyFactorForDate(store, dateStr) {
  const change = store?.journey_change_date;
  const previous = Number(store?.journey_previous_hours) || 0;
  if (!change || !previous || !dateStr) return 1;
  if (dateStr >= change) return 1;
  const current = weeklyExpectedMinutes(store);
  if (!current) return 1;
  return (previous * 60) / current;
}

// Minutos esperados para um dia da semana (0=domingo .. 6=sábado).
// Prioridade: weekly_schedule[dia].expected_hours -> soma dos turnos -> fallback.
// Com dateStr, respeita a jornada que valia naquele dia (mudança de jornada).
export function expectedMinutesForDay(store, dow, dateStr) {
  const base = rawExpectedMinutesForDay(store, dow);
  if (!base) return 0;
  return Math.round(base * journeyFactorForDate(store, dateStr));
}

function rawExpectedMinutesForDay(store, dow) {
  const ws = store?.weekly_schedule;
  if (ws && ws[WEEK_DAYS[dow]]) {
    const cfg = ws[WEEK_DAYS[dow]];
    if (!cfg || !cfg.workday) return 0;
    if (typeof cfg.expected_hours === "number" && cfg.expected_hours > 0) {
      return Math.round(cfg.expected_hours * 60);
    }
    return (cfg.shifts || []).reduce((s, sh) => s + shiftMinutes(sh), 0);
  }
  const dailyHours = Number(store?.daily_hours) > 0 ? Number(store.daily_hours) : EXPECTED_DAILY;
  const worksSaturday = !!store?.works_saturday;
  if (dow === 0) return 0;
  if (dow === 6) return worksSaturday ? Math.round(dailyHours * 60) : 0;
  return Math.round(dailyHours * 60);
}

// Horas esperadas (decimal) — legado.
export function expectedHoursForDay(store, dow, dateStr) {
  return expectedMinutesForDay(store, dow, dateStr) / 60;
}

// Segunda-feira (YYYY-MM-DD) da semana de uma data — é a chave da escala que
// vale só naquela semana (week_start do WorkSchedule).
export function weekStartOf(dateStr) {
  return weekStartKey(dateStr);
}

// Escala EFETIVA de uma data: a semana com escala própria manda naquela semana
// (dia sem turno cadastrado nela é folga); fora dela vale a escala padrão,
// que se repete toda semana.
export function schedulesForDate(schedules, dateStr) {
  const list = schedules || [];
  const week = dateStr ? weekStartOf(dateStr) : "";
  const override = week ? list.filter((s) => s.week_start === week) : [];
  if (override.length) return override;
  return list.filter((s) => !s.week_start);
}

// Escala do FUNCIONÁRIO: quando ele tem dias cadastrados (WorkSchedule), ela
// manda no lugar do padrão da loja — dia sem escala cadastrada é folga.
// Com dateStr, respeita a escala daquela semana quando ela existe e a jornada
// que valia naquele dia (antes da mudança de jornada da loja).
export function employeeExpectedMinutesForDay(schedules, store, dow, dateStr) {
  const list = schedules || [];
  if (!list.length) return expectedMinutesForDay(store, dow, dateStr);
  const base = schedulesForDate(list, dateStr)
    .filter((s) => s.day_of_week === WEEK_DAYS[dow])
    .reduce((sum, s) => sum + shiftMinutes(s), 0);
  if (!base) return 0;
  return Math.round(base * employeeJourneyFactor(list, store, dateStr));
}

// Jornada anterior do FUNCIONÁRIO: só corrige os dias anteriores à mudança de
// jornada da loja quando a escala dele acompanha a carga atual da loja (foi
// migrada junto). Escala com carga própria (ex.: 40h) fica como está.
function employeeJourneyFactor(schedules, store, dateStr) {
  const change = store?.journey_change_date;
  if (!change || !dateStr || dateStr >= change) return 1;
  const storeCurrent = weeklyExpectedMinutes(store);
  if (!storeCurrent) return 1;
  const own = schedulesForDate(schedules, dateStr)
    .reduce((sum, s) => sum + shiftMinutes(s), 0);
  if (Math.abs(own - storeCurrent) > 60) return 1;
  return journeyFactorForDate(store, dateStr);
}

export function employeeWeeklyExpectedMinutes(schedules, store, dateStr) {
  let total = 0;
  for (let dow = 0; dow < 7; dow++) total += employeeExpectedMinutesForDay(schedules, store, dow, dateStr);
  return total;
}

export function weeklyExpectedMinutes(store) {
  let total = 0;
  for (let dow = 0; dow < 7; dow++) total += expectedMinutesForDay(store, dow);
  return total;
}

export function weeklyExpectedHours(store) {
  return weeklyExpectedMinutes(store) / 60;
}

// Padrão alinhado ao cenário do cliente: seg-sex 08:30-17:00 com 1h de almoço (7,5h);
// sábado 08:30-12:30 (4h — parte "normal"; a tarde vira compensação).
export function defaultWeeklySchedule() {
  const weekdayShifts = [{ start: "08:30", end: "17:00", break_start: "12:00", break_end: "13:00" }];
  return {
    monday: { workday: true, shifts: weekdayShifts },
    tuesday: { workday: true, shifts: weekdayShifts },
    wednesday: { workday: true, shifts: weekdayShifts },
    thursday: { workday: true, shifts: weekdayShifts },
    friday: { workday: true, shifts: weekdayShifts },
    saturday: { workday: true, shifts: [{ start: "08:30", end: "12:30" }] },
    sunday: { workday: false, shifts: [] },
  };
}

// Datas do período como texto puro (YYYY-MM-DD) — sem conversões locais/UTC.
export function periodRange(period, periodDate) {
  // Seletor de mês entrega "YYYY-MM" — normaliza para o primeiro dia do mês.
  if (/^\d{4}-\d{2}$/.test(periodDate || "")) periodDate = `${periodDate}-01`;
  // Período vazio/inválido (ex.: campo de mês limpo pelo usuário) cai no dia corrente.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(periodDate || "")) periodDate = zonedTodayStr();
  if (period === "week") {
    const offset = (dowOfDateStr(periodDate) + 6) % 7; // segunda = 0
    const start = addDaysStr(periodDate, -offset);
    return { start, end: addDaysStr(start, 6) };
  }
  const [y, m] = periodDate.split("-").map(Number);
  return { start: `${y}-${String(m).padStart(2, "0")}-01`, end: lastDayOfMonthStr(y, m) };
}

function overlaps(vacation, dateStr) {
  return dateStr >= vacation.start_date && dateStr <= vacation.end_date;
}

// Minutos efetivamente trabalhados no dia a partir das marcações (inteiro).
// Emparelha as marcações em ordem: cada marcação de início (entrada ou volta
// do almoço) fecha na próxima marcação de fim (saída almoço ou saída final).
// Assim, dias com DUAS jornadas (ex.: turno do dia + turno noturno que cruza
// a meia-noite) somam os dois blocos corretamente, sem sobrepor intervalos.
// countOpenTillNow: só o dia CORRENTE tem jornada em andamento — o bloco aberto
// conta até agora. Em dias passados, marcação sem fechamento é jornada
// incompleta: o bloco aberto NÃO entra (evita creditar horas fantasma até hoje).
export function dayWorkedMinutes(recs, countOpenTillNow = false) {
  const sorted = [...recs].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  const now = new Date();
  let mins = 0;
  let open = null;
  sorted.forEach((r) => {
    const t = r.punch_type;
    if (t === "in") { if (!open) open = r; return; } // legado
    if (t === "out") { // legado
      if (open) { mins += (new Date(r.timestamp) - new Date(open.timestamp)) / 60000; open = null; }
      return;
    }
    if (t === "entry" || t === "lunch_in") {
      if (!open) open = r;
    } else if (t === "lunch_out" || t === "exit") {
      if (open) {
        mins += (new Date(r.timestamp) - new Date(open.timestamp)) / 60000;
        open = null;
      }
    }
  });
  if (open && countOpenTillNow) mins += Math.max(0, (now - new Date(open.timestamp)) / 60000);
  return Math.max(0, Math.round(mins));
}

// Chave de semana (segunda como início) para agrupar compensação semanal.
function weekStartKey(dateStr) {
  const dow = dowOfDateStr(dateStr); // 0=dom
  const offset = dow === 0 ? 6 : dow - 1;
  return addDaysStr(dateStr, -offset);
}

// Realoca o EXCEDENTE do sábado para abater o déficit de seg-sex da mesma semana.
// Preserva o saldo semanal (é apenas realocação para refletir a compensação).
function applySaturdayCompensation(days) {
  const byWeek = {};
  days.forEach((d) => { (byWeek[d.weekKey] = byWeek[d.weekKey] || []).push(d); });
  Object.values(byWeek).forEach((weekDays) => {
    const weekdays = weekDays.filter(
      (d) => d.weekday >= 1 && d.weekday <= 5 && d.rawBalanceMin < 0 &&
        [DAY_STATUS.trabalhado, DAY_STATUS.ajustado, DAY_STATUS.falta].includes(d.status) && d.closed
    );
    let deficit = weekdays.reduce((s, d) => s + -d.rawBalanceMin, 0);
    const saturdays = weekDays.filter(
      (d) => d.weekday === 6 && !d.isHoliday && d.workedMin > 0 && d.workedMin > d.expectedMin &&
        [DAY_STATUS.trabalhado, DAY_STATUS.ajustado].includes(d.status) && d.closed
    );
    saturdays.forEach((sat) => {
      const surplus = sat.workedMin - sat.expectedMin;
      if (deficit <= 0 || surplus <= 0) return;
      const applied = Math.min(surplus, deficit);
      let remaining = applied;
      weekdays.forEach((wd) => {
        if (remaining <= 0) return;
        const wdDef = -wd.balanceMin;
        const take = Math.min(wdDef, remaining);
        if (take <= 0) return;
        wd.balanceMin += take;
        wd.balance = wd.balanceMin / 60;
        wd.compensatedMin = (wd.compensatedMin || 0) + take;
        remaining -= take;
      });
      sat.balanceMin -= applied; // só o excedente permanece
      sat.balance = sat.balanceMin / 60;
      sat.compensationAppliedMin = applied;
      deficit -= applied;
    });
  });
}

// Feriado em vigor na data para a loja do funcionário: vale a lista geral
// (sem loja vinculada) e os feriados da própria loja. Recorrentes
// ("repete todo ano") casam pelo dia/mês em qualquer ano.
export function findHoliday(holidays, dateStr, storeId) {
  return (holidays || []).find(
    (h) =>
      (!h.store_id || h.store_id === storeId) &&
      (h.date === dateStr || (!!h.recurring && String(h.date).slice(5) === dateStr.slice(5)))
  ) || null;
}

export function computeEmployeeDays({ employee, store, punches, absences, vacations, adjustments, holidays = [], schedules = [], start, end, today = new Date() }) {
  const now = today instanceof Date ? today : new Date();
  // "Hoje" no fuso da LOJA do funcionário (fuso próprio ou padrão da operação).
  const todayStr = zonedDateStr(now, resolveStoreTz(store));
  const empPunches = punches.filter((p) => p.employee_id === employee.id);
  const empAbs = absences.filter((a) => a.employee_id === employee.id);
  const empVac = vacations.filter((v) => v.employee_id === employee.id);
  const empAdj = adjustments.filter((a) => a.employee_id === employee.id);

  const days = [];
  // Funcionário recém-contratado: só conta a partir da data de admissão.
  const hireDate = employee?.hire_date;
  const effectiveStart = hireDate && hireDate > start ? hireDate : start;

  // Jornada diária usual do funcionário (média dos dias cadastrados na escala).
  // É a referência para um dia TRABALHADO fora da escala (ex.: sábado de quem
  // tem escala seg-sex): sem isso o dia inteiro virava crédito e o saldo
  // disparava. Sem escala nenhuma, usa a jornada padrão da loja.
  // Escala padrão (sem week_start) e semanas com escala própria, indexadas
  // pela segunda-feira da semana.
  const baseSchedules = (schedules || []).filter((s) => !s.week_start);
  const overridesByWeek = {};
  (schedules || []).forEach((s) => {
    if (!s.week_start) return;
    (overridesByWeek[s.week_start] = overridesByWeek[s.week_start] || []).push(s);
  });

  const byDow = {};
  (baseSchedules.length ? baseSchedules : schedules || []).forEach((s) => {
    const m = shiftMinutes(s);
    if (m > 0) byDow[s.day_of_week] = (byDow[s.day_of_week] || 0) + m;
  });
  const dayTotals = Object.values(byDow);
  const usualDailyMin = dayTotals.length
    ? Math.round(dayTotals.reduce((a, b) => a + b, 0) / dayTotals.length)
    : Math.round((Number(store?.daily_hours) > 0 ? Number(store.daily_hours) : EXPECTED_DAILY) * 60);

  let ds = effectiveStart;
  while (ds <= end) {
    if (ds > todayStr) break; // futuro: ignora
    const dow = dowOfDateStr(ds);
    const holiday = findHoliday(holidays, ds, employee?.store_id);

    const vac = empVac.find((v) => overlaps(v, ds));
    const abs = empAbs.find((a) => a.date === ds);
    const adj = empAdj.find((a) => a.date === ds);
    const dayPunches = empPunches.filter((p) => (p.work_date || (p.timestamp || "").slice(0, 10)) === ds);

    // Feriado: jornada esperada zero — ninguém é debitado por não trabalhar.
    let expectedMin = holiday ? 0 : employeeExpectedMinutesForDay(schedules, store, dow, ds);
    // A escala do funcionário pode estar incompleta (ex.: cadastrada sem a
    // sexta). Se ele TRABALHOU num dia que a escala não cobre, a jornada
    // esperada do dia é a padrão da LOJA — sem isso o dia inteiro virava
    // hora extra e o saldo disparava.
    const weekRecs = overridesByWeek[weekStartOf(ds)] || [];
    const effectiveSchedules = weekRecs.length ? weekRecs : baseSchedules;
    const scheduledToday = effectiveSchedules.some(
      (s) => s.day_of_week === WEEK_DAYS[dow] && shiftMinutes(s) > 0
    );
    if (!holiday && expectedMin === 0 && !scheduledToday && dayPunches.length > 0) {
      expectedMin = expectedMinutesForDay(store, dow, ds)
        || Math.round(usualDailyMin * journeyFactorForDate(store, ds));
    }
    const isWeekend = expectedMin <= 0;
    const isToday = ds === todayStr;
    const isPast = ds < todayStr;

    let status, workedMin = 0, balanceMin = 0, note = "";
    // Abono parcial (Declaração de Comparecimento): vale só pelas horas
    // informadas — o restante da jornada continua devido no banco.
    let partialAbonoMin = 0, abonoStart = null, abonoEnd = null;

    if (vac) {
      status = DAY_STATUS.ferias;
      note = kindLabel(vac.kind);
    } else if (abs) {
      note = abs.reason || abs.type || "Atestado";
      const declaredHours = Number(abs.hours_covered);
      const abonoMin = Math.min(
        expectedMin,
        Math.round((declaredHours > 0 ? declaredHours : expectedMin / 60) * 60)
      );
      if (!expectedMin || abonoMin >= expectedMin) {
        // Dia inteiro abonado: fora do saldo.
        status = DAY_STATUS.atestado;
      } else {
        partialAbonoMin = abonoMin;
        workedMin = dayPunches.length > 0 ? dayWorkedMinutes(dayPunches, isToday) : 0;
        status = dayPunches.length > 0 ? DAY_STATUS.trabalhado : DAY_STATUS.atestado;
        balanceMin = workedMin + abonoMin - expectedMin;
        const win = abonoWindow({ store, dow, hoursMin: abonoMin });
        if (win) { abonoStart = win.start; abonoEnd = win.end; }
      }
    } else if (adj) {
      if (adj.kind === "worked") {
        workedMin = Math.round((Number(adj.hours) || 0) * 60);
        status = DAY_STATUS.ajustado;
        // Feriado: horas ficam fora do saldo do banco (pagas à parte).
        balanceMin = holiday ? 0 : workedMin - expectedMin;
        note = adj.reason || "Ajuste manual";
      } else if (adj.kind === "ferias") {
        status = DAY_STATUS.ferias;
        note = adj.reason || "Férias";
      } else if (adj.kind === "folga") {
        status = DAY_STATUS.folga_debitada;
        balanceMin = -expectedMin;
        note = adj.reason || "Folga";
      } else if (adj.kind === "falta") {
        // Falta não justificada lançada pelo gestor: mesma dívida de uma falta comum.
        status = DAY_STATUS.falta;
        balanceMin = -expectedMin;
        note = adj.reason || "Falta não justificada";
      } else if (adj.kind === "folga_concedida") {
        // Folga avulsa marcada no mês: o dia sai do cálculo, sem gerar dívida.
        status = DAY_STATUS.folga;
        expectedMin = 0;
        note = adj.reason || "Folga";
      } else if (adj.kind === "feriado") {
        status = DAY_STATUS.feriado;
        note = adj.reason || "Feriado";
      } else {
        status = DAY_STATUS.justificado;
        note = adj.reason || "Falta justificada";
      }
    } else if (dayPunches.length > 0) {
      workedMin = dayWorkedMinutes(dayPunches, isToday);
      status = DAY_STATUS.trabalhado;
      if (holiday) {
        // Trabalhou no feriado: horas fora do saldo do banco —
        // somadas em holidayWorkedMin para pagamento à parte.
        note = holiday.name || "Feriado";
      } else {
        balanceMin = workedMin - expectedMin;
      }
    } else if (holiday) {
      status = DAY_STATUS.feriado;
      note = holiday.name || "Feriado";
    } else if (isWeekend) {
      status = DAY_STATUS.folga;
    } else if (isToday) {
      // Dia atual sem marcações: em andamento, NÃO conta como falta.
      status = DAY_STATUS.em_andamento;
    } else {
      status = DAY_STATUS.falta;
      balanceMin = -expectedMin;
    }

    // Dia "fechado" (entra no saldo): dia passado, ou com saída batida, ou ajustado/justificado.
    const hasExit = dayPunches.some((p) => p.punch_type === "exit" || p.punch_type === "out");
    const closed =
      status === DAY_STATUS.em_andamento
        ? false
        : status === DAY_STATUS.trabalhado || partialAbonoMin > 0
          ? (isPast || hasExit)
          : true;

    const rawBalanceMin = balanceMin;
    days.push({
      date: ds, weekday: dow, weekKey: weekStartKey(ds), isHoliday: !!holiday,
      status, workedMin, expectedMin, balanceMin, rawBalanceMin, closed,
      hours: workedMin / 60, balance: balanceMin / 60,
      partialAbonoMin, abonoStart, abonoEnd,
      note,
    });
    ds = addDaysStr(ds, 1);
  }

  applySaturdayCompensation(days);

  const nightCompensation = applyNightCompensation(days, store, punches, employee);

  const counted = days.filter((d) =>
    ([DAY_STATUS.trabalhado, DAY_STATUS.ajustado, DAY_STATUS.falta, DAY_STATUS.folga_debitada].includes(d.status) ||
      (d.partialAbonoMin || 0) > 0) &&
    d.closed
  );
  const balanceMinTotal = counted.reduce((s, d) => s + d.balanceMin, 0);
  const balance = balanceMinTotal / 60;
  const workedDays = days.filter((d) => (d.status === DAY_STATUS.trabalhado || d.status === DAY_STATUS.ajustado) && d.closed).length;
  const faltas = days.filter((d) => d.status === DAY_STATUS.falta).length;
  const justificados = days.filter((d) =>
    [DAY_STATUS.ferias, DAY_STATUS.atestado, DAY_STATUS.justificado].includes(d.status)
  ).length;

  // Horas em FERIADO: não entram no saldo do banco nem nas extras comuns —
  // somadas à parte para reconciliação na folha.
  const holidayWorkedMin = days
    .filter((d) => d.isHoliday && d.closed && [DAY_STATUS.trabalhado, DAY_STATUS.ajustado].includes(d.status))
    .reduce((s, d) => s + d.workedMin, 0);

  // Horas extras trabalhadas (BRUTO): soma dos saldos diários POSITIVOS
  // ANTES da compensação semanal — coincide com a coluna "Saldo" do extrato.
  const overtimeWorkedMin = days
    .filter((d) => d.rawBalanceMin > 0 && (d.status === DAY_STATUS.trabalhado || d.status === DAY_STATUS.ajustado) && d.closed)
    .reduce((s, d) => s + d.rawBalanceMin, 0);
  // Após a compensação semanal (sábado abatendo déficit de seg-sex): só o excedente
  // remanescente permanece como crédito — é o que efetivamente pode ser pago.
  const overtimeAfterCompMin = days
    .filter((d) => d.balanceMin > 0 && (d.status === DAY_STATUS.trabalhado || d.status === DAY_STATUS.ajustado) && d.closed)
    .reduce((s, d) => s + d.balanceMin, 0);
  const weeklyCompensationMin = Math.max(0, overtimeWorkedMin - overtimeAfterCompMin);
  // A "folga_debitada" consome o crédito de horas extras do banco (compensação):
  // o overtime abatido pelas folgas não é pago em dinheiro — evita cobrança dupla
  // (tempo de folga + pagamento da extra). Faltas NÃO abatem (são dívida separada).
  const folgaDebitMin = days
    .filter((d) => d.status === DAY_STATUS.folga_debitada)
    .reduce((s, d) => s + d.expectedMin, 0);
  const overtimePayableMin = Math.max(0, overtimeAfterCompMin - folgaDebitMin);

  // Extras do TURNO NOTURNO: excedente dos dias cujo turno cruza a meia-noite
  // (ex.: sexta 22:00 → sábado 01:00 na Borré Beach). Pagos à parte, com a
  // taxa especial da loja; separados das horas extras comuns.
  const nightOvertimeMin = days
    .filter((d) =>
      d.rawBalanceMin > 0 && d.closed &&
      (d.status === DAY_STATUS.trabalhado || d.status === DAY_STATUS.ajustado) &&
      isNightShiftDay(store, d.weekday)
    )
    .reduce((s, d) => s + d.rawBalanceMin, 0);

  return {
    days, balance, balanceMin: balanceMinTotal,
    workedDays, faltas, justificados, holidayWorkedMin,
    overtimeWorkedMin, weeklyCompensationMin, folgaDebitMin, overtimePayableMin, nightOvertimeMin,
    nightCompensation,
    expected: employeeWeeklyExpectedMinutes(schedules, store, todayStr) / 60,
    expectedMin: employeeWeeklyExpectedMinutes(schedules, store, todayStr),
  };
}

// Dias do período (para um funcionário) com conjunto de batidas incompleto.
// isTwoPunchDay(recs, dateStr): dia que exige só entrada e saída (ex.: chegou só à tarde).
export function incompletePunchDaysForEmployee(punches, employeeId, start, end, twoPunch = false, isTwoPunchDay = null) {
  const byDate = {};
  punches.forEach((p) => {
    if (p.employee_id !== employeeId) return;
    const d = p.work_date || (p.timestamp || "").slice(0, 10);
    if (!d || d < start || d > end) return;
    (byDate[d] = byDate[d] || []).push(p);
  });
  let count = 0;
  Object.entries(byDate).forEach(([d, recs]) => {
    const types = new Set(recs.map((r) => r.punch_type));
    if (types.size === 0) return;
    const two = twoPunch || (isTwoPunchDay && isTwoPunchDay(recs, d));
    // Dia sem nenhuma marcação de almoço: jornada contínua — basta entrada e saída.
    const noLunch = !types.has("lunch_out") && !types.has("lunch_in");
    const required = (two || noLunch) ? ["entry", "exit"] : ["entry", "lunch_out", "lunch_in", "exit"];
    if (required.some((t) => !types.has(t))) count++;
  });
  return count;
}