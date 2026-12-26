import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import {
  AlertTriangle, CheckCircle2, ChevronRight, Clock, FileCheck, FileSignature,
  Loader2, Plane, Stethoscope, Users,
} from "lucide-react";
import { punchMeta, CHIP_COLOR } from "@/lib/punchTypes";
import { schedulesForDate, WEEK_DAYS } from "@/lib/hourBankCalc";
import { zonedTodayStr, zonedTimeStr, dowOfDateStr } from "@/lib/timezone";
import { parseHHmm } from "@/lib/hourFormat";
import QuickAccess from "@/components/dashboard/QuickAccess";
import TeamTasks from "@/components/manager/TeamTasks";

const STATUS = {
  presente: { label: "Presente", chip: "bg-emerald-500/10 text-emerald-400" },
  almoco: { label: "Em almoço", chip: "bg-amber-500/10 text-amber-400" },
  saiu: { label: "Saiu", chip: "bg-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]" },
  sem_marcacao: { label: "Sem marcação", chip: "bg-rose-500/10 text-rose-400" },
  aguardando: { label: "Aguardando", chip: "bg-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]" },
  folga: { label: "Folga", chip: "bg-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]" },
};
const ORDER = { sem_marcacao: 0, presente: 1, almoco: 2, aguardando: 3, saiu: 4, folga: 5 };

