import { base44 } from "@/api/base44Client";

// Carrega todas as marcações do período em páginas menores — evita que uma
// única consulta grande falhe e deixe a tela sem marcações (horas "zeradas").
export async function loadPunchesInRange(start, end, extraFilter = {}) {
  const all = [];
  let cursor;
  do {
    const page = await base44.entities.PunchRecord.filter(
      { ...extraFilter, work_date: { $gte: start, $lte: end } },
      { sort: "work_date", limit: 500, ...(cursor ? { cursor } : {}) }
    );
    all.push(...page.items);
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor);
  return all;
}