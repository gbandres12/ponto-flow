import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Clock, LogIn, LogOut, Hourglass, FileCheck, MapPin, TrendingUp } from "lucide-react";
import StatCard from "@/components/StatCard";
import { punchMeta, CHIP_COLOR } from "@/lib/punchTypes";
import { Link } from "react-router-dom";

export default function Home() {
  const [stats, setStats] = useState({ today: [], total: 0, pending: 0, balance: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const today = new Date().toISOString().slice(0, 10);
        const recs = await base44.entities.PunchRecord.filter({ work_date: today }, "timestamp");
        const all = await base44.entities.PunchRecord.list("-timestamp", 50);
        const adj = await base44.entities.AdjustmentRequest.filter({ status: "pending" });
        setStats({
          today: recs,
          total: all.length,
          pending: adj.length,
          balance: 0,
        });
      } catch {}
      setLoading(false);
    })();
  }, []);

  const lastIn = stats.today.find((r) => r.punch_type === "entry" || r.punch_type === "in");
  const lastOut = stats.today.find((r) => r.punch_type === "exit" || r.punch_type === "out");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Visão geral do seu controle de ponto.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={LogIn} label="Entrada hoje" value={lastIn ? new Date(lastIn.timestamp).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "—"} accent="emerald" />
        <StatCard icon={LogOut} label="Saída hoje" value={lastOut ? new Date(lastOut.timestamp).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "—"} accent="rose" />
        <StatCard icon={Clock} label="Registros" value={stats.total} accent="indigo" sub="total de marcações" />
        <StatCard icon={FileCheck} label="Ajustes pendentes" value={stats.pending} accent="amber" />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Quick action */}
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-gradient-to-br from-indigo-500/10 to-violet-500/5 p-6">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center">
              <Clock className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <div className="font-display font-semibold">Bater ponto agora</div>
              <div className="text-xs text-[hsl(0_0%_63.9%)]">Com verificação facial e GPS</div>
            </div>
          </div>
          <Link to="/ponto" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors">
            <Clock className="w-4 h-4" /> Ir para registro
          </Link>
        </div>

        {/* Recent */}
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="font-display font-semibold">Registros recentes</div>
            <Link to="/historico" className="text-xs text-indigo-400 hover:underline">ver todos</Link>
          </div>
          {loading ? (
            <div className="text-sm text-[hsl(0_0%_63.9%)]">Carregando...</div>
          ) : stats.today.length === 0 ? (
            <div className="text-sm text-[hsl(0_0%_63.9%)]">Nenhuma marcação hoje.</div>
          ) : (
            <div className="space-y-2">
              {stats.today.slice(0, 4).map((r) => (
                <div key={r.id} className="flex items-center gap-3 py-2">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${CHIP_COLOR[punchMeta(r.punch_type).color]}`}>
                    {(() => { const I = punchMeta(r.punch_type).icon; return <I className="w-4 h-4" />; })()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">{punchMeta(r.punch_type).label}</div>
                    <div className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)]">
                      <MapPin className="w-3 h-3" /> {r.latitude?.toFixed(3)}, {r.longitude?.toFixed(3)}
                    </div>
                  </div>
                  <div className="text-sm tabular-nums text-[hsl(0_0%_63.9%)]">
                    {new Date(r.timestamp).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}