// Dashboard do gestor: foco no que exige decisão hoje — quem está na loja,
// quem não bateu ponto e o que está esperando aprovação.
export default function ManagerDashboard() {
  const [stores, setStores] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [punches, setPunches] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [pending, setPending] = useState({ adj: [], docs: [], abs: [], vac: [] });
  const [loading, setLoading] = useState(true);
  const [storeId, setStoreId] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const today = zonedTodayStr();
      const dow = WEEK_DAYS[dowOfDateStr(today)];
      try {
        const [sts, emps, pchs, schs, adj, docs, abs, vac] = await Promise.all([
          base44.entities.Store.list("name").catch(() => []),
          base44.entities.Employee.filter({ status: "active" }).catch(() => []),
          base44.entities.PunchRecord.filter({ work_date: today }, "-timestamp").catch(() => []),
          base44.entities.WorkSchedule.filter({ day_of_week: dow }).catch(() => []),
          base44.entities.AdjustmentRequest.filter({ status: "pending" }).catch(() => []),
          base44.entities.EmployeeDocument.filter({ status: "pending" }).catch(() => []),
          base44.entities.Absence.filter({ status: "pending" }).catch(() => []),
          base44.entities.Vacation.filter({ status: "pending" }).catch(() => []),
        ]);
        if (cancelled) return;
        setStores(sts || []);
        setEmployees(emps || []);
        setPunches(pchs || []);
        setSchedules(schs || []);
        setPending({ adj: adj || [], docs: docs || [], abs: abs || [], vac: vac || [] });
      } catch {}
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const emps = useMemo(
    () => employees.filter((e) => !storeId || e.store_id === storeId),
    [employees, storeId]
  );

  // Situação de cada funcionário hoje, a partir da última marcação.
  const team = useMemo(() => {
    const nowMin = parseHHmm(zonedTimeStr(new Date()));
    // Escala que vale hoje (o ajuste da semana atual manda, quando existe).
    const todaySchedules = schedulesForDate(schedules, zonedTodayStr());
    const byEmp = new Map();
    punches.forEach((p) => {
      if (!byEmp.has(p.employee_id)) byEmp.set(p.employee_id, []);
      byEmp.get(p.employee_id).push(p);
    });
    return emps.map((e) => {
      const recs = (byEmp.get(e.id) || []).slice().sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
      const mySch = todaySchedules.filter((s) => s.employee_id === e.id && s.start_time);
      const startMin = mySch.length ? Math.min(...mySch.map((s) => parseHHmm(s.start_time))) : null;
      let key;
      if (recs.length === 0) {
        if (startMin == null) key = "folga";
        else key = nowMin > startMin + 10 ? "sem_marcacao" : "aguardando";
      } else {
        const last = recs[recs.length - 1].punch_type;
        key = last === "exit" || last === "out" ? "saiu" : last === "lunch_out" ? "almoco" : "presente";
      }
      return { emp: e, key, last: recs[recs.length - 1] || null };
    });
  }, [emps, punches, schedules]);

  const counts = useMemo(() => {
    const c = { presente: 0, almoco: 0, saiu: 0, sem_marcacao: 0 };
    team.forEach((t) => { if (c[t.key] !== undefined) c[t.key] += 1; });
    return c;
  }, [team]);

  const pendingInStore = (list) => list.filter((r) => !storeId || r.store_id === storeId);
  const attention = [
    { key: "adj", label: "Ajustes de ponto aguardando aprovação", to: "/painel-gerente", icon: FileCheck, items: pendingInStore(pending.adj) },
    { key: "docs", label: "Documentos aguardando assinatura", to: "/documentos", icon: FileSignature, items: pendingInStore(pending.docs) },
    { key: "abs", label: "Atestados para analisar", to: "/atestados", icon: Stethoscope, items: pendingInStore(pending.abs) },
    { key: "vac", label: "Férias e licenças para aprovar", to: "/ferias", icon: Plane, items: pendingInStore(pending.vac) },
  ];

  const recent = useMemo(
    () => (storeId ? punches.filter((p) => p.store_id === storeId) : punches).slice(0, 6),
    [punches, storeId]
  );

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
        <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
      </div>
    );
  }

  const total = counts.presente + counts.almoco + counts.saiu + counts.sem_marcacao;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">
            O que exige decisão hoje: equipe em operação, faltas de registro e pendências de aprovação.
          </p>
        </div>
        {stores.length > 1 && (
          <select
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500 min-h-[44px]"
          >
            <option value="">Todas as lojas</option>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
      </div>

      {/* Indicadores do dia */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi
          icon={Users}
          label="Na loja agora"
          value={counts.presente + counts.almoco}
          sub={`${counts.presente} trabalhando · ${counts.almoco} em almoço`}
          accent="emerald"
        />
        <Kpi
          icon={AlertTriangle}
          label="Sem marcação"
          value={counts.sem_marcacao}
          sub={total ? `de ${total} com escala hoje` : "sem escala hoje"}
          accent="rose"
        />
        <Kpi
          icon={FileCheck}
          label="Ajustes pendentes"
          value={pendingInStore(pending.adj).length}
          sub="aguardando aprovação"
          accent="amber"
          to="/painel-gerente"
        />
        <Kpi
          icon={FileSignature}
          label="Documentos"
          value={pendingInStore(pending.docs).length}
          sub="aguardando assinatura"
          accent="indigo"
          to="/documentos"
        />
      </div>

      <QuickAccess />

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Pendências */}
        <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <div className="font-display font-semibold">Precisa da sua atenção</div>
          </div>
          {attention.every((a) => a.items.length === 0) ? (
            <div className="flex items-center gap-2 text-sm text-emerald-400 py-3">
              <CheckCircle2 className="w-4 h-4" /> Nada pendente. Operação em dia.
            </div>
          ) : (
            <div className="space-y-2">
              {attention.map((a) => {
                const Icon = a.icon;
                const disabled = a.items.length === 0;
                return (
                  <Link
                    key={a.key}
                    to={a.to}
                    className={`flex items-center gap-3 rounded-xl border px-3 py-3 min-h-[52px] transition-colors ${
                      disabled
                        ? "border-[hsl(0_0%_12%)] opacity-45 pointer-events-none"
                        : "border-[hsl(0_0%_14.9%)] hover:border-indigo-500/60 hover:bg-indigo-500/5"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 text-[hsl(0_0%_63.9%)]" />
                    <span className="flex-1 min-w-0 text-sm truncate">{a.label}</span>
                    <span className={`text-sm font-semibold tabular-nums ${a.items.length ? "text-amber-400" : "text-[hsl(0_0%_45%)]"}`}>
                      {a.items.length}
                    </span>
                    <ChevronRight className="w-4 h-4 text-[hsl(0_0%_45%)] shrink-0" />
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Últimas marcações */}
        <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-400" />
              <div className="font-display font-semibold">Últimas marcações</div>
            </div>
            <Link to="/historico" className="text-xs text-indigo-400 hover:underline">ver todos</Link>
          </div>
          {recent.length === 0 ? (
            <div className="text-sm text-[hsl(0_0%_63.9%)]">Nenhuma marcação hoje.</div>
          ) : (
            <div className="space-y-1.5">
              {recent.map((r) => {
                const meta = punchMeta(r.punch_type);
                const Icon = meta.icon;
                return (
                  <div key={r.id} className="flex items-center gap-3 py-1.5">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${CHIP_COLOR[meta.color]}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm truncate">{r.employee_name}</div>
                      <div className="text-[11px] text-[hsl(0_0%_63.9%)] truncate">
                        {meta.label}{!storeId && r.store_name ? ` · ${r.store_name}` : ""}
                      </div>
                    </div>
                    <div className="text-sm tabular-nums text-[hsl(0_0%_63.9%)]">{zonedTimeStr(r.timestamp)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <TeamTasks storeId={storeId} />

      {/* Equipe hoje */}
      <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-400" />
            <div className="font-display font-semibold">Equipe hoje</div>
          </div>
          <Link to="/historico" className="text-xs text-indigo-400 hover:underline">ver histórico</Link>
        </div>
        {team.length === 0 ? (
          <div className="text-sm text-[hsl(0_0%_63.9%)]">Nenhum funcionário ativo nesta loja.</div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-2">
            {team
              .slice()
              .sort((a, b) => ORDER[a.key] - ORDER[b.key] || (a.emp.full_name || "").localeCompare(b.emp.full_name || "", "pt-BR"))
              .slice(0, 12)
              .map((t) => (
                <div key={t.emp.id} className="flex items-center gap-3 rounded-xl border border-[hsl(0_0%_14.9%)] px-3 py-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500/20 to-violet-500/10 flex items-center justify-center text-[11px] font-semibold text-indigo-300 shrink-0">
                    {(t.emp.full_name || "?").slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm truncate">{t.emp.full_name}</div>
                    <div className="text-[11px] text-[hsl(0_0%_63.9%)] truncate">
                      {t.last ? `${punchMeta(t.last.punch_type).label} às ${zonedTimeStr(t.last.timestamp)}` : t.emp.role || "—"}
                    </div>
                  </div>
                  <span className={`text-[11px] font-medium px-2 py-1 rounded-lg shrink-0 ${STATUS[t.key].chip}`}>
                    {STATUS[t.key].label}
                  </span>
                </div>
              ))}
          </div>
        )}
        {team.length > 12 && (
          <div className="text-xs text-[hsl(0_0%_63.9%)] mt-3">
            Mostrando 12 de {team.length} funcionários.
          </div>
        )}
      </section>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, sub, accent = "indigo", to }) {
  const accentMap = {
    indigo: "text-indigo-400 bg-indigo-500/10",
    emerald: "text-emerald-400 bg-emerald-500/10",
    amber: "text-amber-400 bg-amber-500/10",
    rose: "text-rose-400 bg-rose-500/10",
  };
  const body = (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-4 h-full hover:border-[hsl(0_0%_22%)] transition-colors">
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-[10px] font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">{label}</span>
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${accentMap[accent]}`}>
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>
      <div className="text-2xl font-display font-semibold tracking-tight tabular-nums">{value}</div>
      {sub && <div className="text-[11px] text-[hsl(0_0%_63.9%)] mt-1">{sub}</div>}
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}