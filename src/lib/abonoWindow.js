// Intervalo abonado por atestado / Declaração de Comparecimento parcial.
//
// O abono vale apenas pelas horas informadas no lançamento: o intervalo é
// alocado nos turnos DIURNOS da escala do dia e o restante da jornada continua
// devido no banco de horas. Antes, qualquer atestado suspendia o dia inteiro.

const WEEK_DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
// Tolerância para casar as horas informadas com a duração de um turno da escala.
const MATCH_SLACK_MIN = 20;

function toMin(t) {
  if (!t) return null;
  const [h, m] = String(t).split(":").map(Number);
  if (!Number.isFinite(h)) return null;
  return (h || 0) * 60 + (m || 0);
}

// Turnos diurnos do dia (turno que cruza a meia-noite é noturno e fica de fora).
function dayBlocks(store, dow) {
  const cfg = store?.weekly_schedule?.[WEEK_DAYS[dow]];
  return (cfg?.shifts || [])
    .filter((s) => s.start && s.end && toMin(s.end) > toMin(s.start))
    .map((s) => ({ start: toMin(s.start), end: toMin(s.end) }))
    .sort((a, b) => a.start - b.start);
}

// Cobertura do dia (início do primeiro turno até o fim do último).
export function dayCoverage({ store, dow }) {
  const blocks = dayBlocks(store, dow);
  if (!blocks.length) return null;
  return { start: blocks[0].start, end: blocks[blocks.length - 1].end };
}

// Janela abonada em minutos desde a meia-noite: usa o turno da escala cuja
// duração casa com as horas informadas (ex.: 4h -> turno da manhã); sem turno
// correspondente, começa no início da jornada e avança as horas abonadas.
export function abonoWindow({ store, dow, hoursMin }) {
  const minutes = Math.round(Number(hoursMin) || 0);
  const blocks = dayBlocks(store, dow);
  if (!blocks.length || minutes <= 0) return null;
  const exact = blocks.find((b) => Math.abs(b.end - b.start - minutes) <= MATCH_SLACK_MIN);
  if (exact) return { start: exact.start, end: exact.end };
  const start = blocks[0].start;
  const end = Math.min(blocks[blocks.length - 1].end, start + minutes);
  return { start, end };
}