import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Users, Clock, FileCheck, Loader2, UserX } from "lucide-react";
import { computeEmployeeDays, periodRange } from "@/lib/hourBankCalc";
import { loadPunchesInRange } from "@/lib/loadPunches";
import { zonedTodayStr } from "@/lib/timezone";
import BonusEligibilityPanel from "@/components/BonusEligibilityPanel";
import ManagerPendingAdjustments from "@/components/ManagerPendingAdjustments";
import OvertimeBySector from "@/components/manager/OvertimeBySector";
import AbsenteeismRanking from "@/components/manager/AbsenteeismRanking";

function fmtDuration(min) {
  if (!min || min <= 0) return "00:00";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export default function ManagerPanel() {
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [pending, setPending] = useState([]);
  const [stores, setStores] = useState([]);
  const [punches, setPunches] = useState([]);
  const [absences, setAbsences] = useState([]);
  const [vacations, setVacations] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [actingIds, setActingIds] = useState([]);

  // As horas extras do painel usam o MESMO motor do Banco de Horas, apuradas
  // no mês corrente — escala da loja, feriados, férias, atestados, ajustes de
  // dia e compensações incluídos. Sem isso o número divergia do extrato.
  const range = useMemo(() => periodRange("month", zonedTodayStr().slice(0, 7)), []);

  async function load() {
    setLoading(true);
    try {
      const [emps, adj, sts, recs, abs, vac, dayAdj, hol, wsc] = await Promise.all([
        base44.entities.Employee.list("-created_date", 500),
        base44.entities.AdjustmentRequest.filter({ status: "pending" }),
        base44.entities.Store.list("name"),
        loadPunchesInRange(range.start, range.end),
        base44.entities.Absence.list("-created_date", 1000).catch(() => []),
        base44.entities.Vacation.list("-created_date", 1000).catch(() => []),
        base44.entities.DayAdjustment.list("-created_date", 2000).catch(() => []),
        base44.entities.Holiday.list("date", 1000).catch(() => []),
        base44.entities.WorkSchedule.list("-created_date", 3000).catch(() => []),
      ]);
      setEmployees(emps);
      setPending(adj);
      setStores(sts);
      setPunches(recs);
      setAbsences(abs);
      setVacations(vac);
      setAdjustments(dayAdj);
      setHolidays(hol);
      setSchedules(wsc);
    } catch (err) {
      toast({
        title: "Não foi possível carregar o painel",
        description: err?.message || "Verifique a conexão e tente novamente.",
        variant: "destructive",
      });
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const activeCount = employees.filter((e) => e.status === "active").length;

  // Uma única passada do motor por funcionário: alimenta os cards, o
  // ranking de horas extras por setor e o absenteísmo do mês.
  const results = useMemo(() => {
    return employees
      .filter((e) => e.status !== "terminated")
      .map((emp) => {
        const store = stores.find((s) => s.id === emp.store_id);
        const res = computeEmployeeDays({
          employee: emp, store, punches, absences, vacations, adjustments, holidays,
          schedules: schedules.filter((s) => s.employee_id === emp.id),
          start: range.start, end: range.end, today: new Date(),
        });
        return { emp, store, res };
      });
  }, [employees, stores, punches, absences, vacations, adjustments, holidays, schedules, range]);

  const extraMin = results.reduce((sum, r) => sum + r.res.overtimePayableMin, 0);
  const totalFaltas = results.reduce((sum, r) => sum + r.res.faltas, 0);

  const sectors = useMemo(() => {
    const map = new Map();
    results.forEach(({ emp, res }) => {
      const name = (emp.department || "").trim() || "Sem setor";
      const cur = map.get(name) || { name, min: 0, employees: 0 };
      cur.min += res.overtimePayableMin;
      cur.employees += 1;
      map.set(name, cur);
    });
    return [...map.values()].filter((s) => s.min > 0).sort((a, b) => b.min - a.min);
  }, [results]);

  const absenteeism = useMemo(() => {
    return results
      .filter((r) => r.res.faltas > 0)
      .sort((a, b) => b.res.faltas - a.res.faltas)
      .slice(0, 6)
      .map((r) => ({
        id: r.emp.id,
        name: r.emp.full_name,
        store: r.store?.name || r.emp.store_name || "—",
        faltas: r.res.faltas,
        justificados: r.res.justificados,
      }));
  }, [results]);

  async function act(ids, status) {
    const list = Array.isArray(ids) ? ids : [ids];
    if (list.length === 0) return;
    setActingIds(list);
    const notes = status === "approved" ? "Aprovado no painel" : "Rejeitado no painel";
    try {
      await Promise.all(
        list.map((id) => base44.entities.AdjustmentRequest.update(id, { status, manager_notes: notes }))
      );
      setPending((prev) => prev.filter((r) => !list.includes(r.id)));
    } catch (err) {
      toast({
        title: list.length > 1
          ? "Não foi possível atualizar todas as solicitações"
          : "Não foi possível atualizar a solicitação",
        description: err?.message || "Verifique suas permissões nesta loja.",
        variant: "destructive",
      });
      load();
    }
    setActingIds([]);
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
          Métricas do mês para decidir rápido: custo de hora extra por setor, absenteísmo e ajustes pendentes.
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={Users} label="Funcionários ativos" value={activeCount} accent="indigo" />
        <StatCard
          icon={Clock}
          label="Horas extras a pagar (mês)"
          value={fmtDuration(extraMin)}
          hint={extraMin > 0 ? "Após escala, feriados e compensações" : undefined}
          accent="amber"
        />
        <StatCard icon={UserX} label="Faltas no mês" value={totalFaltas} hint="sem justificativa" accent="rose" />
        <StatCard icon={FileCheck} label="Ajustes pendentes" value={pending.length} accent="rose" />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <OvertimeBySector sectors={sectors} />
        <AbsenteeismRanking rows={absenteeism} />
      </div>

      {/* Bônus quinzenal — visível apenas para lojas com o recurso ativo */}
      <BonusEligibilityPanel />

      <ManagerPendingAdjustments
        pending={pending}
        stores={stores}
        actingIds={actingIds}
        onAct={act}
      />
    </div>
  );
}

const ACCENT = {
  indigo: "bg-indigo-500/15 text-indigo-400",
  amber: "bg-amber-500/15 text-amber-400",
  rose: "bg-rose-500/15 text-rose-400",
};

function StatCard({ icon: Icon, label, value, hint, accent }) {
  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${ACCENT[accent]}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="text-2xl font-display font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">{label}</div>
      {hint && <div className="text-[10px] text-[hsl(0_0%_45%)] mt-1">{hint}</div>}
    </div>
  );
}