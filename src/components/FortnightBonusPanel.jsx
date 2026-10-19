import React, { useEffect, useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { Gift, Check, X, Loader2, ChevronDown, ChevronUp, Calendar } from "lucide-react";
import { computeEmployeeDays } from "@/lib/hourBankCalc";
import { lateMinutesForDay } from "@/lib/nightCompensation";
import { resolveStoreTz, zonedTodayStr, lastDayOfMonthStr } from "@/lib/timezone";

function fmtMoney(v) {
  return (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function fmtDate(d) {
  return d.slice(5).replace("-", "/");
}

const DAY_STATUS_LABEL = {
  trabalhado: "Trabalhado",
  ajustado: "Ajustado",
  falta: "Falta",
  folga: "Folga",
  feriado: "Feriado",
  ferias: "Férias",
  em_andamento: "Em andamento",
};

// Gera as últimas 6 quinzenas para o seletor (3 meses × 2).
function fortnightOptions() {
  const today = zonedTodayStr();
  const [y, m, d] = today.split("-").map(Number);
  const opts = [];
  let cy = y, cm = m;
  for (let i = 0; i < 3; i++) {
    if (i > 0 || d > 15) {
      opts.push({
        start: `${cy}-${String(cm).padStart(2, "0")}-16`,
        end: lastDayOfMonthStr(cy, cm),
        label: `2ª quinzena — ${String(cm).padStart(2, "0")}/${cy}`,
        isCurrent: i === 0 && d > 15,
      });
    }
    opts.push({
      start: `${cy}-${String(cm).padStart(2, "0")}-01`,
      end: `${cy}-${String(cm).padStart(2, "0")}-15`,
      label: `1ª quinzena — ${String(cm).padStart(2, "0")}/${cy}`,
      isCurrent: i === 0 && d <= 15,
    });
    cm--;
    if (cm < 1) { cm = 12; cy--; }
  }
  return opts;
}

export default function FortnightBonusPanel({ stores }) {
  const options = useMemo(() => fortnightOptions(), []);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ employees: [], punches: [], absences: [], vacations: [], dayAdjustments: [], holidays: [] });
  const [expandedStore, setExpandedStore] = useState(null);
  const [expandedEmp, setExpandedEmp] = useState(null);

  const bonusStores = useMemo(() => stores.filter((s) => s.fortnight_bonus_enabled), [stores]);
  const fn = options[selectedIdx];

  useEffect(() => {
    if (bonusStores.length === 0) { setLoading(false); return; }
    (async () => {
      setLoading(true);
      try {
        const storeIds = bonusStores.map((s) => s.id);
        const [emps, pchs, abs, vacs, adjs, hols] = await Promise.all([
          base44.entities.Employee.filter({ store_id: { $in: storeIds } }, { sort: "full_name", limit: 500 }),
          base44.entities.PunchRecord.filter({ work_date: { $gte: fn.start, $lte: fn.end } }, { sort: "timestamp", limit: 3000 }),
          base44.entities.Absence.filter({ date: { $gte: fn.start, $lte: fn.end } }, { limit: 500 }),
          base44.entities.Vacation.filter({ start_date: { $lte: fn.end }, end_date: { $gte: fn.start } }, { limit: 200 }),
          base44.entities.DayAdjustment.filter({ date: { $gte: fn.start, $lte: fn.end } }, { limit: 500 }),
          base44.entities.Holiday.list("date", 200),
        ]);
        setData({
          employees: emps.items || emps,
          punches: pchs.items || pchs,
          absences: abs.items || abs,
          vacations: vacs.items || vacs,
          dayAdjustments: adjs.items || adjs,
          holidays: hols,
        });
      } catch {}
      setLoading(false);
    })();
  }, [bonusStores.length, fn.start, fn.end, selectedIdx]);

  const storeResults = useMemo(() => {
    if (!bonusStores.length) return [];
    return bonusStores.map((store) => {
      const storeEmps = data.employees.filter((e) => e.store_id === store.id);
      const empResults = storeEmps.map((emp) => {
        const empPunches = data.punches.filter((p) => p.employee_id === emp.id);
        const res = computeEmployeeDays({
          employee: emp,
          store,
          punches: empPunches,
          absences: data.absences,
          vacations: data.vacations,
          adjustments: data.dayAdjustments,
          holidays: data.holidays,
          start: fn.start,
          end: fn.end,
          today: new Date(),
        });
        const tz = resolveStoreTz(store);
        const dayDetails = res.days.map((d) => {
          const dayPunches = empPunches.filter((p) => (p.work_date || (p.timestamp || "").slice(0, 10)) === d.date);
          const isWorked = d.status === "trabalhado" || d.status === "ajustado";
          const late = isWorked ? lateMinutesForDay(dayPunches, store, d.date, tz) : 0;
          return {
            date: d.date,
            status: d.status,
            late,
            disqualified: d.status === "falta" || late > 15,
          };
        });
        const faltasCount = dayDetails.filter((d) => d.status === "falta").length;
        const lateDaysCount = dayDetails.filter((d) => d.late > 15).length;
        const eligible = faltasCount === 0 && lateDaysCount === 0;
        const amount = eligible ? (Number(store.fortnight_bonus_amount) || 100) : 0;
        return { employee: emp, eligible, amount, faltasCount, lateDaysCount, dayDetails };
      });
      return {
        store,
        employees: empResults,
        eligibleCount: empResults.filter((r) => r.eligible).length,
        totalCount: empResults.length,
      };
    });
  }, [bonusStores, data, fn]);

  if (bonusStores.length === 0) return null;

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Gift className="w-4 h-4 text-amber-400" />
          <h2 className="text-base font-display font-semibold">Bônus quinzenal — elegibilidade</h2>
        </div>
        <div className="flex items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-[hsl(0_0%_45%)]" />
          <select
            value={selectedIdx}
            onChange={(e) => setSelectedIdx(Number(e.target.value))}
            className="px-3 py-2 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-amber-500 min-h-[40px]"
          >
            {options.map((o, i) => (
              <option key={i} value={i}>{o.label}{o.isCurrent ? " (atual)" : ""}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)] py-8">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando elegibilidade...
        </div>
      ) : (
        <div className="space-y-3">
          {storeResults.map((sr) => (
            <div key={sr.store.id} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] overflow-hidden">
              <button
                onClick={() => setExpandedStore(expandedStore === sr.store.id ? null : sr.store.id)}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 hover:bg-[hsl(0_0%_5%)] transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Gift className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-sm font-medium truncate">{sr.store.name}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400">
                    {sr.eligibleCount}/{sr.totalCount} elegíveis
                  </span>
                  {expandedStore === sr.store.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </div>
              </button>

              {expandedStore === sr.store.id && (
                <div className="divide-y divide-[hsl(0_0%_10%)]">
                  {sr.employees.length === 0 ? (
                    <p className="p-4 text-sm text-[hsl(0_0%_63.9%)]">Nenhum funcionário nesta loja.</p>
                  ) : (
                    sr.employees.map((r) => (
                      <div key={r.employee.id}>
                        <button
                          onClick={() => setExpandedEmp(expandedEmp === r.employee.id ? null : r.employee.id)}
                          className="w-full flex items-center justify-between gap-3 p-4 hover:bg-[hsl(0_0%_5%)] transition-colors text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium truncate">{r.employee.full_name}</span>
                              <span className="text-xs text-[hsl(0_0%_45%)]">{r.employee.role}</span>
                            </div>
                            <div className="flex items-center gap-3 text-xs mt-1.5">
                              {r.faltasCount > 0 && <span className="text-rose-400">{r.faltasCount} falta(s)</span>}
                              {r.lateDaysCount > 0 && <span className="text-amber-400">{r.lateDaysCount} dia(s) com atraso &gt;15min</span>}
                              {r.faltasCount === 0 && r.lateDaysCount === 0 && <span className="text-emerald-400">Sem desqualificadores</span>}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className={`text-sm font-medium ${r.eligible ? "text-emerald-400" : "text-[hsl(0_0%_45%)]"}`}>
                              {r.eligible ? fmtMoney(r.amount) : "—"}
                            </span>
                            <span className={`w-7 h-7 rounded-full flex items-center justify-center ${r.eligible ? "bg-emerald-500/15 text-emerald-400" : "bg-[hsl(0_0%_14.9%)] text-[hsl(0_0%_45%)]"}`}>
                              {r.eligible ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                            </span>
                          </div>
                        </button>
                        {expandedEmp === r.employee.id && (
                          <div className="px-4 pb-4 pt-1">
                            <div className="rounded-xl bg-[hsl(0_0%_5%)] border border-[hsl(0_0%_10%)] overflow-hidden">
                              <div className="grid grid-cols-[1fr_1fr_auto] gap-2 px-3 py-2 text-[10px] font-medium text-[hsl(0_0%_45%)] uppercase tracking-wider border-b border-[hsl(0_0%_10%)]">
                                <span>Data</span>
                                <span>Status</span>
                                <span className="text-right">Atraso</span>
                              </div>
                              {r.dayDetails.map((d) => (
                                <div key={d.date} className={`grid grid-cols-[1fr_1fr_auto] gap-2 px-3 py-1.5 text-xs ${d.disqualified ? "bg-rose-500/5" : ""}`}>
                                  <span className="tabular-nums text-[hsl(0_0%_63.9%)]">{fmtDate(d.date)}</span>
                                  <span className={d.status === "falta" ? "text-rose-400" : d.status === "trabalhado" || d.status === "ajustado" ? "text-emerald-400" : "text-[hsl(0_0%_45%)]"}>
                                    {DAY_STATUS_LABEL[d.status] || d.status}
                                  </span>
                                  <span className={`text-right tabular-nums ${d.late > 15 ? "text-rose-400" : d.late > 0 ? "text-amber-400" : "text-[hsl(0_0%_45%)]"}`}>
                                    {d.late > 0 ? `${d.late}min` : "—"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}