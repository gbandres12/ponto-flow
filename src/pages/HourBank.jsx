import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Hourglass, TrendingUp, TrendingDown, Calendar } from "lucide-react";
// calculo de horas com as 4 marcacoes do dia (entrada, almoco ida/volta, saida)

function calcHours(records) {
  const byDate = {};
  const newTypes = ["entry", "lunch_out", "lunch_in", "exit"];
  // Primeiro os tipos novos (preferencia), entry = mais cedo, exit = mais tarde
  records.forEach((r) => {
    const d = r.work_date || r.timestamp.slice(0, 10);
    if (!byDate[d]) byDate[d] = { entry: null, lunch_out: null, lunch_in: null, exit: null };
    const t = new Date(r.timestamp);
    const pt = r.punch_type;
    if (pt === "entry" && (!byDate[d].entry || t < byDate[d].entry)) byDate[d].entry = t;
    else if (pt === "lunch_out" && (!byDate[d].lunch_out || t < byDate[d].lunch_out)) byDate[d].lunch_out = t;
    else if (pt === "lunch_in" && (!byDate[d].lunch_in || t < byDate[d].lunch_in)) byDate[d].lunch_in = t;
    else if (pt === "exit" && (!byDate[d].exit || t > byDate[d].exit)) byDate[d].exit = t;
  });
  // Legado in/out so preenche se faltar o tipo novo correspondente
  records.forEach((r) => {
    const d = r.work_date || r.timestamp.slice(0, 10);
    const t = new Date(r.timestamp);
    const pt = r.punch_type;
    if (pt === "in" && !byDate[d].entry) byDate[d].entry = t;
    else if (pt === "out" && !byDate[d].exit) byDate[d].exit = t;
  });
  const daily = Object.entries(byDate)
    .filter(([, v]) => v.entry)
    .map(([date, v]) => {
      const now = new Date();
      let hours = 0;
      if (v.lunch_out && v.lunch_in && v.exit) {
        hours = (v.lunch_out - v.entry) / 3600000 + (v.exit - v.lunch_in) / 3600000;
      } else if (v.lunch_out && v.lunch_in) {
        const morning = (v.lunch_out - v.entry) / 3600000;
        const afternoon = ((v.exit || now) - v.lunch_in) / 3600000;
        hours = morning + Math.max(0, afternoon);
      } else if (v.exit) {
        hours = (v.exit - v.entry) / 3600000;
      } else {
        hours = (now - v.entry) / 3600000;
      }
      return { date, hours: Math.max(0, hours) };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  return daily;
}

export default function HourBank() {
  const [daily, setDaily] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const recs = await base44.entities.PunchRecord.list("timestamp", 200);
        setDaily(calcHours(recs));
      } catch {}
      setLoading(false);
    })();
  }, []);

  const expectedDaily = 8;
  const totalBalance = daily.reduce((sum, d) => sum + (d.hours - expectedDaily), 0);
  const totalWorked = daily.reduce((sum, d) => sum + d.hours, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Banco de Horas</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Saldo de horas trabalhadas vs. jornada esperada (8h/dia).</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
          <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider mb-2">Saldo total</div>
          <div className={`text-3xl font-display font-semibold tabular-nums ${totalBalance >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
            {totalBalance >= 0 ? "+" : ""}{totalBalance.toFixed(1)}h
          </div>
          <div className="flex items-center gap-1 text-xs mt-1">
            {totalBalance >= 0 ? <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> : <TrendingDown className="w-3.5 h-3.5 text-rose-400" />}
            <span className={totalBalance >= 0 ? "text-emerald-400" : "text-rose-400"}>
              {totalBalance >= 0 ? "Positivo" : "Negativo"}
            </span>
          </div>
        </div>
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
          <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider mb-2">Total trabalhado</div>
          <div className="text-3xl font-display font-semibold tabular-nums">{totalWorked.toFixed(1)}h</div>
          <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1">acumulado no período</div>
        </div>
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
          <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider mb-2">Dias registrados</div>
          <div className="text-3xl font-display font-semibold tabular-nums">{daily.length}</div>
          <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1">com marcações</div>
        </div>
      </div>

      {/* Daily breakdown */}
      <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] overflow-hidden">
        <div className="flex items-center gap-2 p-5 border-b border-[hsl(0_0%_14.9%)]">
          <Calendar className="w-4 h-4 text-indigo-400" />
          <span className="font-display font-semibold text-sm">Detalhamento diário</span>
        </div>
        {loading ? (
          <div className="p-5 text-sm text-[hsl(0_0%_63.9%)]">Carregando...</div>
        ) : daily.length === 0 ? (
          <div className="p-8 text-center text-[hsl(0_0%_63.9%)]">
            <Hourglass className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p className="text-sm">Sem dados de horas ainda.</p>
          </div>
        ) : (
          <div className="divide-y divide-[hsl(0_0%_10%)]">
            {[...daily].reverse().map((d) => {
              const balance = d.hours - expectedDaily;
              return (
                <div key={d.date} className="flex items-center gap-4 p-4">
                  <div className="flex-1">
                    <div className="text-sm font-medium">
                      {new Date(d.date + "T00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })}
                    </div>
                    <div className="text-xs text-[hsl(0_0%_63.9%)]">{d.hours.toFixed(1)}h trabalhadas</div>
                  </div>
                  <div className="w-32 h-2 rounded-full bg-[hsl(0_0%_14.9%)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${Math.min(100, (d.hours / expectedDaily) * 100)}%` }}
                    />
                  </div>
                  <div className={`text-sm font-medium tabular-nums w-16 text-right ${balance >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                    {balance >= 0 ? "+" : ""}{balance.toFixed(1)}h
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}