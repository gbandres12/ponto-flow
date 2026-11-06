import { WEEK_DAYS, expectedMinutesForDay } from "@/lib/hourBankCalc";
import { zonedTimeStr } from "@/lib/timezone";

// Falta parcial (manhã / tarde) — apenas EXIBIÇÃO no relatório mensal e no PDF.
// Não cria, altera nem justifica nada: só lê as marcações do dia e compara com
// a divisão manhã/tarde da escala da loja.
//
// Regras:
//  - Vale só para jornada de dia inteiro (escala dividida). Turno único
//    (employee.two_punch) e turno noturno ficam de fora.
//  - A fronteira entre manhã e tarde vem do intervalo da escala: dois turnos no
//    dia (manhã + tarde) ou o intervalo do turno único (almoço). Sem escala
//    definida, usa o meio-dia.
//  - Só marca quando há presença em um período e NENHUMA no outro.

export const PARTIAL = {
  morning: "Sem marcação pela manhã",
  afternoon: "Sem marcação pela tarde",
};

const FULL_DAY_MIN = 7 * 60; // jornada de dia inteiro (tolera 7h-8h)

function toMin(t) {
  if (!t) return null;
  const [h, m] = String(t).split(":").map(Number);
  if (!Number.isFinite(h)) return null;
  return (h || 0) * 60 + (m || 0);
}

// Divisão manhã/tarde do dia da semana, em minutos desde a meia-noite.
function boundaryForDay(store, dow) {
  const cfg = store?.weekly_schedule?.[WEEK_DAYS[dow]];
  const shifts = (cfg?.shifts || []).filter((s) => s.start && s.end);
  if (shifts.length >= 2) {
    const start = toMin(shifts[0].end);
    const end = toMin(shifts[shifts.length - 1].start);
    if (start != null && end != null) return { start, end };
  }
  const sh = shifts[0];
  if (sh) {
    const start = toMin(sh.break_start);
    const end = toMin(sh.break_end);
    if (start != null && end != null) return { start, end };
  }
  return { start: 12 * 60, end: 13 * 60 };
}

// Retorna "morning" (faltou a manhã), "afternoon" (faltou a tarde) ou null.
export function partialAbsencePeriod({ punches, employee, store, dow, tz }) {
  if (!punches || punches.length === 0) return null;
  if (!employee || employee.two_punch) return null;
  if (store?.night_shift_enabled) return null;
  if (expectedMinutesForDay(store, dow) < FULL_DAY_MIN) return null;

  const { start, end } = boundaryForDay(store, dow);
  const mins = punches
    .map((p) => toMin(zonedTimeStr(p.timestamp, tz)))
    .filter((n) => n != null);
  if (mins.length === 0) return null;

  const morning = mins.some((n) => n < start);
  const afternoon = mins.some((n) => n >= end);
  // Presente nos dois períodos (dia completo) ou só dentro do intervalo: nada a marcar.
  if (morning === afternoon) return null;
  return morning ? "afternoon" : "morning";
}

export function partialAbsenceLabel(period) {
  return period ? PARTIAL[period] : "";
}