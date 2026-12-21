import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { moodMeta } from "@/lib/mood";

// Pessoas com 3 ou mais registros de humor baixo nos últimos 7 dias.
export default function MoodAlertList({ alerts }) {
  if (!alerts.length) {
    return (
      <div className="flex items-center gap-2 px-3 py-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-400">
        <CheckCircle2 className="w-4 h-4 shrink-0" /> Ninguém em alerta nos últimos 7 dias.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {alerts.map((a) => {
        const meta = moodMeta(a.last.mood);
        return (
          <div key={a.id} className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-1">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="text-sm font-medium truncate">{a.name}</span>
              <span className="ml-auto text-[11px] text-rose-300 tabular-nums shrink-0">
                {a.count} registros baixos
              </span>
            </div>
            <div className="text-[11px] text-[hsl(0_0%_63.9%)]">
              {a.store_name || "—"} · último: {meta.emoji} {meta.label} em {a.last.date?.split("-").reverse().join("/")}
            </div>
            {a.last.comment && (
              <p className="text-xs text-[hsl(0_0%_80%)] leading-relaxed line-clamp-2">"{a.last.comment}"</p>
            )}
            {(a.last.reasons || []).length > 0 && (
              <div className="text-[11px] text-[hsl(0_0%_63.9%)]">{a.last.reasons.join(" · ")}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}