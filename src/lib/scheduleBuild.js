import { WEEK_DAYS, shiftHours } from "@/lib/hourBankCalc";

// Formato salvo em Store.weekly_schedule — usado pela Jornada e pelo onboarding.
export function buildScheduleToSave(sched) {
  const out = {};
  for (const d of WEEK_DAYS) {
    const cfg = sched[d];
    const hours = cfg.workday ? cfg.shifts.reduce((s, sh) => s + shiftHours(sh), 0) : 0;
    out[d] = { workday: cfg.workday, shifts: cfg.shifts, expected_hours: Number(hours.toFixed(2)) };
  }
  return out;
}

// Campos da loja gravados ao salvar a jornada (igual à página Jornada).
export function storeScheduleFields(sched) {
  const toSave = buildScheduleToSave(sched);
  return {
    weekly_schedule: toSave,
    daily_hours: toSave.monday.expected_hours || 0,
    works_saturday: toSave.saturday.workday,
  };
}