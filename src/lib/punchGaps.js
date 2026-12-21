import { zonedTodayStr } from "@/lib/timezone";

// Conta, por funcionário, os dias do período em que a marcação ficou faltando:
// entrada, volta do almoço (saiu e não voltou) e saída final.
// O dia de hoje não conta como "saída faltando" — a jornada pode estar aberta.
export function punchGapCounts(punches, employeeId, start, end, today = zonedTodayStr()) {
  const byDate = {};
  (punches || []).forEach((p) => {
    if (p.employee_id !== employeeId) return;
    const d = p.work_date || (p.timestamp || "").slice(0, 10);
    if (!d || d < start || d > end) return;
    (byDate[d] = byDate[d] || []).push(p.punch_type);
  });

  let entry = 0, lunchIn = 0, exit = 0, days = 0;
  Object.entries(byDate).forEach(([date, types]) => {
    days += 1;
    if (!types.includes("entry") && !types.includes("in")) entry += 1;
    if (types.includes("lunch_out") && !types.includes("lunch_in")) lunchIn += 1;
    if (date !== today && !types.includes("exit") && !types.includes("out")) exit += 1;
  });
  return { entry, lunchIn, exit, days };
}