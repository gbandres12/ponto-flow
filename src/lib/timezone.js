import { base44 } from "@/api/base44Client";

// ---------------------------------------------------------------------------
// Fuso fixo geral — única fonte de verdade de datas e horas do sistema.
//
// Toda conversão entre instante (timestamp UTC) e data/hora civil usa
// Intl.DateTimeFormat com timeZone (nunca aritmética manual de offset),
// o que lida corretamente com horário de verão e fusos de meia hora.
//
// O fuso é configurado uma vez (entidade AppSetting, chave "timezone") e
// espelhado no localStorage para leitura síncrona nas telas e no motor
// de cálculo — quiosques de ponto e navegadores de gestores em outros
// fusos veem e gravam sempre a mesma hora.
// ---------------------------------------------------------------------------

const STORAGE_KEY = "ponto_flow_timezone";
export const DEFAULT_TZ = "America/Sao_Paulo";
export const TZ_SETTING_KEY = "timezone";

let cachedTz = null;

export function isValidTimezone(tz) {
  if (!tz || typeof tz !== "string") return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function setCachedTimezone(tz) {
  cachedTz = tz;
  try { localStorage.setItem(STORAGE_KEY, tz); } catch {}
}

export function getAppTimezone() {
  if (cachedTz) return cachedTz;
  let tz = null;
  try { tz = localStorage.getItem(STORAGE_KEY); } catch {}
  cachedTz = tz && isValidTimezone(tz) ? tz : DEFAULT_TZ;
  return cachedTz;
}

// Sincroniza o cache local com o fuso configurado no servidor.
export async function loadAppTimezone() {
  try {
    const recs = await base44.entities.AppSetting.filter({ key: TZ_SETTING_KEY });
    const value = recs?.[0]?.value;
    if (value && isValidTimezone(value)) setCachedTimezone(value);
  } catch {}
  return getAppTimezone();
}

export async function saveAppTimezone(tz) {
  if (!isValidTimezone(tz)) throw new Error("Fuso horário inválido.");
  const recs = await base44.entities.AppSetting.filter({ key: TZ_SETTING_KEY });
  if (recs && recs.length > 0) {
    await base44.entities.AppSetting.update(recs[0].id, { value: tz });
  } else {
    await base44.entities.AppSetting.create({ key: TZ_SETTING_KEY, value: tz });
  }
  setCachedTimezone(tz);
  return tz;
}

// Fuso efetivo de uma loja: o fuso próprio da loja (campo "timezone"), quando
// definido e válido, ou o fuso padrão da operação. Única fonte de verdade —
// todas as telas e o motor de cálculo passam por aqui.
export function resolveStoreTz(store, fallbackTz = getAppTimezone()) {
  const tz = store && store.timezone;
  return tz && isValidTimezone(tz) ? tz : fallbackTz;
}

// ---------- Conversões instante -> data/hora no fuso fixo ----------

const formatterCache = {};
function tzFormatter(tz) {
  if (!formatterCache[tz]) {
    formatterCache[tz] = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      hour12: false,
    });
  }
  return formatterCache[tz];
}

function zonedParts(dateOrIso, tz) {
  const parts = tzFormatter(tz).formatToParts(new Date(dateOrIso));
  const o = {};
  parts.forEach((p) => { if (p.type !== "literal") o[p.type] = p.value; });
  if (o.hour === "24") o.hour = "00"; // "24:xx" em alguns runtimes
  return o;
}

// Data (YYYY-MM-DD) do instante no fuso fixo — NUNCA derive de .toISOString().
export function zonedDateStr(dateOrIso, tz = getAppTimezone()) {
  const p = zonedParts(dateOrIso, tz);
  return `${p.year}-${p.month}-${p.day}`;
}

// Hora (HH:mm) do instante no fuso fixo.
export function zonedTimeStr(dateOrIso, tz = getAppTimezone()) {
  const p = zonedParts(dateOrIso, tz);
  return `${p.hour}:${p.minute}`;
}

// Hora com segundos (HH:mm:ss) — relógio do quiosque.
export function zonedClockStr(dateOrIso, tz = getAppTimezone()) {
  const p = zonedParts(dateOrIso, tz);
  return `${p.hour}:${p.minute}:${p.second}`;
}

