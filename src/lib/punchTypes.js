import { LogIn, LogOut, Coffee } from "lucide-react";

// Sequencia esperada de marcacoes em um dia
export const PUNCH_SEQUENCE = ["entry", "lunch_out", "lunch_in", "exit"];

// Metadados de cada tipo (inclui legado in/out)
export const PUNCH_META = {
  entry:     { label: "Entrada",       icon: LogIn,  color: "emerald" },
  lunch_out: { label: "Saída almoço",  icon: Coffee, color: "amber" },
  lunch_in:  { label: "Volta almoço",  icon: Coffee, color: "sky" },
  exit:      { label: "Saída final",  icon: LogOut, color: "rose" },
  in:        { label: "Entrada",      icon: LogIn,  color: "emerald" },
  out:       { label: "Saída",        icon: LogOut, color: "rose" },
};

export function punchMeta(type) {
  return PUNCH_META[type] || PUNCH_META.entry;
}

export function isEntry(t) {
  return t === "entry" || t === "in" || t === "lunch_in";
}

export function isExit(t) {
  return t === "exit" || t === "out" || t === "lunch_out";
}

// Proximo tipo esperado com base nas marcacoes do dia (ordenadas)
// Turno único (two_punch): apenas entrada e saída.
export const TWO_PUNCH_SEQUENCE = ["entry", "exit"];

export function nextPunchType(todayRecords, twoPunch = false) {
  const seq = twoPunch ? TWO_PUNCH_SEQUENCE : PUNCH_SEQUENCE;
  const types = [...todayRecords]
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
    .map((r) => r.punch_type)
    .filter((t) => seq.includes(t));
  if (types.length === 0) return "entry";
  const last = types[types.length - 1];
  const idx = seq.indexOf(last);
  if (idx === -1 || idx === seq.length - 1) return "entry";
  return seq[idx + 1];
}

export const BTN_COLOR = {
  emerald: "bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-500/40",
  amber: "bg-amber-500 hover:bg-amber-400 disabled:bg-amber-500/40",
  sky: "bg-sky-500 hover:bg-sky-400 disabled:bg-sky-500/40",
  rose: "bg-rose-500 hover:bg-rose-400 disabled:bg-rose-500/40",
};

export const CHIP_COLOR = {
  emerald: "bg-emerald-500/10 text-emerald-400",
  amber: "bg-amber-500/10 text-amber-400",
  sky: "bg-sky-500/10 text-sky-400",
  rose: "bg-rose-500/10 text-rose-400",
};