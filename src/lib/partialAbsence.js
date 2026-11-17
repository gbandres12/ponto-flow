import { WEEK_DAYS, expectedMinutesForDay } from "@/lib/hourBankCalc";
import { zonedTimeStr } from "@/lib/timezone";

// Falta parcial (manhã / tarde) — apenas EXIBIÇÃO no relatório mensal e no PDF.
// Não cria, altera nem justifica nada: só lê as marcações do dia e compara com
// a divisão manhã/tarde da escala da loja.
//
// Regras:
//  - Vale só para jornada de dia inteiro (escala dividida). Turno único
//    (employee.two_punch) fica de fora.
//  - A referência é o turno DIURNO do dia. Blocos que atravessam a meia-noite
//    (ex.: Borré Beach, sexta 22:00→01:00) são turno noturno adicional: não
//    dividem manhã/tarde nem entram na presença do dia. Antes, lojas inteiras
//    com turno noturno ficavam sem a marcação — o que escondia a falta da
//    manhã de dias que só têm jornada diurna.
//  - A fronteira entre manhã e tarde vem do intervalo da escala: dois turnos no
//    dia (manhã + tarde) ou o intervalo do turno único (almoço). Sem escala
//    definida, usa o meio-dia.
//  - Só marca quando há presença em um período e NENHUMA no outro.

export const PARTIAL = {
  morning: "Falta no turno da manhã",
  afternoon: "Falta no turno da tarde",
};

const FULL_DAY_MIN = 7 * 60; // jornada de dia inteiro (tolera 7h-8h)
// Marcação pouco depois do fim do turno (saída batida como "almoço", por
// exemplo) ainda pertence ao dia diurno.
const WINDOW_SLACK_MIN = 90;

function toMin(t) {
  if (!t) return null;
  const [h, m] = String(t).split(":").map(Number);
  if (!Number.isFinite(h)) return null;
  return (h || 0) * 60 + (m || 0);
}

// Turnos diurnos do dia da semana (um turno que cruza a meia-noite é noturno).
function dayShifts(store, dow) {
  const cfg = store?.weekly_schedule?.[WEEK_DAYS[dow]];
  return (cfg?.shifts || [])
    .filter((s) => s.start && s.end && toMin(s.end) > toMin(s.start))
    .sort((a, b) => toMin(a.start) - toMin(b.start));
}

// Divisão manhã/tarde do dia, em minutos desde a meia-noite.
function boundaryForDay(shifts) {
  if (shifts.length >= 2) {
    const start = toMin(shifts[0].end);
    const end = toMin(shifts[shifts.length - 1].start);
    if (start != null && end != null && end > start) return { start, end };
  }
  const sh = shifts[0] || {};
  const start = toMin(sh.break_start);
  const end = toMin(sh.break_end);
  if (start != null && end != null && end > start) return { start, end };
  return { start: 12 * 60, end: 13 * 60 };
}

// Retorna "morning" (faltou a manhã), "afternoon" (faltou a tarde) ou null.
export function partialAbsencePeriod({ punches, employee, store, dow, tz }) {
  if (!punches || punches.length === 0) return null;
  if (!employee || employee.two_punch) return null;
  if (expectedMinutesForDay(store, dow) < FULL_DAY_MIN) return null;

  const shifts = dayShifts(store, dow);
  // Dia só com turno da madrugada: não há jornada diurna a comparar.
  if (shifts.length === 0) return null;

  const winStart = toMin(shifts[0].start) - WINDOW_SLACK_MIN;
  const winEnd = toMin(shifts[shifts.length - 1].end) + WINDOW_SLACK_MIN;
  const mins = punches
    .map((p) => toMin(zonedTimeStr(p.timestamp, tz)))
    .filter((n) => n != null && n >= winStart && n <= winEnd);
  // Nenhuma batida dentro da jornada diurna (só turno noturno): nada a marcar.
  if (mins.length === 0) return null;

  const { start, end } = boundaryForDay(shifts);
  const morning = mins.some((n) => n < start);
  const afternoon = mins.some((n) => n >= end);
  // Presente nos dois períodos (dia completo) ou só dentro do intervalo: nada a marcar.
  if (morning === afternoon) return null;
  return morning ? "afternoon" : "morning";
}

export function partialAbsenceLabel(period) {
  return period ? PARTIAL[period] : "";
}