import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { computeEmployeeDays, periodRange } from "@/lib/hourBankCalc";
import { fmtHoursHHmm } from "@/lib/hourFormat";
import { zonedTodayStr } from "@/lib/timezone";
import {
  BarChart3, Clock, UserX, FileCheck, Building2, Loader2, Store as StoreIcon, ChevronDown, ChevronRight, TrendingUp,
  FileText, Plane,
} from "lucide-react";

const ABSENT_LABEL = {
  falta: "Falta",
  justificado: "Falta justificada",
  atestado: "Atestado",
  ferias: "Férias",
};
const ABSENT_COLOR = {
  falta: "text-rose-400",
  justificado: "text-sky-400",
  atestado: "text-amber-400",
  ferias: "text-indigo-400",
};
const ABSENT_ICON = {
  falta: UserX,
  justificado: FileCheck,
  atestado: FileText,
  ferias: Plane,
};
function fmtDay(dateStr) {
  return new Date(dateStr + "T00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", weekday: "short" });
}

// Resumo compacto de status por funcionário (contagem de dias no mês).
const STATUS_SUMMARY = [
  { key: "trabalhado", label: "Trab.", color: "bg-emerald-500/15 text-emerald-400" },
  { key: "falta", label: "Falta", color: "bg-rose-500/15 text-rose-400" },
  { key: "folga", label: "Folga", color: "bg-slate-500/15 text-slate-300" },
  { key: "ferias", label: "Férias", color: "bg-indigo-500/15 text-indigo-400" },
  { key: "atestado", label: "Atest.", color: "bg-amber-500/15 text-amber-400" },
  { key: "justificado", label: "Justif.", color: "bg-sky-500/15 text-sky-400" },
  { key: "em_andamento", label: "Andam.", color: "bg-cyan-500/15 text-cyan-300" },
  { key: "feriado", label: "Feriado", color: "bg-violet-500/15 text-violet-400" },
];
function statusCounts(days) {
  const c = { trabalhado: 0, falta: 0, folga: 0, ferias: 0, atestado: 0, justificado: 0, em_andamento: 0, feriado: 0 };
  days.forEach((d) => {
    if (d.status === "trabalhado" || d.status === "ajustado") c.trabalhado++;
    else if (d.status === "folga" || d.status === "folga_debitada") c.folga++;
    else if (c[d.status] !== undefined) c[d.status]++;
  });
  return c;
}

function monthStr() {
  return zonedTodayStr().slice(0, 7);
}
function monthLabel(ym) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}
function fmtHours(h) {
  return fmtHoursHHmm(h || 0);
}

