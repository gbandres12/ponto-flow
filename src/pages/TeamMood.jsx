import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, HeartPulse } from "lucide-react";
import { ENERGY_LEVELS, scoreColor } from "@/lib/energyLevels";
import { zonedTodayStr, addDaysStr } from "@/lib/timezone";
import MoodAlertRow from "@/components/mood/MoodAlertRow";

const card = "rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)]";

export default function TeamMood() {
  const [data, setData] = useState(null);

  useEffect(() => {
    (async () => {
      const today = zonedTodayStr();
      const since = addDaysStr(today, -6);
      const M = base44.entities.MoodCheck;
      const [dist, stores, alerts, active] = await Promise.all([
        M.aggregate({ query: { work_date: today }, groupBy: "energy_level" }),
        M.aggregate({ query: { work_date: { $gte: since } }, groupBy: "store_name", avg: "energy_score", sort: "store_name" }),
        M.aggregate({ query: { work_date: { $gte: since }, energy_level: { $in: ["tired", "drained"] } }, groupBy: "employee_name", having: { count: { $gte: 3 } }, sort: "-count" }),
        base44.entities.Employee.count({ status: "active" }),
      ]);
      const answered = (dist.rows || []).reduce((s, r) => s + r.count, 0);
      setData({ dist: dist.rows || [], stores: stores.rows || [], alerts: alerts.rows || [], answered, active });
    })();
  }, []);

  if (!data) return <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]"><Loader2 className="w-4 h-4 animate-spin" /> Carregando...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Clima da Equipe</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Energia informada pelos funcionários após o ponto.</p>
      </div>

      <div className={`${card} p-5`}>
        <div className="flex items-baseline justify-between mb-4 gap-2 flex-wrap">
          <span className="text-sm font-medium">Hoje</span>
          <span className="text-xs text-[hsl(0_0%_45%)]">{data.answered} responderam · {Math.max(0, data.active - data.answered)} sem resposta</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {ENERGY_LEVELS.map((l) => {
            const Icon = l.icon;
            const n = data.dist.find((r) => r.energy_level === l.key)?.count || 0;
            return (
              <div key={l.key} className={`rounded-xl border p-3 ${l.chip}`}>
                <div className="text-2xl font-display font-semibold tabular-nums">{n}</div>
                <div className="text-xs flex items-center gap-1 mt-0.5"><Icon className="w-3.5 h-3.5" /> {l.label}</div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <div className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider mb-2 px-1">Em alerta · energia baixa em 3+ dos últimos 7 dias</div>
        <div className={`${card} overflow-hidden`}>
          {data.alerts.length === 0
            ? <div className="p-6 text-sm text-center text-[hsl(0_0%_63.9%)]">Nenhum funcionário em alerta.</div>
            : data.alerts.map((a) => <MoodAlertRow key={a.employee_name} name={a.employee_name} count={a.count} />)}
        </div>
      </div>

      <div>
        <div className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider mb-2 px-1">Média por loja · últimos 7 dias (1 a 4)</div>
        {data.stores.length === 0 ? (
          <div className={`${card} p-8 text-center text-sm text-[hsl(0_0%_63.9%)]`}><HeartPulse className="w-8 h-8 mx-auto mb-2 opacity-40" />Ainda sem respostas.</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {data.stores.map((s) => (
              <div key={s.store_name} className={`${card} p-4`}>
                <div className={`text-3xl font-display font-semibold tabular-nums ${scoreColor(s.avg_energy_score)}`}>{(s.avg_energy_score || 0).toFixed(1)}</div>
                <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1 truncate">{s.store_name || "—"} · {s.count} respostas</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}