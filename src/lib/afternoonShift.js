import { WEEK_DAYS } from "@/lib/hourBankCalc";
import { dowOfDateStr, zonedTimeStr } from "@/lib/timezone";

const toMin = (t) => { const [h, m] = String(t).split(":").map(Number); return (h || 0) * 60 + (m || 0); };

// Fim da manhã e início da tarde da jornada da loja no dia.
// Sem jornada definida: corte às 12:00 e início da tarde desconhecido.
export function afternoonBounds(store, dateStr) {
  const cfg = store?.weekly_schedule?.[WEEK_DAYS[dowOfDateStr(dateStr)]];
  const shifts = (cfg && cfg.workday && cfg.shifts) || [];
  if (shifts.length >= 2) return { cutoff: shifts[0].end, start: shifts[1].start };
  if (shifts[0]?.break_start && shifts[0]?.break_end) return { cutoff: shifts[0].break_start, start: shifts[0].break_end };
  if (cfg && shifts.length === 1) return null; // turno único sem almoço na loja
  return { cutoff: "12:00", start: null };
}

// Dia "só tarde": a primeira entrada aconteceu depois do fim do turno da manhã.
export function isAfternoonDay(records, store, dateStr, tz) {
  const b = afternoonBounds(store, dateStr);
  if (!b) return false;
  const entries = (records || []).filter((r) => r.punch_type === "entry" || r.punch_type === "in");
  if (entries.length === 0) return false;
  const first = entries.reduce((a, r) => (r.timestamp < a.timestamp ? r : a));
  return toMin(zonedTimeStr(first.timestamp, tz)) >= toMin(b.cutoff);
}