export default function Indicators() {
  const { user } = useAuth();
  const canView = user?.role === "admin" || user?.data?.account_type === "manager";

  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [stores, setStores] = useState([]);
  const [punches, setPunches] = useState([]);
  const [absences, setAbsences] = useState([]);
  const [vacations, setVacations] = useState([]);
  const [dayAdjustments, setDayAdjustments] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [pendingAdj, setPendingAdj] = useState([]);
  const [month, setMonth] = useState(monthStr());
  const [openStore, setOpenStore] = useState(null);
  const [openEmp, setOpenEmp] = useState(null);

  useEffect(() => {
    if (!canView) { setLoading(false); return; }
    (async () => {
      try {
        const [emps, sts, recs, abs, vac, dayAdj, pend, hol, wsc] = await Promise.all([
          base44.entities.Employee.list("-created_date", 500),
          base44.entities.Store.list("name"),
          base44.entities.PunchRecord.list("-timestamp", 3000),
          base44.entities.Absence.list("-created_date", 1000).catch(() => []),
          base44.entities.Vacation.list("-created_date", 1000).catch(() => []),
          base44.entities.DayAdjustment.list("-created_date", 2000).catch(() => []),
          base44.entities.AdjustmentRequest.filter({ status: "pending" }).catch(() => []),
          base44.entities.Holiday.list("date", 1000).catch(() => []),
          base44.entities.WorkSchedule.list("-created_date", 3000).catch(() => []),
        ]);
        setEmployees(emps);
        setStores(sts);
        setPunches(recs);
        setAbsences(abs);
        setVacations(vac);
        setDayAdjustments(dayAdj);
        setPendingAdj(pend);
        setHolidays(hol);
        setSchedules(wsc);
      } catch {}
      setLoading(false);
    })();
  }, [canView]);

  const range = useMemo(() => periodRange("month", month), [month]);
  const today = new Date();

  // Agrega por loja
  const storeStats = useMemo(() => {
    return stores.map((store) => {
      const storeEmps = employees.filter((e) => e.store_id === store.id && e.status !== "terminated");
      let overtime = 0;
      let faltas = 0;
      const perEmp = [];
      storeEmps.forEach((emp) => {
        const res = computeEmployeeDays({
          employee: emp, store, punches, absences, vacations,
          adjustments: dayAdjustments, holidays,
          schedules: schedules.filter((s) => s.employee_id === emp.id),
          start: range.start, end: range.end, today,
        });
        // Horas extras a pagar = overtime trabalhado líquido da folga de compensação.
        const empOvertime = res.overtimePayableMin / 60;
        overtime += empOvertime;
        faltas += res.faltas;
        // Dias de ausência no período (falta + justificadas) para detalhamento.
        const absentDays = res.days
          .filter((d) => ["falta", "justificado", "atestado", "ferias"].includes(d.status))
          .map((d) => ({ date: d.date, status: d.status, note: d.note || "" }))
          .sort((a, b) => a.date.localeCompare(b.date));
        const counts = statusCounts(res.days);
        // Lista funcionários com qualquer dia no mês (registro de ponto ou ajuste).
        if (res.days.length > 0) {
          perEmp.push({ id: emp.id, name: emp.full_name, overtime: empOvertime, faltas: res.faltas, absentDays, counts });
        }
      });
      const pending = pendingAdj.filter((r) => r.store_id === store.id);
      perEmp.sort((a, b) => b.faltas - a.faltas || b.overtime - a.overtime);
      return { store, overtime, faltas, pending: pending.length, pendingItems: pending, perEmp };
    }).filter((s) => s.storeEmpsCount !== 0 || true); // mantém todas com dados
  }, [stores, employees, punches, absences, vacations, dayAdjustments, holidays, schedules, pendingAdj, range, today]);

  const totals = useMemo(() => ({
    overtime: storeStats.reduce((s, x) => s + x.overtime, 0),
    faltas: storeStats.reduce((s, x) => s + x.faltas, 0),
    pending: storeStats.reduce((s, x) => s + x.pending, 0),
  }), [storeStats]);

  if (!canView) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-indigo-400" /> Indicadores
          </h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Horas extras, faltas não justificadas e pendências de ajuste por loja.</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500"
          />
          <span className="text-xs text-[hsl(0_0%_63.9%)]">{monthLabel(month)}</span>
        </div>
      </div>

      {/* Totais consolidados */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <TotalCard icon={TrendingUp} label="Horas extras (mês)" value={fmtHours(totals.overtime)} accent="amber" />
        <TotalCard icon={UserX} label="Faltas não justificadas" value={totals.faltas} accent="rose" />
        <TotalCard icon={FileCheck} label="Pendências de ajuste" value={totals.pending} accent="indigo" />
      </div>

      {/* Por loja */}
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]"><Loader2 className="w-4 h-4 animate-spin" /> Carregando indicadores...</div>
      ) : storeStats.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[hsl(0_0%_14.9%)] p-10 text-center text-sm text-[hsl(0_0%_63.9%)]">Nenhuma loja disponível.</div>
      ) : (
        <div className="space-y-3">
          {storeStats.map((s) => {
            const isOpen = openStore === s.store.id;
            const hasDetail = s.perEmp.length > 0 || s.pendingItems.length > 0;
            return (
              <div key={s.store.id} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] overflow-hidden">
                <button
                  onClick={() => setOpenStore(isOpen ? null : s.store.id)}
                  className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-[hsl(0_0%_10%)] transition-colors text-left"
                >
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4 text-indigo-400" />
                  </div>
                  <span className="text-sm font-medium truncate flex-1">{s.store.name}</span>
                  <MetricBadge icon={Clock} value={fmtHours(s.overtime)} color="text-amber-400" />
                  <MetricBadge icon={UserX} value={s.faltas} color="text-rose-400" />
                  <MetricBadge icon={FileCheck} value={s.pending} color="text-indigo-400" />
                  {hasDetail && (isOpen ? <ChevronDown className="w-4 h-4 text-[hsl(0_0%_63.9%)]" /> : <ChevronRight className="w-4 h-4 text-[hsl(0_0%_63.9%)]" />)}
                </button>

                {isOpen && hasDetail && (
                  <div className="border-t border-[hsl(0_0%_10%)] divide-y divide-[hsl(0_0%_10%)]">
                    {s.perEmp.map((e) => {
                      const hasDays = e.absentDays && e.absentDays.length > 0;
                      const empOpen = openEmp === `${s.store.id}:${e.id}`;
                      return (
                        <div key={e.id}>
                          <div
                            className={`flex items-center gap-3 px-4 py-2.5 text-xs ${hasDays ? "cursor-pointer hover:bg-[hsl(0_0%_10%)]" : ""}`}
                            onClick={hasDays ? () => setOpenEmp(empOpen ? null : `${s.store.id}:${e.id}`) : undefined}
                          >
                            <div className="w-6 h-6 rounded-full bg-[hsl(0_0%_10%)] flex items-center justify-center text-[10px] font-semibold shrink-0">
                              {(e.name || "?").slice(0, 2).toUpperCase()}
                            </div>
                            <span className="truncate text-[hsl(0_0%_80%)] w-32 sm:w-40 shrink-0">{e.name}</span>
                            <div className="flex items-center gap-1 flex-wrap flex-1">
                              {STATUS_SUMMARY.map((st) => {
                                const n = e.counts?.[st.key] || 0;
                                if (!n) return null;
                                return (
                                  <span key={st.key} className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium tabular-nums ${st.color}`}>
                                    {n} {st.label}
                                  </span>
                                );
                              })}
                              {e.overtime > 0 && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium tabular-nums bg-amber-500/15 text-amber-400">
                                  +{fmtHours(e.overtime)} extra
                                </span>
                              )}
                            </div>
                            {hasDays && (empOpen
                              ? <ChevronDown className="w-3.5 h-3.5 text-[hsl(0_0%_63.9%)]" />
                              : <ChevronRight className="w-3.5 h-3.5 text-[hsl(0_0%_63.9%)]" />)}
                          </div>
                          {empOpen && hasDays && (
                            <div className="pl-10 pr-4 pb-2 space-y-1">
                              {e.absentDays.map((d) => {
                                const AIcon = ABSENT_ICON[d.status] || FileText;
                                return (
                                  <div key={d.date} className="flex items-center gap-2 rounded-lg bg-[hsl(0_0%_5%)] border border-[hsl(0_0%_14.9%)] px-3 py-1.5">
                                    <AIcon className={`w-3.5 h-3.5 shrink-0 ${ABSENT_COLOR[d.status]}`} />
                                    <span className="tabular-nums text-[hsl(0_0%_63.9%)] w-24 shrink-0">{fmtDay(d.date)}</span>
                                    <span className={`text-[11px] font-medium shrink-0 ${ABSENT_COLOR[d.status]}`}>{ABSENT_LABEL[d.status]}</span>
                                    <span className="text-[11px] text-[hsl(0_0%_63.9%)] flex-1 truncate">{d.note || "—"}</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {s.pendingItems.map((r) => (
                      <div key={r.id} className="flex items-center gap-2 px-4 py-2.5 text-xs">
                        <FileCheck className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span className="flex-1 truncate text-[hsl(0_0%_80%)]">{r.employee_name || "Funcionário"}</span>
                        <span className="text-[hsl(0_0%_63.9%)] truncate max-w-[180px]">{r.reason || "Ajuste pendente"}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!loading && storeStats.length > 0 && totals.overtime === 0 && totals.faltas === 0 && totals.pending === 0 && (
        <div className="text-center text-xs text-[hsl(0_0%_45%)]">Nenhum indicador pendente para {monthLabel(month)}.</div>
      )}
    </div>
  );
}

const ACCENT = {
  amber: "bg-amber-500/15 text-amber-400",
  rose: "bg-rose-500/15 text-rose-400",
  indigo: "bg-indigo-500/15 text-indigo-400",
};
function TotalCard({ icon: Icon, label, value, accent }) {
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
function MetricBadge({ icon: Icon, value, color }) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium tabular-nums shrink-0 ${color}`}>
      <Icon className="w-3.5 h-3.5" /> {value}
    </span>
  );
}