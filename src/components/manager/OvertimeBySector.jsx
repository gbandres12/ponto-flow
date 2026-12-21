import React from "react";
import { TrendingUp } from "lucide-react";
import { minToHHmm } from "@/lib/hourFormat";

// Horas extras apuradas no mês, agrupadas por setor — mostra onde o custo
// de hora extra está concentrado.
export default function OvertimeBySector({ sectors }) {
  const max = Math.max(1, ...sectors.map((s) => s.min));
  return (
    <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
      <div className="flex items-center gap-2 mb-1">
        <TrendingUp className="w-4 h-4 text-amber-400" />
        <div className="font-display font-semibold">Horas extras por setor</div>
      </div>
      <p className="text-[11px] text-[hsl(0_0%_63.9%)] mb-4">Mês atual, após escala, feriados e compensações.</p>
      {sectors.length === 0 ? (
        <div className="text-sm text-[hsl(0_0%_63.9%)] py-3">Nenhuma hora extra a pagar neste mês.</div>
      ) : (
        <div className="space-y-3">
          {sectors.map((s) => (
            <div key={s.name}>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{s.name}</span>
                <span className="tabular-nums text-amber-400 shrink-0">{minToHHmm(s.min)}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-[hsl(0_0%_12%)] overflow-hidden">
                <div className="h-full rounded-full bg-amber-500/70" style={{ width: `${Math.max(4, (s.min / max) * 100)}%` }} />
              </div>
              <div className="text-[10px] text-[hsl(0_0%_45%)] mt-0.5">
                {s.employees} funcionário{s.employees > 1 ? "s" : ""}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}