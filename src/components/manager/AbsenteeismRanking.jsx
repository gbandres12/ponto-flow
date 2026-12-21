import React from "react";
import { Link } from "react-router-dom";
import { UserX } from "lucide-react";

// Ranking de absenteísmo do mês: quem mais faltou (sem justificativa),
// com o total de dias justificados ao lado para dar contexto à decisão.
export default function AbsenteeismRanking({ rows }) {
  return (
    <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
      <div className="flex items-center gap-2 mb-1">
        <UserX className="w-4 h-4 text-rose-400" />
        <div className="font-display font-semibold">Maior absenteísmo</div>
      </div>
      <p className="text-[11px] text-[hsl(0_0%_63.9%)] mb-4">Faltas sem justificativa no mês.</p>
      {rows.length === 0 ? (
        <div className="text-sm text-[hsl(0_0%_63.9%)] py-3">Nenhuma falta registrada no mês.</div>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <Link
              key={r.id}
              to="/banco-horas"
              className="flex items-center gap-3 rounded-xl border border-[hsl(0_0%_14.9%)] px-3 py-2.5 min-h-[52px] hover:border-rose-500/40 transition-colors"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-rose-500/20 to-rose-500/5 flex items-center justify-center text-[11px] font-semibold text-rose-300 shrink-0">
                {(r.name || "?").slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm truncate">{r.name}</div>
                <div className="text-[11px] text-[hsl(0_0%_63.9%)] truncate">
                  {r.store}
                  {r.justificados > 0 ? ` · ${r.justificados} dia${r.justificados > 1 ? "s" : ""} justificado${r.justificados > 1 ? "s" : ""}` : ""}
                </div>
              </div>
              <span className="text-[11px] font-medium px-2 py-1 rounded-lg bg-rose-500/10 text-rose-400 shrink-0 tabular-nums">
                {r.faltas} falta{r.faltas > 1 ? "s" : ""}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}