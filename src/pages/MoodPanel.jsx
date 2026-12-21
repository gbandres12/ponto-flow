import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Building2, Loader2, MessageSquare, Smile } from "lucide-react";
import { MOODS, moodMeta } from "@/lib/mood";
import { addDaysStr, zonedTodayStr } from "@/lib/timezone";
import MoodMascot from "@/components/MoodMascot";
import MoodTrendChart from "@/components/MoodTrendChart";
import MoodAlertList from "@/components/MoodAlertList";

const cardCls = "rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5";
const selectCls =
  "px-3 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-sky-500 min-h-[44px]";

export default function MoodPanel() {
  const [records, setRecords] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [storeFilter, setStoreFilter] = useState("");
  const [days, setDays] = useState(14);

  useEffect(() => {
    (async () => {
      try {
        const [recs, sts] = await Promise.all([
          base44.entities.MoodCheck.list("-timestamp", 2000).catch(() => []),
          base44.entities.Store.list("name").catch(() => []),
        ]);
        setRecords(recs);
        setStores(sts);
      } catch {}
      setLoading(false);
    })();
  }, []);

  const data = useMemo(() => {
    const today = zonedTodayStr();
    const start = addDaysStr(today, -(days - 1));
    const scoped = records.filter(
      (r) => (!storeFilter || r.store_id === storeFilter) && r.date >= start
    );
    const scores = scoped.map((r) => Number(r.mood_score) || 0).filter(Boolean);
    const avg = scores.length ? scores.reduce((s, v) => s + v, 0) / scores.length : null;
    const low = scoped.filter((r) => (Number(r.mood_score) || 5) <= 2).length;

    const distribution = MOODS.map((m) => ({
      ...m,
      count: scoped.filter((r) => r.mood === m.key).length,
    }));

    // Alertas: 3+ registros baixos nos últimos 7 dias para a mesma pessoa.
    const last7 = addDaysStr(today, -6);
    const byEmp = {};
    scoped
      .filter((r) => r.date >= last7 && (Number(r.mood_score) || 5) <= 2)
      .forEach((r) => {
        const item = byEmp[r.employee_id] || {
          id: r.employee_id,
          name: r.employee_name,
          store_name: r.store_name,
          count: 0,
          last: r,
        };
        item.count += 1;
        if (new Date(r.timestamp || 0) > new Date(item.last.timestamp || 0)) item.last = r;
        byEmp[r.employee_id] = item;
      });
    const alerts = Object.values(byEmp)
      .filter((a) => a.count >= 3)
      .sort((a, b) => b.count - a.count);

    const comments = scoped
      .filter((r) => (r.comment || "").trim())
      .slice(0, 8);

    return { scoped, avg, low, distribution, alerts, comments, total: scoped.length };
  }, [records, storeFilter, days]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
        <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
      </div>
    );
  }

  const avgMeta = data.avg ? moodMeta(MOODS.find((m) => m.score === Math.round(data.avg))?.key) : null;
  const lowPct = data.total ? Math.round((data.low / data.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Clima da equipe</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">
            Humor registrado no ponto — 1 toque, opcional, na entrada e na saída.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-sky-400" />
            <select value={storeFilter} onChange={(e) => setStoreFilter(e.target.value)} className={selectCls}>
              <option value="">Todas as lojas</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className={selectCls}>
            <option value={7}>Últimos 7 dias</option>
            <option value={14}>Últimos 14 dias</option>
            <option value={30}>Últimos 30 dias</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={cardCls}>
          <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Humor médio</div>
          <div className="flex items-center gap-2 mt-1">
            <MoodMascot mood={avgMeta?.key} className="w-14 h-12 shrink-0" />
            <span className="text-3xl font-display font-semibold tracking-tight tabular-nums">
              {data.avg ? data.avg.toFixed(1) : "—"}
            </span>
          </div>
          <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1">{avgMeta?.label || "sem registros"}</div>
        </div>
        <div className={cardCls}>
          <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Registros</div>
          <div className="text-3xl font-display font-semibold tracking-tight mt-1 tabular-nums">{data.total}</div>
          <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1">no período</div>
        </div>
        <div className={cardCls}>
          <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Humor baixo</div>
          <div className={`text-3xl font-display font-semibold tracking-tight mt-1 tabular-nums ${lowPct >= 30 ? "text-rose-400" : ""}`}>
            {lowPct}%
          </div>
          <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1">{data.low} de {data.total}</div>
        </div>
        <div className={cardCls}>
          <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Em alerta</div>
          <div className={`text-3xl font-display font-semibold tracking-tight mt-1 tabular-nums ${data.alerts.length ? "text-rose-400" : ""}`}>
            {data.alerts.length}
          </div>
          <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1">pessoas (7 dias)</div>
        </div>
      </div>

      <section className={cardCls}>
        <h2 className="text-sm font-medium mb-3">Evolução do humor</h2>
        <MoodTrendChart records={data.scoped} days={days} />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className={cardCls}>
          <h2 className="text-sm font-medium mb-3">Distribuição</h2>
          <div className="space-y-2.5">
            {data.distribution.map((m) => {
              const pct = data.total ? Math.round((m.count / data.total) * 100) : 0;
              return (
                <div key={m.key} className="space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-base leading-none">{m.emoji}</span>
                    <span className="text-[hsl(0_0%_80%)]">{m.label}</span>
                    <span className="ml-auto tabular-nums text-[hsl(0_0%_63.9%)]">{m.count}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[hsl(0_0%_12%)] overflow-hidden">
                    <div className="h-full rounded-full bg-sky-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className={cardCls}>
          <h2 className="text-sm font-medium mb-3 flex items-center gap-2">
            <Smile className="w-4 h-4 text-rose-400" /> Pontos de atenção
          </h2>
          <MoodAlertList alerts={data.alerts} />
        </section>
      </div>

      <section className={cardCls}>
        <h2 className="text-sm font-medium mb-3 flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-sky-400" /> Recados recentes
        </h2>
        {data.comments.length === 0 ? (
          <p className="text-sm text-[hsl(0_0%_63.9%)]">Nenhum recado no período.</p>
        ) : (
          <div className="space-y-2">
            {data.comments.map((r) => {
              const meta = moodMeta(r.mood);
              return (
                <div key={r.id} className="rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-base leading-none">{meta.emoji}</span>
                    <span className="font-medium truncate">{r.employee_name}</span>
                    <span className="text-[hsl(0_0%_63.9%)] truncate">{r.store_name}</span>
                    <span className="ml-auto text-[hsl(0_0%_45%)] tabular-nums shrink-0">
                      {r.date?.split("-").reverse().join("/")}
                    </span>
                  </div>
                  <p className="text-xs text-[hsl(0_0%_80%)] leading-relaxed mt-1.5">{r.comment}</p>
                  {(r.reasons || []).length > 0 && (
                    <div className="text-[11px] text-[hsl(0_0%_63.9%)] mt-1">{r.reasons.join(" · ")}</div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <p className="text-[11px] text-[hsl(0_0%_45%)]">
        O check é voluntário: o funcionário pode pular sem prejuízo ao registro do ponto.
      </p>
    </div>
  );
}