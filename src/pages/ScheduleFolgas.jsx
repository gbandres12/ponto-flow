import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { ChevronLeft, ChevronRight, Loader2, Printer } from "lucide-react";
import { employeeExpectedMinutesForDay } from "@/lib/hourBankCalc";
import { addDaysStr, dowOfDateStr, lastDayOfMonthStr, zonedTodayStr } from "@/lib/timezone";
import { MONTHS_PT } from "@/lib/scheduleReminder";

const DOW_LABELS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

// Segunda-feira da semana que contém a data.
function mondayOf(dateStr) {
  return addDaysStr(dateStr, -((dowOfDateStr(dateStr) + 6) % 7));
}

function fmtDayMonth(dateStr) {
  return `${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}`;
}

// Folha mensal de folgas — uma linha por semana, uma coluna por dia.
// Cada célula lista quem está de folga naquele dia. Feita para imprimir
// (A4 paisagem) e pendurar na loja.
export default function ScheduleFolgas() {
  const [params, setParams] = useSearchParams();
  const [stores, setStores] = useState([]);
  const [storeId, setStoreId] = useState(params.get("store") || "");
  const [month, setMonth] = useState(params.get("month") || zonedTodayStr().slice(0, 7));
  const [employees, setEmployees] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState("month"); // "month" = mês inteiro · "week" = informe semanal
  const [weekStart, setWeekStart] = useState(() => mondayOf(zonedTodayStr()));

  useEffect(() => {
    (async () => {
      try {
        const list = await base44.entities.Store.list("name", 500);
        setStores(list);
        setStoreId((cur) => cur || list[0]?.id || "");
      } catch {}
      setLoading(false);
    })();
  }, []);

  // Período da folha: o mês inteiro ou a semana escolhida (informe semanal).
  const period = useMemo(() => {
    if (mode === "week") return { start: weekStart, end: addDaysStr(weekStart, 6) };
    if (!month) return null;
    const [y, m] = month.split("-").map(Number);
    return { start: `${month}-01`, end: lastDayOfMonthStr(y, m) };
  }, [mode, weekStart, month]);

  useEffect(() => {
    if (!storeId || !period) return undefined;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { start, end } = period;
      try {
        const [emps, sch, adj, hol] = await Promise.all([
          base44.entities.Employee.filter({ store_id: storeId, status: "active" }, { limit: 500 }),
          base44.entities.WorkSchedule.filter({ store_id: storeId }, { limit: 1000 }),
          base44.entities.DayAdjustment.filter({ store_id: storeId, date: { $gte: start, $lte: end } }, { limit: 1000 }),
          base44.entities.Holiday.list("date", 1000),
        ]);
        if (cancelled) return;
        setEmployees(emps.items || []);
        setSchedules(sch.items || []);
        setAdjustments((adj.items || []).filter((a) => a.kind === "folga_concedida"));
        setHolidays(hol || []);
      } catch {
        if (!cancelled) {
          setEmployees([]);
          setSchedules([]);
          setAdjustments([]);
        }
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [storeId, period?.start, period?.end]);

  const store = stores.find((s) => s.id === storeId) || null;

  function switchMode(next) {
    if (next === "week") {
      const today = zonedTodayStr();
      const base = month && today.slice(0, 7) === month ? today : month ? `${month}-01` : today;
      setWeekStart(mondayOf(base));
    }
    setMode(next);
  }

  const sheet = useMemo(() => {
    if (!period) return { weeks: [], folgasByDate: {}, total: 0 };
    const cells = [];
    if (mode === "week") {
      // Informe semanal: uma linha com os 7 dias da semana escolhida.
      for (let i = 0; i < 7; i++) cells.push(addDaysStr(period.start, i));
    } else {
      const offset = (dowOfDateStr(period.start) + 6) % 7; // segunda = 0
      for (let i = 0; i < offset; i++) cells.push(null);
      let ds = period.start;
      while (ds <= period.end) {
        cells.push(ds);
        ds = addDaysStr(ds, 1);
      }
      while (cells.length % 7 !== 0) cells.push(null);
    }

    const folgasByDate = {};
    let total = 0;
    const dateList = cells.filter(Boolean);
    employees.forEach((emp) => {
      const empSch = schedules.filter((s) => s.employee_id === emp.id);
      const granted = adjustments.filter((a) => a.employee_id === emp.id);
      dateList.forEach((dateStr) => {
        const dow = dowOfDateStr(dateStr);
        const expected = employeeExpectedMinutesForDay(empSch, store, dow);
        const isFolga = expected === 0 || granted.some((a) => a.date === dateStr);
        if (!isFolga) return;
        (folgasByDate[dateStr] = folgasByDate[dateStr] || []).push(emp.full_name);
        total += 1;
      });
    });

    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return { weeks, folgasByDate, total };
  }, [period, mode, employees, schedules, adjustments, store]);

  const holidayOf = (dateStr) =>
    holidays.find(
      (h) =>
        (!h.store_id || h.store_id === storeId) &&
        (h.date === dateStr || (!!h.recurring && String(h.date).slice(5) === dateStr.slice(5)))
    ) || null;

  const [y, m] = (month || zonedTodayStr().slice(0, 7)).split("-").map(Number);
  const todayStr = zonedTodayStr();

  return (
    <div className="space-y-4">
      {/* Controles — não saem na impressão */}
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div className="min-w-[200px] flex-1">
          <label className="text-[11px] uppercase tracking-wider text-[hsl(0_0%_55%)]">Loja</label>
          <select
            value={storeId}
            onChange={(e) => {
              setStoreId(e.target.value);
              setParams({ store: e.target.value, month });
            }}
            className="mt-1 w-full rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_3.9%)] px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none min-h-[44px]"
          >
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-wider text-[hsl(0_0%_55%)]">Período</label>
          <div className="mt-1 flex rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_3.9%)] p-0.5">
            {[
              { k: "month", label: "Mês" },
              { k: "week", label: "Semana" },
            ].map((p) => (
              <button
                key={p.k}
                onClick={() => switchMode(p.k)}
                className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  mode === p.k ? "bg-indigo-500 text-white" : "text-[hsl(0_0%_63.9%)] hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {mode === "month" ? (
          <div>
            <label className="text-[11px] uppercase tracking-wider text-[hsl(0_0%_55%)]">Mês</label>
            <input
              type="month"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setParams({ store: storeId, month: e.target.value });
              }}
              className="mt-1 w-full rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_3.9%)] px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none min-h-[44px]"
            />
          </div>
        ) : (
          <div>
            <label className="text-[11px] uppercase tracking-wider text-[hsl(0_0%_55%)]">Semana</label>
            <div className="mt-1 flex items-center gap-1 rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_3.9%)] px-1 py-1">
              <button
                onClick={() => setWeekStart(addDaysStr(weekStart, -7))}
                title="Semana anterior"
                className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[hsl(0_0%_14.9%)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[128px] text-center text-sm tabular-nums">
                {fmtDayMonth(weekStart)} a {fmtDayMonth(addDaysStr(weekStart, 6))}
              </span>
              <button
                onClick={() => setWeekStart(addDaysStr(weekStart, 7))}
                title="Próxima semana"
                className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[hsl(0_0%_14.9%)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
        <button
          onClick={() => window.print()}
          disabled={!store || loading}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-400 disabled:opacity-50 min-h-[44px]"
        >
          <Printer className="h-4 w-4" /> Imprimir
        </button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Montando a folha...
        </div>
      ) : !store ? (
        <p className="text-sm text-[hsl(0_0%_63.9%)]">Cadastre uma loja para montar a escala de folgas.</p>
      ) : (
        <div
          className="mx-auto w-full max-w-[1100px] rounded-2xl bg-white p-5 text-neutral-900 shadow-2xl sm:p-8 print:max-w-none print:rounded-none print:p-0 print:shadow-none"
          style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
        >
          <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-neutral-900 pb-3">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-neutral-500">
                {mode === "week" ? "Informe semanal de folgas" : "Escala de folgas"}
              </div>
              <h1 className="font-display text-2xl font-semibold leading-tight text-neutral-900">
                {store.name}
              </h1>
            </div>
            <div className="text-right">
              <div className="font-display text-xl font-semibold capitalize leading-tight text-neutral-900">
                {mode === "week"
                  ? `${fmtDayMonth(weekStart)} a ${fmtDayMonth(addDaysStr(weekStart, 6))}`
                  : MONTHS_PT[(m || 1) - 1]}
              </div>
              <div className="text-xs tabular-nums text-neutral-500">
                {mode === "week" ? addDaysStr(weekStart, 6).slice(0, 4) : y}
              </div>
            </div>
          </header>

          <table className="mt-4 w-full border-collapse">
            <thead>
              <tr>
                {DOW_LABELS.map((label, i) => (
                  <th
                    key={label}
                    className={`border border-neutral-300 px-2 py-2 text-center text-[10px] font-semibold uppercase tracking-wider ${
                      i === 6 ? "bg-rose-50 text-rose-700" : "bg-neutral-100 text-neutral-600"
                    }`}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sheet.weeks.map((week, wi) => (
                <tr key={wi}>
                  {week.map((dateStr, di) => {
                    const holiday = dateStr ? holidayOf(dateStr) : null;
                    const names = dateStr ? sheet.folgasByDate[dateStr] || [] : [];
                    const isToday = dateStr === todayStr;
                    return (
                      <td
                        key={di}
                        className={`${mode === "week" ? "h-[150px]" : "h-[92px]"} w-[14.28%] border border-neutral-300 p-1.5 align-top ${
                          dateStr ? "bg-white" : "bg-neutral-50"
                        } ${di === 6 && dateStr ? "bg-rose-50/40" : ""}`}
                      >
                        {dateStr && (
                          <>
                            <div className="flex items-start justify-between gap-1">
                              <span
                                className={`text-[12px] font-semibold tabular-nums ${
                                  di === 6 ? "text-rose-600" : "text-neutral-800"
                                } ${isToday ? "rounded bg-neutral-900 px-1 text-white" : ""}`}
                              >
                                {Number(dateStr.slice(8, 10))}
                              </span>
                              {holiday && (
                                <span className="max-w-[85%] text-right text-[8.5px] font-medium leading-tight text-amber-700">
                                  {holiday.name}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 space-y-0.5">
                              {names.map((n) => (
                                <div
                                  key={n}
                                  className="text-[10px] leading-tight text-neutral-700 break-words"
                                >
                                  {n}
                                </div>
                              ))}
                            </div>
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-2 border-t border-neutral-200 pt-3 text-[10px] text-neutral-500">
            <div className="space-y-0.5">
              <div>
                <span className="font-semibold text-neutral-700">Nomes nos dias = folga.</span>{" "}
                Domingos destacados em vermelho · feriados em âmbar.
              </div>
              <div>
                {employees.length} funcionário(s) · {sheet.total} folga(s) {mode === "week" ? "na semana" : "no mês"}
              </div>
            </div>
            <div className="tabular-nums">
              Gerado em {todayStr.split("-").reverse().join("/")}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}