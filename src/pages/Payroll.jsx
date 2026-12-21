import React, { useEffect, useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Building2, Users, Wallet, Clock } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from "recharts";
import { effectiveSalary } from "@/lib/salaryCalc";
import { fmtHoursHHmm } from "@/lib/hourFormat";
import { computeEmployeeDays, periodRange } from "@/lib/hourBankCalc";
import { zonedTodayStr } from "@/lib/timezone";
import { nightShiftRate } from "@/lib/nightShift";
import { computeDailyPay } from "@/lib/dailyPay";
import { computeFortnightBonus } from "@/lib/nightCompensation";
import DailyPaySection from "@/components/DailyPaySection";

const fmtMoney = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function monthLabel(ym) {
  if (!ym) return "";
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

const ACCENT = {
  indigo: "bg-indigo-500/15 text-indigo-400",
  emerald: "bg-emerald-500/15 text-emerald-400",
  amber: "bg-amber-500/15 text-amber-400",
};

function StatCard({ icon: Icon, label, value, sub, accent }) {
  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${ACCENT[accent]}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="text-2xl font-display font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">{label}</div>
      {sub && <div className="text-[11px] text-[hsl(0_0%_45%)] mt-0.5">{sub}</div>}
    </div>
  );
}

export default function Payroll() {
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [stores, setStores] = useState([]);
  const [punches, setPunches] = useState([]);
  const [absences, setAbsences] = useState([]);
  const [vacations, setVacations] = useState([]);
  const [dayAdjustments, setDayAdjustments] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [month, setMonth] = useState(() => zonedTodayStr().slice(0, 7));

  useEffect(() => {
    (async () => {
      try {
        const [emps, sts, recs, abs, vac, adj, hol, wsc] = await Promise.all([
          base44.entities.Employee.list("-created_date", 500),
          base44.entities.Store.list("name"),
          base44.entities.PunchRecord.list("-timestamp", 2000),
          base44.entities.Absence.list("-created_date", 1000).catch(() => []),
          base44.entities.Vacation.list("-created_date", 1000).catch(() => []),
          base44.entities.DayAdjustment.list("-created_date", 2000).catch(() => []),
          base44.entities.Holiday.list("date", 1000).catch(() => []),
          base44.entities.WorkSchedule.list("-created_date", 3000).catch(() => []),
        ]);
        setEmployees(emps);
        setStores(sts);
        setPunches(recs);
        setAbsences(abs);
        setVacations(vac);
        setDayAdjustments(adj);
        setHolidays(hol);
        setSchedules(wsc);
      } catch {}
      setLoading(false);
    })();
  }, []);

  const range = useMemo(() => periodRange("month", month), [month]);

  const rows = useMemo(() => employees.map((emp) => {
    const store = stores.find((s) => s.id === emp.store_id);
    // Horas extras a pagar = overtime trabalhado líquido da folga de compensação.
    const res = computeEmployeeDays({
      employee: emp, store, punches, absences, vacations, adjustments: dayAdjustments, holidays,
      schedules: schedules.filter((s) => s.employee_id === emp.id),
      start: range.start, end: range.end, today: new Date(),
    });
    const extraMin = res.overtimePayableMin;
    const holidayMin = res.holidayWorkedMin;
    const eff = effectiveSalary(emp.base_salary, emp.additional_percent);
    const overtimeRate = Number(emp.overtime_rate) || 0;
    // Extras do turno noturno (lojas com o recurso ativo, ex.: Borré Beach)
    // são pagos com a taxa especial da loja; enquanto a taxa não for definida,
    // as horas aparecem como pendentes (não entram no custo).
    const nightMin = res.nightOvertimeMin || 0;
    const commonMin = Math.max(0, extraMin - nightMin);
    const nightRate = nightShiftRate(store);
    const nightValue = nightRate ? (nightMin / 60) * nightRate : 0;
    const overtimeValue = (commonMin / 60) * overtimeRate + nightValue;
    const transport = Number(emp.transport_allowance) || 0;
    const meal = Number(emp.meal_allowance) || 0;
    const nightComp = res.nightCompensation || {};
    const fridayPay = nightComp.fridayPayAmount || 0;
    const fridayPending = !!nightComp.fridayPending;
    const fortnightBonus = computeFortnightBonus(emp, res.days, punches, store, month);
    const bonusAmount = fortnightBonus.totalAmount || 0;
    const total = eff + overtimeValue + transport + meal + bonusAmount + fridayPay;
    return {
      id: emp.id, name: emp.full_name, role: emp.role, status: emp.status,
      store_name: store?.name || "—", eff, overtimeHours: extraMin / 60, overtimeValue,
      nightHours: nightMin / 60, nightPending: nightMin > 0 && !nightRate,
      holidayHours: holidayMin / 60, transport, meal, total,
      bonusAmount, fridayPay, fridayPending, bonusDetails: fortnightBonus,
      daily: store?.daily_pay_mode ? computeDailyPay(emp, res.days) : null,
      pay_days: emp.pay_days,
    };
  }), [employees, punches, absences, vacations, dayAdjustments, holidays, schedules, stores, range]);

  const activeRows = rows
    .filter((r) => r.status !== "terminated")
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "pt-BR"));
  const totalPayroll = activeRows.reduce((s, r) => s + r.total, 0);
  const totalOvertimeCost = activeRows.reduce((s, r) => s + r.overtimeValue, 0);
  const totalExtraHours = activeRows.reduce((s, r) => s + r.overtimeHours, 0);

  const byStore = useMemo(() => {
    const map = {};
    activeRows.forEach((r) => {
      const k = r.store_name;
      if (!map[k]) map[k] = { store: k, count: 0, cost: 0, overtime: 0, base: 0 };
      map[k].count++;
      map[k].cost += r.total;
      map[k].overtime += r.overtimeValue;
      map[k].base += r.eff;
    });
    return Object.values(map).sort((a, b) => b.cost - a.cost);
  }, [activeRows]);

  const chartData = byStore.map((s) => ({ name: s.store.length > 12 ? s.store.slice(0, 11) + "…" : s.store, custo: Math.round(s.cost) }));

  if (loading) {
    return <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]"><Loader2 className="w-4 h-4 animate-spin" /> Carregando folha...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Folha & Custos</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Custo da folha por funcionário e por loja — {monthLabel(month)}.</p>
        </div>
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="px-4 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard icon={Wallet} label="Custo total da folha" value={fmtMoney(totalPayroll)} sub={`referente a ${monthLabel(month)}`} accent="indigo" />
        <StatCard icon={Clock} label="Custo de horas extras" value={fmtMoney(totalOvertimeCost)} sub={`${fmtHoursHHmm(totalExtraHours)} extras no mês`} accent="amber" />
        <StatCard icon={Users} label="Funcionários na folha" value={activeRows.length} sub={`${byStore.length} loja(s)`} accent="emerald" />
      </div>

      {chartData.length > 0 && (
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
          <div className="flex items-center gap-2 mb-4">
            <Building2 className="w-4 h-4 text-indigo-400" />
            <h2 className="text-base font-display font-semibold">Custo por loja</h2>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(0 0% 14.9%)" />
              <XAxis dataKey="name" stroke="hsl(0 0% 63.9%)" fontSize={11} />
              <YAxis stroke="hsl(0 0% 63.9%)" fontSize={11} tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(v) => fmtMoney(v)} contentStyle={{ background: "hsl(0 0% 7%)", border: "1px solid hsl(0 0% 14.9%)", borderRadius: 12, color: "#fff" }} />
              <Bar dataKey="custo" radius={[6, 6, 0, 0]}>
                {chartData.map((_, i) => <Cell key={i} fill={`hsl(${220 + i * 25} 70% 55%)`} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="space-y-4">
        <h2 className="text-base font-display font-semibold flex items-center gap-2"><Building2 className="w-4 h-4 text-indigo-400" /> Resumo por loja</h2>
        {byStore.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[hsl(0_0%_14.9%)] p-10 text-center text-sm text-[hsl(0_0%_63.9%)]">Sem dados de folha.</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {byStore.map((s) => (
              <div key={s.store} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{s.store}</div>
                    <div className="text-xs text-[hsl(0_0%_63.9%)]">{s.count} funcionário(s)</div>
                  </div>
                  <div className="text-lg font-display font-semibold tabular-nums">{fmtMoney(s.cost)}</div>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between"><span className="text-[hsl(0_0%_63.9%)]">Salários efetivos</span><span className="tabular-nums">{fmtMoney(s.base)}</span></div>
                  <div className="flex justify-between"><span className="text-[hsl(0_0%_63.9%)]">Horas extras</span><span className="tabular-nums text-amber-400">{fmtMoney(s.overtime)}</span></div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <DailyPaySection rows={activeRows.filter((r) => r.daily)} />

      <div>
        <h2 className="text-base font-display font-semibold mb-3">Detalhamento por funcionário</h2>
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[hsl(0_0%_14.9%)] text-left text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider">
                <th className="p-3 font-medium">Funcionário</th>
                <th className="p-3 font-medium">Loja</th>
                <th className="p-3 font-medium text-right">Salário efetivo</th>
                <th className="p-3 font-medium text-right">Horas extras</th>
                <th className="p-3 font-medium text-right">Turno noturno</th>
                <th className="p-3 font-medium text-right">Feriado (à parte)</th>
                <th className="p-3 font-medium text-right">Benefícios</th>
                <th className="p-3 font-medium text-right">Bônus quinzena</th>
                <th className="p-3 font-medium text-right">Comp. noturno</th>
                <th className="p-3 font-medium text-right">Custo total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[hsl(0_0%_10%)]">
              {activeRows.map((r) => (
                <tr key={r.id} className="hover:bg-[hsl(0_0%_10%)]">
                  <td className="p-3">
                    <div className="font-medium">{r.name}</div>
                    <div className="text-[11px] text-[hsl(0_0%_63.9%)]">{r.role || "—"}</div>
                  </td>
                  <td className="p-3 text-[hsl(0_0%_80%)]">{r.store_name}</td>
                  <td className="p-3 text-right tabular-nums">{fmtMoney(r.eff)}</td>
                  <td className="p-3 text-right tabular-nums">
                    <div className="text-amber-400">{fmtMoney(r.overtimeValue)}</div>
                    <div className="text-[11px] text-[hsl(0_0%_45%)]">{fmtHoursHHmm(r.overtimeHours)}</div>
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {r.nightHours > 0 ? (
                      <>
                        <div className="text-indigo-300">{fmtHoursHHmm(r.nightHours)}</div>
                        {r.nightPending && <div className="text-[11px] text-amber-400">taxa a definir</div>}
                      </>
                    ) : "—"}
                  </td>
                  <td className="p-3 text-right tabular-nums text-violet-400">{r.holidayHours > 0 ? fmtHoursHHmm(r.holidayHours) : "—"}</td>
                  <td className="p-3 text-right tabular-nums">{fmtMoney(r.transport + r.meal)}</td>
                  <td className="p-3 text-right tabular-nums">
                    {r.bonusAmount > 0 ? <span className="text-amber-400">{fmtMoney(r.bonusAmount)}</span> : <span className="text-[hsl(0_0%_45%)]">—</span>}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {r.fridayPay > 0 ? <span className="text-violet-400">{fmtMoney(r.fridayPay)}</span>
                      : r.fridayPending ? <span className="text-[11px] text-amber-400">taxa a definir</span>
                      : <span className="text-[hsl(0_0%_45%)]">—</span>}
                  </td>
                  <td className="p-3 text-right tabular-nums font-medium">{fmtMoney(r.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)]">
                <td className="p-3 font-semibold" colSpan={9}>Total da folha</td>
                <td className="p-3 text-right tabular-nums font-display font-semibold">{fmtMoney(totalPayroll)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}