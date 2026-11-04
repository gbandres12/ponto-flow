import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/AuthContext";
import { Users, Clock, FileCheck, Building2, Check, X, Loader2, AlertCircle } from "lucide-react";
import { buildDailyMap, overtimeMinutes } from "@/lib/timesheetExport";
import BonusEligibilityPanel from "@/components/BonusEligibilityPanel";

function fmtDuration(min) {
  if (!min || min <= 0) return "00:00";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export default function ManagerPanel() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [pending, setPending] = useState([]);
  const [stores, setStores] = useState([]);
  const [extraMin, setExtraMin] = useState(0);
  const [acting, setActing] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const [emps, adj, sts, punches] = await Promise.all([
        base44.entities.Employee.list("-created_date", 500),
        base44.entities.AdjustmentRequest.filter({ status: "pending" }),
        base44.entities.Store.list("name"),
        base44.entities.PunchRecord.list("-timestamp", 1000),
      ]);
      setEmployees(emps);
      setPending(adj);
      setStores(sts);

      // Horas extras acumuladas (todas as marcações no escopo do gerente)
      const byDate = {};
      punches.forEach((r) => {
        const d = r.work_date || (r.timestamp || "").slice(0, 10);
        const key = `${d}|${r.employee_id || r.created_by_id}`;
        if (!byDate[key]) byDate[key] = { entry: null, lunch_out: null, lunch_in: null, exit: null };
        const t = new Date(r.timestamp);
        const pt = r.punch_type;
        const dp = byDate[key];
        if (pt === "entry" && (!dp.entry || t < dp.entry)) dp.entry = t;
        else if (pt === "lunch_out" && (!dp.lunch_out || t < dp.lunch_out)) dp.lunch_out = t;
        else if (pt === "lunch_in" && (!dp.lunch_in || t < dp.lunch_in)) dp.lunch_in = t;
        else if (pt === "exit" && (!dp.exit || t > dp.exit)) dp.exit = t;
      });
      let total = 0;
      Object.values(byDate).forEach((dp) => {
        const x = overtimeMinutes(dp);
        if (x) total += x;
      });
      setExtraMin(total);
    } catch {}
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const activeCount = employees.filter((e) => e.status === "active").length;
  const storeName = (id) => stores.find((s) => s.id === id)?.name || "Sem loja";

  // Agrupar pendências por loja
  const byStore = {};
  pending.forEach((r) => {
    const key = r.store_id || "_none";
    if (!byStore[key]) byStore[key] = { store_id: r.store_id, store_name: storeName(r.store_id), items: [] };
    byStore[key].items.push(r);
  });
  const storeGroups = Object.values(byStore).sort((a, b) => b.items.length - a.items.length);

  async function act(id, status) {
    setActing(id);
    try {
      await base44.entities.AdjustmentRequest.update(id, {
        status,
        manager_notes: status === "approved" ? "Aprovado no painel" : "Rejeitado no painel",
      });
      setPending((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      toast({
        title: "Não foi possível atualizar a solicitação",
        description: err?.message || "Verifique suas permissões nesta loja.",
        variant: "destructive",
      });
    }
    setActing(null);
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
        <Loader2 className="w-4 h-4 animate-spin" /> Carregando painel...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Painel do Gerente</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">
          Visão consolidada das suas lojas: equipe ativa, horas extras e ajustes pendentes.
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard icon={Users} label="Funcionários ativos" value={activeCount} accent="indigo" />
        <StatCard icon={Clock} label="Horas extras acumuladas" value={fmtDuration(extraMin)} accent="amber" />
        <StatCard icon={FileCheck} label="Ajustes pendentes" value={pending.length} accent="rose" />
      </div>

      {/* Bônus quinzenal — visível apenas para lojas com o recurso ativo */}
      <BonusEligibilityPanel />

      {/* Pendências por loja */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <AlertCircle className="w-4 h-4 text-amber-400" />
          <h2 className="text-base font-display font-semibold">Pendências de ajuste por loja</h2>
        </div>

        {storeGroups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[hsl(0_0%_14.9%)] p-10 text-center">
            <FileCheck className="w-9 h-9 mx-auto mb-2 text-[hsl(0_0%_45%)]" />
            <p className="text-sm text-[hsl(0_0%_63.9%)]">Nenhuma pendência de ajuste no momento.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {storeGroups.map((g) => (
              <div key={g.store_id || "_none"} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[hsl(0_0%_10%)] bg-[hsl(0_0%_5%)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <Building2 className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span className="text-sm font-medium truncate">{g.store_name}</span>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 shrink-0">
                    {g.items.length} pendente{g.items.length > 1 ? "s" : ""}
                  </span>
                </div>
                <div className="divide-y divide-[hsl(0_0%_10%)]">
                  {g.items.map((r) => (
                    <div key={r.id} className="flex items-start justify-between gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium truncate">{r.employee_name || "Funcionário"}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-[hsl(0_0%_63.9%)] mt-1">
                          <Clock className="w-3 h-3" />
                          {r.requested_timestamp
                            ? new Date(r.requested_timestamp).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
                            : "—"}
                        </div>
                        {r.reason && <p className="text-xs text-[hsl(0_0%_80%)] mt-1.5 line-clamp-2">{r.reason}</p>}
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          onClick={() => act(r.id, "approved")}
                          disabled={acting === r.id}
                          title="Aprovar"
                          className="w-10 h-10 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50 flex items-center justify-center transition-colors"
                        >
                          {acting === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => act(r.id, "rejected")}
                          disabled={acting === r.id}
                          title="Rejeitar"
                          className="w-10 h-10 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 disabled:opacity-50 flex items-center justify-center transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const ACCENT = {
  indigo: "bg-indigo-500/15 text-indigo-400",
  amber: "bg-amber-500/15 text-amber-400",
  rose: "bg-rose-500/15 text-rose-400",
};

function StatCard({ icon: Icon, label, value, accent }) {
  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${ACCENT[accent]}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="text-2xl font-display font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">{label}</div>
    </div>
  );
}