// Formatação e conversão de durações em MINUTOS (inteiro).
// Toda hora é 60 minutos — nunca centesimal. Exibição sempre em HH:mm.

export function minToHHmm(min) {
  if (min == null || Number.isNaN(min)) return "00:00";
  const sign = Number(min) < 0 ? "-" : "";
  const abs = Math.abs(Math.round(Number(min)));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// Decimal (apenas para exportações/legado). 450 min -> 7.5
export function minToDecimal(min) {
  return Math.round((Number(min) || 0) / 6) / 10;
}

export function decimalToMin(hours) {
  return Math.round((Number(hours) || 0) * 60);
}

// "07:50" -> 470 min  |  "07:30" -> 450 min
export function parseHHmm(str) {
  if (!str) return 0;
  const negative = String(str).trim().startsWith("-");
  const clean = String(str).replace(/[^0-9:]/g, "");
  const [h, m] = clean.split(":").map(Number);
  const mins = (h || 0) * 60 + (m || 0);
  return negative ? -mins : mins;
}

// Aceita horas decimais (7.5) e devolve HH:mm ("07:30")
export function fmtHoursHHmm(decimalHours) {
  return minToHHmm(decimalToMin(decimalHours));
}