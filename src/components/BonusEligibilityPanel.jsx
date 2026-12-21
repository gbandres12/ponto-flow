import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Gift, Loader2, Building2, CheckCircle2, XCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { computeEmployeeDays } from "@/lib/hourBankCalc";
import { computeFortnightBonus } from "@/lib/nightCompensation";
import { lastDayOfMonthStr, zonedTodayStr } from "@/lib/timezone";

function shiftMonth(m, delta) {
  const [y, mm] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mm - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(m) {
  const [y, mm] = m.split("-").map(Number);
  const names = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  return `${names[mm - 1]} de ${y}`;
}

export default function BonusEligibilityPanel() {
  const today = zonedTodayStr();
  const [loading, setLoading] = useState(true);
  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [half, setHalf] = useState(Number(today.slice(8, 10)) <= 15 ? 0 : 1);
  const [rows, setRows] = useState([]);

  const eligibleStores = stores.filter((s) => s.fortnight_bonus_enabled);
  const store = stores.find((s) => s.id === selectedStoreId) || null;

  useEffect(() => {
    (async () => {
      try {
        const sts = await base44.entities.Store.list("name");
        setStores(sts);
        const first = sts.find((s) => s.fortnight_bonus_enabled);
        if (first) setSelectedStoreId((prev) => prev || first.id);
      } catch {}
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (!store?.fortnight_bonus_enabled) { setRows([]); return; }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [emps, punches, absences, dayAdj, holidays, allSch] = await Promise.all([
          base44.entities.Employee.list("-created_date", 500),
          base44.entities.PunchRecord.list("-timestamp", 2000),
          base44.entities.Absence.list("-created_date", 500),
          base44.entities.DayAdjustment.list("-created_date", 500),
          base44.entities.Holiday.list("date", 200),
          base44.entities.WorkSchedule.list("-created_date", 3000).catch(() => []),
        ]);
        if (cancelled) return;
        const [y, m] = month.split("-").map(Number);
        const start = `${month}-01`;
        const end = lastDayOfMonthStr(y, m);
        const employees = emps.filter((e) => e.store_id === store.id && e.status === "active");
        const computed = employees.map((emp) => {
          const res = computeEmployeeDays({
            employee: emp, store, punches, absences,
            vacations: [], adjustments: dayAdj, holidays,
            schedules: allSch.filter((s) => s.employee_id === emp.id),
            start, end, today: new Date(),
          });
          const bonus = computeFortnightBonus(emp, res.days, punches, store, month);
          const f = bonus.fortnights[half] || { eligible: false, amount: 0, disqualifiers: [] };
          return { id: emp.id, name: emp.full_name, role: emp.role, eligible: f.eligible, amount: f.amount, disqualifiers: f.disqualifiers };
        });
        computed.sort((a, b) => (a.eligible === b.eligible ? a.name.localeCompare(b.name) : a.eligible ? -1 : 1));
        setRows(computed);
      } catch {}
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [store?.id, month, half]);

  if (loading && stores.length === 0) {
    return (
      <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
        <Loader2 className="w-4 h-4 animate-spin" /> Carregando bônus quinzenal...
      </div>
    );
  }

  if (eligibleStores.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[hsl(0_0%_14.9%)] p-8 text-center">
        <Gift className="w-9 h-9 mx-auto mb-2 text-[hsl(0_0%_45%)]" />
        <p className="text-sm text-[hsl(0_0%_63.9%)]">O bônus quinzenal não está ativo em nenhuma das suas lojas.</p>
        <Link to="/jornada" className="inline-flex items-center gap-1.5 mt-3 text-sm text-indigo-300 hover:text-indigo-200">
          Ativar na Jornada Semanal →
        </Link>
      </div>
    );
  }

  const eligibleCount = rows.filter((r) => r.eligible).length;

  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-b border-amber-500/20">
        <div className="flex items-center gap-2 min-w-0">
          <Gift className="w-4 h-4 text-amber-400 shrink-0" />
          <h2 className="text-base font-display font-semibold text-amber-300 shrink-0">Bônus quinzenal</h2>
          <span className="text-xs text-[hsl(0_0%_63.9%)] truncate">sem faltas e sem atraso acima de 15 min</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={selectedStoreId}
            onChange={(e) => setSelectedStoreId(e.target.value)}
            className="px-2.5 py-2 rounded-lg bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-xs focus:outline-none focus:border-amber-500/50 min-h-[40px] max-w-[200px]"
          >
            {eligibleStores.map((s) => (
              <option key={s.id} value={s.id}>{s.code ? `${s.code} — ` : ""}{s.name}</option>
            ))}
          </select>
          <div className="flex items-center rounded-lg bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)]">
            <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className="p-2 text-[hsl(0_0%_63.9%)] hover:text-white transition-colors">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs px-1 whitespace-nowrap">{monthLabel(month)}</span>
            <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} className="p-2 text-[hsl(0_0%_63.9%)] hover:text-white transition-colors">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex rounded-lg bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] p-0.5">
            {["1ª quinzena", "2ª quinzena"].map((label, i) => (
              <button
                key={label}
                type="button"
                onClick={() => setHalf(i)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${half === i ? "bg-amber-500/20 text-amber-300" : "text-[hsl(0_0%_63.9%)] hover:text-white"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="px-4 py-2 border-b border-amber-500/20 text-xs text-[hsl(0_0%_63.9%)] flex items-center gap-4">
        <span>{eligibleCount} de {rows.length} elegíveis</span>
        <span>Valor por quinzena: R$ {Number(store?.fortnight_bonus_amount) || 100}</span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-[hsl(0_0%_63.9%)]">
          <Loader2 className="w-4 h-4 animate-spin" /> Calculando elegibilidade...
        </div>
      ) : rows.length === 0 ? (
        <div className="py-10 text-center text-sm text-[hsl(0_0%_63.9%)]">Nenhum funcionário ativo nesta loja.</div>
      ) : (
        <div className="divide-y divide-amber-500/10">
          {rows.map((r) => (
            <div key={r.id} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium truncate">{r.name}</span>
                  {r.role && <span className="text-[10px] uppercase tracking-wider text-[hsl(0_0%_45%)] truncate">{r.role}</span>}
                </div>
                {r.eligible ? (
                  <p className="text-xs text-emerald-400 mt-1">Sem faltas e sem atraso acima de 15 min até agora.</p>
                ) : (
                  <ul className="mt-1 space-y-0.5">
                    {r.disqualifiers.map((d, i) => (
                      <li key={i} className="text-xs text-rose-400">{d}</li>
                    ))}
                  </ul>
                )}
              </div>
              {r.eligible ? (
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-medium shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Elegível · R$ {r.amount}
                </span>
              ) : (
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-400 text-xs font-medium shrink-0">
                  <XCircle className="w-3.5 h-3.5" /> Não elegível
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}