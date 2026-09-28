import React, { useMemo, useState } from "react";
import { Clock } from "lucide-react";
import { StepHead, Field, inputCls, StepActions } from "@/components/setup/SetupUI";
import { shiftHours } from "@/lib/hourBankCalc";
import { minToHHmm } from "@/lib/hourFormat";

const PRESETS = [
  { k: "mf", label: "Segunda a sexta", sub: "Sábado e domingo de folga" },
  { k: "ms", label: "Segunda a sábado", sub: "Sábado só de manhã" },
];

function initial(store) {
  const mon = store?.weekly_schedule?.monday?.shifts?.[0];
  return {
    preset: store?.weekly_schedule?.saturday?.workday ? "ms" : "mf",
    start: mon?.start || "08:00", end: mon?.end || "17:00",
    break_start: mon?.break_start || "12:00", break_end: mon?.break_end || "13:00",
  };
}

export function scheduleFrom(v) {
  const sh = [{ start: v.start, end: v.end, break_start: v.break_start, break_end: v.break_end }];
  const wd = { workday: true, shifts: sh };
  return {
    monday: wd, tuesday: wd, wednesday: wd, thursday: wd, friday: wd,
    saturday: v.preset === "ms" ? { workday: true, shifts: [{ start: v.start, end: "12:00" }] } : { workday: false, shifts: [] },
    sunday: { workday: false, shifts: [] },
  };
}

export default function StepSchedule({ store, onBack, onSave, busy }) {
  const [v, setV] = useState(() => initial(store));
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const daily = useMemo(() => Math.round(shiftHours(scheduleFrom(v).monday.shifts[0]) * 60), [v]);

  return (
    <div>
      <StepHead icon={Clock} title="Horário de trabalho" text="Usamos estes horários para calcular atrasos, horas extras e o banco de horas. Já deixamos um padrão comum — ajuste se precisar." />
      <div className="grid sm:grid-cols-2 gap-3 mb-6">
        {PRESETS.map((p) => (
          <button key={p.k} type="button" onClick={() => setV({ ...v, preset: p.k })}
            className={`text-left rounded-xl border px-4 py-3.5 min-h-[56px] transition-colors ${v.preset === p.k ? "border-indigo-500 bg-indigo-500/10" : "border-[hsl(0_0%_14.9%)] hover:border-[hsl(0_0%_25%)]"}`}>
            <div className="text-sm font-medium">{p.label}</div>
            <div className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">{p.sub}</div>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Entrada"><input type="time" value={v.start} onChange={set("start")} className={inputCls} /></Field>
        <Field label="Saída"><input type="time" value={v.end} onChange={set("end")} className={inputCls} /></Field>
        <Field label="Saída para almoço"><input type="time" value={v.break_start} onChange={set("break_start")} className={inputCls} /></Field>
        <Field label="Volta do almoço"><input type="time" value={v.break_end} onChange={set("break_end")} className={inputCls} /></Field>
      </div>
      <div className="mt-4 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_12%)] px-4 py-3 text-xs text-[hsl(0_0%_63.9%)] leading-relaxed">
        Jornada diária: <span className="text-white font-medium tabular-nums">{minToHHmm(daily)}</span>. Turnos diferentes por dia podem ser definidos depois em <span className="text-white">Jornada</span>.
      </div>
      <StepActions onBack={onBack} onNext={() => onSave(scheduleFrom(v))} busy={busy} disabled={!v.start || !v.end || daily <= 0} />
    </div>
  );
}