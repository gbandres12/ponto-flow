// Regras do aviso de escala pendente — usadas no banner do gestor.
// Uma loja está pendente quando algum funcionário ativo não tem escala semanal
// cadastrada ou quando a escala da loja não foi revisada no mês corrente.

export const MONTHS_PT = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

// "2026-12" -> "dezembro de 2026"
export function monthLabel(ym) {
  const [y, m] = String(ym || "").split("-").map(Number);
  if (!y || !m) return "";
  return `${MONTHS_PT[m - 1]} de ${y}`;
}

// Próximo mês (YYYY-MM) a partir de uma data YYYY-MM-DD.
export function nextMonthOf(dateStr) {
  const [y, m] = String(dateStr).split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

export function pendingScheduleStores({ stores, employees, schedules, todayStr }) {
  const ym = String(todayStr).slice(0, 7);
  return (stores || [])
    .map((store) => {
      const active = (employees || []).filter(
        (e) => e.store_id === store.id && (e.status || "active") === "active"
      );
      if (!active.length) return null;
      const missing = active.filter(
        (e) => !(schedules || []).some((s) => s.employee_id === e.id && s.start_time && s.end_time)
      );
      const storeSchedules = (schedules || []).filter((s) => s.store_id === store.id);
      const reviewed = storeSchedules.some(
        (s) => String(s.updated_date || s.created_date || "").slice(0, 7) === ym
      );
      if (!missing.length && reviewed) return null;
      return { store, missing: missing.map((e) => e.full_name), reviewed };
    })
    .filter(Boolean);
}