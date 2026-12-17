import React from "react";
import { WEEK_DAYS } from "@/lib/hourBankCalc";

export const DAY_LABELS = {
  sunday: "Domingo",
  monday: "Segunda",
  tuesday: "Terça",
  wednesday: "Quarta",
  thursday: "Quinta",
  friday: "Sexta",
  saturday: "Sábado",
};

export const DAY_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

export function toMin(t) {
  if (!t) return 0;
  const [h, m] = String(t).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

// Minutos líquidos do dia (fora do intervalo de almoço). Turno que termina
// depois da meia-noite é somado com 24h.
export function dayMinutes(cfg) {
  if (!cfg || !cfg.workday || !cfg.start || !cfg.end) return 0;
  let span = toMin(cfg.end) - toMin(cfg.start);
  if (span <= 0) span += 24 * 60;
  if (cfg.break_start && cfg.break_end) {
    let b = toMin(cfg.break_end) - toMin(cfg.break_start);
    if (b < 0) b += 24 * 60;
    span -= b;
  }
  return Math.max(0, span);
}

export function gridWeeklyMinutes(grid) {
  return DAY_ORDER.reduce((s, d) => s + dayMinutes(grid[d]), 0);
}

export function defaultGrid() {
  const weekday = { workday: true, start: "08:30", end: "17:00", break_start: "12:00", break_end: "13:00" };
  const grid = {};
  WEEK_DAYS.forEach((d) => {
    grid[d] = { ...weekday };
  });
  grid.saturday = { workday: true, start: "08:30", end: "12:30", break_start: "", break_end: "" };
  grid.sunday = { workday: false, start: "", end: "", break_start: "", break_end: "" };
  return grid;
}

const inputCls =
  "w-full px-2.5 py-2 rounded-lg bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-sm tabular-nums focus:outline-none focus:border-indigo-500 min-h-[40px]";

// Grade semanal editável: um turno por dia (entrada, saída e almoço).
export default function WeeklyGridEditor({ grid, onChange }) {
  function patch(day, p) {
    onChange({ ...grid, [day]: { ...grid[day], ...p } });
  }

  return (
    <div className="space-y-2">
      {DAY_ORDER.map((day) => {
        const cfg = grid[day];
        const mins = dayMinutes(cfg);
        return (
          <div key={day} className="rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => patch(day, { workday: !cfg.workday })}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors min-h-[40px] ${
                  cfg.workday
                    ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                    : "bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"
                }`}
              >
                <span
                  className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${
                    cfg.workday ? "bg-indigo-500" : "bg-[hsl(0_0%_20%)]"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${
                      cfg.workday ? "left-[18px]" : "left-0.5"
                    }`}
                  />
                </span>
                {DAY_LABELS[day]}
              </button>
              {cfg.workday ? (
                <span className="text-xs font-medium tabular-nums text-emerald-400">
                  {Math.floor(mins / 60)}h{String(mins % 60).padStart(2, "0")}
                </span>
              ) : (
                <span className="text-[11px] text-[hsl(0_0%_45%)]">Folga</span>
              )}
            </div>
            {cfg.workday && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
                <Field label="Entrada">
                  <input type="time" value={cfg.start || ""} onChange={(e) => patch(day, { start: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Saída">
                  <input type="time" value={cfg.end || ""} onChange={(e) => patch(day, { end: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Almoço início">
                  <input type="time" value={cfg.break_start || ""} onChange={(e) => patch(day, { break_start: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Almoço fim">
                  <input type="time" value={cfg.break_end || ""} onChange={(e) => patch(day, { break_end: e.target.value })} className={inputCls} />
                </Field>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1">{label}</span>
      {children}
    </label>
  );
}