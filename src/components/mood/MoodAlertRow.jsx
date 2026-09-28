import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { AlertTriangle, ChevronDown, Loader2 } from "lucide-react";
import { energyMeta } from "@/lib/energyLevels";

export default function MoodAlertRow({ name, count }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);

  async function toggle() {
    setOpen(!open);
    if (items) return;
    const page = await base44.entities.MoodCheck.filter({ employee_name: name }, { sort: "-work_date", limit: 14 });
    setItems(page.items || []);
  }

  return (
    <div className="border-b border-[hsl(0_0%_10%)] last:border-0">
      <button onClick={toggle} className="w-full flex items-center gap-3 p-4 text-left hover:bg-[hsl(0_0%_10%)] transition-colors">
        <AlertTriangle className={`w-4 h-4 shrink-0 ${count >= 5 ? "text-rose-400" : "text-amber-400"}`} />
        <span className="flex-1 text-sm font-medium truncate">{name}</span>
        <span className="text-xs text-[hsl(0_0%_63.9%)]">{count} dias com energia baixa</span>
        <ChevronDown className={`w-4 h-4 text-[hsl(0_0%_63.9%)] transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-4 pb-4 flex flex-wrap gap-2">
          {!items ? <Loader2 className="w-4 h-4 animate-spin text-[hsl(0_0%_63.9%)]" /> : items.map((m) => {
            const meta = energyMeta(m.energy_level);
            return (
              <span key={m.id} className={`text-[11px] px-2 py-1 rounded-lg border ${meta.chip}`}>
                {m.work_date?.slice(8, 10)}/{m.work_date?.slice(5, 7)} · {meta.label}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}