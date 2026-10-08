import { addDaysStr, zonedDateStr, zonedTimeStr } from "@/lib/timezone";

// Turno noturno (recurso opt-in por loja — hoje, exclusivo da Borré Beach).
//
// Regras:
//  - Marcações registradas de madrugada (00:00 até o limite da janela abaixo)
//    pertencem à jornada INICIADA NO DIA ANTERIOR — a saída do turno que cruza
//    a meia-noite volta para a sexta, sem separar a jornada em dois dias.
//  - O valor especial por hora extra fica OPCIONAL na loja: enquanto não for
//    definido, nightShiftRate() devolve null e os relatórios marcam a taxa
//    como pendente.
//
// Janela da madrugada: 00:00–05:59 ainda é "noite do dia anterior".
export const NIGHT_MORNING_CUTOFF_MIN = 6 * 60;

const WEEK_DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function isNightShiftStore(store) {
  return !!store?.night_shift_enabled;
}

// Valor especial por hora extra do turno noturno — null enquanto "a definir".
export function nightShiftRate(store) {
  if (!isNightShiftStore(store)) return null;
  const rate = Number(store?.night_shift_rate);
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

// True quando o dia da loja tem algum turno que cruza a meia-noite
// (saída anterior à entrada, ex.: 22:00 → 01:00).
export function isNightShiftDay(store, dow) {
  if (!isNightShiftStore(store)) return false;
  const cfg = store?.weekly_schedule?.[WEEK_DAYS[dow]];
  if (!cfg || !cfg.workday) return false;
  return (cfg.shifts || []).some((sh) => sh.start && sh.end && sh.end < sh.start);
}

// Data de trabalho da marcação no fuso da loja (próprio ou padrão da operação).
// Em lojas com turno noturno, batida de madrugada volta para o dia anterior.
export function punchWorkDate(ts, store, tz) {
  const base = zonedDateStr(ts, tz);
  if (!isNightShiftStore(store)) return base;
  const [h, m] = zonedTimeStr(ts, tz).split(":").map(Number);
  if ((h || 0) * 60 + (m || 0) < NIGHT_MORNING_CUTOFF_MIN) {
    return addDaysStr(base, -1);
  }
  return base;
}