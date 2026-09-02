// Importação de folhas de ponto em papel (antigas) via foto -> leitura por IA.
import { dowOfDateStr, lastDayOfMonthStr, zonedTodayStr } from "@/lib/timezone";

// Normaliza texto para comparar nomes (remove acentos/caixa).
export function stripAccents(s) {
  return (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

// "8:30", "8h30", "13h40" -> "08:30"/"13:40". Vazio quando ilegível/ausente.
export function normalizeTime(t) {
  if (t == null) return "";
  const s = String(t).trim().replace(/\s/g, "");
  const m = s.match(/^(\d{1,2})[:h.]?(\d{2})?$/);
  if (!m) return "";
  const h = parseInt(m[1], 10);
  const mi = m[2] ? parseInt(m[2], 10) : 0;
  if (h > 23 || mi > 59) return "";
  return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
}

function timeToMin(t) {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

// Minutos trabalhados no dia (inteiro), igual ao ajuste manual:
// desconta o almoço real quando ambos os horários existem; senão, entrada -> saída.
export function rowWorkedMinutes(row) {
  const e = timeToMin(row.entry);
  const lo = timeToMin(row.lunch_out);
  const li = timeToMin(row.lunch_in);
  const x = timeToMin(row.exit);
  if (e == null || x == null) return 0;
  let mins = lo != null && li != null ? (lo - e) + (x - li) : x - e;
  return Math.max(0, mins);
}

// Monta as linhas de conferência (todos os dias do mês) a partir dos dias lidos pela IA.
// "00:00" nos campos de almoço = sem almoço (jornada contínua).
export function buildRows(monthYm, extractDays) {
  const [y, m] = monthYm.split("-").map(Number);
  const last = Number(lastDayOfMonthStr(y, m).slice(8));
  const byDay = {};
  (extractDays || []).forEach((d) => {
    const n = Math.floor(Number(d?.day));
    if (n >= 1 && n <= 31) byDay[n] = d;
  });
  const rows = [];
  for (let day = 1; day <= last; day++) {
    const date = `${monthYm}-${String(day).padStart(2, "0")}`;
    const src = byDay[day] || {};
    const lunchOut = normalizeTime(src.lunch_out);
    const lunchIn = normalizeTime(src.lunch_in);
    const row = {
      day,
      date,
      weekday: dowOfDateStr(date),
      entry: normalizeTime(src.entry),
      lunch_out: lunchOut === "00:00" ? "" : lunchOut,
      lunch_in: lunchIn === "00:00" ? "" : lunchIn,
      exit: normalizeTime(src.exit),
    };
    row.included = !!(row.entry || row.lunch_out || row.lunch_in || row.exit);
    rows.push(row);
  }
  return rows;
}

export function monthFromExtract(extract) {
  const ps = extract?.period_start || "";
  return /^\d{4}-\d{2}/.test(ps) ? ps.slice(0, 7) : zonedTodayStr().slice(0, 7);
}

export const EXTRACT_PROMPT = `A imagem anexada é a foto de uma folha de ponto em papel, modelo "CONTROLE DE FREQUÊNCIA". Extraia os dados com atenção — os horários geralmente estão escritos à mão, à caneta.

CABEÇALHO:
- employee_name: nome completo do empregado (sem o código numérico que às vezes vem na frente)
- employee_code: código/matrícula do empregado, se houver (senão, string vazia)
- period_start e period_end: período impresso no cabeçalho, em YYYY-MM-DD (ex.: "De 01/08/2026 a 31/08/2026" -> period_start "2026-08-01", period_end "2026-08-31")

TABELA — as colunas de horários, na ordem, são: E1 (entrada), S1 (saída para o almoço), E2 (volta do almoço), S2 (saída final). Retorne um item para CADA linha numerada, do dia 1 até o último dia do período, inclusive as linhas sem horários.

Cada dia deve ter:
- day: número do dia (1 a 31)
- entry, lunch_out, lunch_in, exit: horários em formato HH:MM 24h ("8:30" -> "08:30"; "13h40" -> "13:40"). Use string vazia quando a célula estiver vazia, tiver apenas um traço "-", ou for linha de domingo (fundo cinza com "Domingo").

REGRAS:
- NÃO invente horários: se a leitura da letra estiver duvidosa, deixe vazio.
- Domingos ficam com todos os horários vazios.
- Transcreva exatamente o que está escrito, sem calcular nem corrigir nada.`;

export const EXTRACT_SCHEMA = {
  type: "object",
  properties: {
    employee_name: { type: "string" },
    employee_code: { type: "string" },
    period_start: { type: "string" },
    period_end: { type: "string" },
    days: {
      type: "array",
      items: {
        type: "object",
        properties: {
          day: { type: "number" },
          entry: { type: "string" },
          lunch_out: { type: "string" },
          lunch_in: { type: "string" },
          exit: { type: "string" },
        },
        required: ["day"],
      },
    },
  },
  required: ["employee_name", "days"],
};