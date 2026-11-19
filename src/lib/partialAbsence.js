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
//  - Manhã e tarde são os BLOCOS da escala do dia (dois turnos, ou o turno
//    único dividido pelo intervalo do almoço; sem intervalo, meio-dia). Cada
//    bloco conta como cumprido quando há batida dentro dele, com folga grande
//    nas pontas do dia (chegar antes, sair depois) e folga curta no almoço.
//  - Só marca quando há presença em um período e NENHUMA no outro.

export const PARTIAL = {
  morning: "Falta no turno da manhã",
  afternoon: "Falta no turno da tarde",
};

const FULL_DAY_MIN = 7 * 60; // jornada de dia inteiro (tolera 7h-8h)
// Folga nas pontas do dia: sair 1h30 depois do fim do turno continua sendo
// presença naquele período.
const OUTER_SLACK_MIN = 90;
// Folga junto do almoço: volta adiantada / saída atrasada por poucos minutos.
const INNER_SLACK_MIN = 15;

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

// Blocos manhã/tarde do dia, em minutos desde a meia-noite.
function periodsForDay(shifts) {
  if (shifts.length >= 2) {
    const first = shifts[0];
    const last = shifts[shifts.length - 1];
    return {
      morning: { start: toMin(first.start), end: toMin(first.end) },
      afternoon: { start: toMin(last.start), end: toMin(last.end) },
    };
  }
  const sh = shifts[0];
  const bs = toMin(sh.break_start);
  const be = toMin(sh.break_end);
  if (bs != null && be != null && be > bs) {
    return {
      morning: { start: toMin(sh.start), end: bs },
      afternoon: { start: be, end: toMin(sh.end) },
    };
  }
  return {
    morning: { start: toMin(sh.start), end: 12 * 60 },
    afternoon: { start: 13 * 60, end: toMin(sh.end) },
  };
}

// Presença no bloco: batida dentro do turno, com folga grande nas pontas do
// dia (chegou antes, saiu depois) e folga curta junto do almoço — a volta do
// almoço adiantada conta, mas quem só entrou à tarde não conta como presença
// da manhã.
function covered(mins, block, isMorning) {
  const lo = block.start - (isMorning ? OUTER_SLACK_MIN : INNER_SLACK_MIN);
  const hi = block.end + (isMorning ? INNER_SLACK_MIN : OUTER_SLACK_MIN);
  return mins.some((n) => n >= lo && n <= hi);
}

// Retorna "morning" (faltou a manhã), "afternoon" (faltou a tarde) ou null.
export function partialAbsencePeriod({ punches, employee, store, dow, tz }) {
  if (!punches || punches.length < 2) return null;
  if (!employee || employee.two_punch) return null;
  if (expectedMinutesForDay(store, dow) < FULL_DAY_MIN) return null;

  const shifts = dayShifts(store, dow);
  // Dia só com turno da madrugada: não há jornada diurna a comparar.
  if (shifts.length === 0) return null;

  const mins = punches.map((p) => toMin(zonedTimeStr(p.timestamp, tz))).filter((n) => n != null);
  const { morning: mBlock, afternoon: aBlock } = periodsForDay(shifts);
  const morning = covered(mins, mBlock, true);
  const afternoon = covered(mins, aBlock, false);
  // Presente nos dois períodos (dia completo) ou em nenhum: nada a marcar.
  if (morning === afternoon) return null;
  return morning ? "afternoon" : "morning";
}

export function partialAbsenceLabel(period) {
  return period ? PARTIAL[period] : "";
}