// Data de hoje no fuso fixo.
export function zonedTodayStr(tz = getAppTimezone()) {
  return zonedDateStr(new Date(), tz);
}

// Data + hora (YYYY-MM-DDTHH:mm) para inputs datetime-local.
export function zonedInputFromISO(iso, tz = getAppTimezone()) {
  return `${zonedDateStr(iso, tz)}T${zonedTimeStr(iso, tz)}`;
}

// "dd/mm/aaaa HH:mm" do instante no fuso fixo.
export function zonedDateTimeStr(dateOrIso, tz = getAppTimezone()) {
  const p = zonedParts(dateOrIso, tz);
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

// Data legível longa (ex.: "quarta-feira, 2 de setembro de 2026") no fuso fixo.
export function zonedDateLabel(dateOrIso, tz = getAppTimezone(), opts = {}) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    weekday: "long", day: "numeric", month: "long", year: "numeric",
    ...opts,
  }).format(new Date(dateOrIso));
}

// ---------- Conversão data/hora no fuso fixo -> instante ----------

function pad(n) { return String(n).padStart(2, "0"); }

function tzOffsetMs(utcMs, tz) {
  const p = zonedParts(utcMs, tz);
  const asUtc = Date.UTC(
    Number(p.year), Number(p.month) - 1, Number(p.day),
    Number(p.hour), Number(p.minute), Number(p.second)
  );
  return asUtc - utcMs;
}

// Instante ISO correspondente a "YYYY-MM-DD" + "HH:mm" interpretados no fuso
// fixo. Duas passadas de offset cobrem transições de horário de verão.
export function zonedToISO(dateStr, timeStr, tz = getAppTimezone()) {
  const [h, m] = String(timeStr || "00:00").split(":").map(Number);
  const naive = Date.parse(`${dateStr}T${pad(h || 0)}:${pad(m || 0)}:00Z`);
  if (Number.isNaN(naive)) return null;
  let ts = naive - tzOffsetMs(naive, tz);
  ts = naive - tzOffsetMs(ts, tz);
  return new Date(ts).toISOString();
}

// value = "YYYY-MM-DDTHH:mm" de um input datetime-local, interpretado no fuso fixo.
export function isoFromZonedInput(value, tz = getAppTimezone()) {
  if (!value) return null;
  const [d, t] = value.split("T");
  return zonedToISO(d, t, tz);
}

// ---------- Aritmética pura de calendário (strings YYYY-MM-DD) ----------
// Sempre por UTC "neutro" — nunca depende do fuso do navegador.

export function addDaysStr(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function dowOfDateStr(dateStr) {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay();
}

// Último dia do mês (month 1-12) como YYYY-MM-DD.
export function lastDayOfMonthStr(year, month) {
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

// ---------- Fusos comuns para o seletor ----------

export const COMMON_TIMEZONES = [
  { value: "America/Sao_Paulo", label: "Brasília · São Paulo (UTC-3)" },
  { value: "America/Fortaleza", label: "Fortaleza · Recife (UTC-3)" },
  { value: "America/Manaus", label: "Manaus (UTC-4)" },
  { value: "America/Rio_Branco", label: "Rio Branco (UTC-5)" },
  { value: "America/Mexico_City", label: "Cidade do México (UTC-6)" },
  { value: "America/New_York", label: "Nova York (UTC-5/-4)" },
  { value: "America/Los_Angeles", label: "Los Angeles (UTC-8/-7)" },
  { value: "Europe/Lisbon", label: "Lisboa (UTC+0/+1)" },
  { value: "Europe/London", label: "Londres (UTC+0/+1)" },
  { value: "Europe/Madrid", label: "Madri (UTC+1/+2)" },
  { value: "Europe/Paris", label: "Paris (UTC+1/+2)" },
  { value: "Asia/Dubai", label: "Dubai (UTC+4)" },
  { value: "Asia/Tokyo", label: "Tóquio (UTC+9)" },
  { value: "UTC", label: "UTC" },
];