import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, CheckCircle2 } from "lucide-react";
import { ENERGY_LEVELS } from "@/lib/energyLevels";

export default function MoodQuestion({ employee, store, punchType, workDate, onDone }) {
  const [saving, setSaving] = useState(null);
  const [saved, setSaved] = useState(false);

  async function answer(level) {
    setSaving(level.key);
    await base44.entities.MoodCheck.create({
      employee_id: employee.id, employee_name: employee.full_name,
      store_id: store.id, store_name: store.name,
      energy_level: level.key, energy_score: level.score,
      punch_type: punchType, work_date: workDate, timestamp: new Date().toISOString(),
    }).catch(() => null);
    setSaving(null);
    setSaved(true);
    setTimeout(onDone, 900);
  }

  if (saved) {
    return (
      <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5 flex items-center gap-2 text-sm text-emerald-400">
        <CheckCircle2 className="w-4 h-4" /> Obrigado por responder!
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5 space-y-4">
      <div className="text-base font-medium">Como está sua energia hoje?</div>
      <div className="grid grid-cols-2 gap-2">
        {ENERGY_LEVELS.map((l) => {
          const Icon = l.icon;
          return (
            <button key={l.key} onClick={() => answer(l)} disabled={!!saving}
              className={`flex items-center justify-center gap-2 min-h-[56px] rounded-xl border text-sm font-medium active:scale-[0.97] transition-all disabled:opacity-60 ${l.chip}`}>
              {saving === l.key ? <Loader2 className="w-4 h-4 animate-spin" /> : <Icon className="w-5 h-5" />} {l.label}
            </button>
          );
        })}
      </div>
      <button onClick={onDone} className="w-full text-xs text-[hsl(0_0%_45%)] hover:text-white py-2 min-h-[40px]">Pular</button>
    </div>
  );
}