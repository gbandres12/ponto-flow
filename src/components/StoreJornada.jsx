import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Clock, Loader2, Check } from "lucide-react";

export default function StoreJornada({ store, onSaved }) {
  const [dailyHours, setDailyHours] = useState(String(store.daily_hours ?? 8));
  const [worksSaturday, setWorksSaturday] = useState(!!store.works_saturday);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save() {
    setSaving(true);
    setSaved(false);
    try {
      const upd = await base44.entities.Store.update(store.id, {
        daily_hours: Number(dailyHours) || 8,
        works_saturday: worksSaturday,
      });
      onSaved?.(upd);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch {}
    setSaving(false);
  }

  return (
    <div className="rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-3 space-y-2.5">
      <div className="flex items-center gap-1.5 text-xs font-medium text-[hsl(0_0%_63.9%)]">
        <Clock className="w-3.5 h-3.5" /> Jornada da loja
      </div>
      <div className="flex items-center gap-3">
        <label className="text-xs text-[hsl(0_0%_63.9%)] shrink-0">Horas/dia útil</label>
        <input
          type="number"
          step="0.5"
          min="1"
          max="12"
          value={dailyHours}
          onChange={(e) => setDailyHours(e.target.value)}
          className="w-20 px-2.5 py-2 rounded-lg bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-sm tabular-nums focus:outline-none focus:border-indigo-500"
        />
      </div>
      <button
        type="button"
        onClick={() => setWorksSaturday((v) => !v)}
        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-colors min-h-[44px] ${
          worksSaturday
            ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
            : "bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"
        }`}
      >
        <span>Trabalha sábado (compensa)</span>
        <span className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${worksSaturday ? "bg-indigo-500" : "bg-[hsl(0_0%_20%)]"}`}>
          <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${worksSaturday ? "left-[18px]" : "left-0.5"}`} />
        </span>
      </button>
      <button
        onClick={save}
        disabled={saving}
        className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-indigo-500 text-white text-xs font-medium hover:bg-indigo-400 disabled:opacity-60 transition-colors min-h-[44px]"
      >
        {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : saved ? <Check className="w-3.5 h-3.5" /> : null}
        {saving ? "Salvando..." : saved ? "Salvo" : "Salvar jornada"}
      </button>
    </div>
  );
}