import React from "react";

// Funcionário de turno único (ex.: só à tarde): bate apenas entrada e saída.
export default function ShiftModeFields({ form, setForm, inputCls }) {
  return (
    <div className="sm:col-span-2 grid sm:grid-cols-2 gap-3">
      <button
        type="button"
        onClick={() => setForm({ ...form, two_punch: !form.two_punch })}
        className={`px-3 py-2.5 rounded-xl text-sm font-medium text-left transition-colors min-h-[44px] ${form.two_punch ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"}`}
      >
        {form.two_punch ? "✓ Turno único: só entrada e saída" : "Jornada com almoço (4 marcações)"}
      </button>
      {form.two_punch && (
        <label className="block">
          <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Início do turno (para atraso)</span>
          <input type="time" value={form.shift_start || ""} onChange={(e) => setForm({ ...form, shift_start: e.target.value })} className={inputCls} />
        </label>
      )}
    </div>
  );
}