import React, { useEffect, useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  Hourglass, TrendingUp, TrendingDown, Store, ArrowLeft, Loader2, PartyPopper,
  Download, Pencil, UserX, Plane, FileText, ClipboardCheck, CalendarOff, Check, Lock,
  AlertCircle, ChevronDown, Plus, Clock,
} from "lucide-react";
import { computeEmployeeDays, periodRange, DAY_STATUS, incompletePunchDaysForEmployee } from "@/lib/hourBankCalc";
import { exportFrequencySheet } from "@/lib/timesheetExport";
import { exportFullHistory } from "@/lib/fullHistoryExport";
import { punchMeta, PUNCH_SEQUENCE } from "@/lib/punchTypes";
import DayJustifyDialog from "@/components/DayJustifyDialog";
import { isAfternoonDay } from "@/lib/afternoonShift";
import { resolveStoreTz as tzForStore } from "@/lib/timezone";
import PunchEditDialog from "@/components/PunchEditDialog";
import PunchAddDialog from "@/components/PunchAddDialog";
import { minToHHmm } from "@/lib/hourFormat";
import { loadPunchesInRange } from "@/lib/loadPunches";
import { resolveStoreTz, zonedTodayStr, zonedTimeStr, dowOfDateStr } from "@/lib/timezone";
import { partialAbsencePeriod, partialAbsenceLabel } from "@/lib/partialAbsence";

function todayStr() { return zonedTodayStr(); }
function monthStr() { return zonedTodayStr().slice(0, 7); }
function monthLabel(ym) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

const STATUS_CHIP = {
  feriado: "bg-violet-500/10 text-violet-400 border-violet-500/20",
  folga: "bg-slate-500/10 text-slate-400 border-slate-500/20",
  folga_debitada: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  ferias: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
  atestado: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  justificado: "bg-sky-500/10 text-sky-400 border-sky-500/20",
  ajustado: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  trabalhado: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  falta: "bg-rose-500/10 text-rose-400 border-rose-500/20",
  em_andamento: "bg-cyan-500/10 text-cyan-300 border-cyan-500/20",
};
const STATUS_ICON = {
  feriado: PartyPopper, folga: CalendarOff, folga_debitada: CalendarOff, ferias: Plane, atestado: FileText,
  justificado: ClipboardCheck, trabalhado: Check, ajustado: Pencil, falta: UserX,
  em_andamento: Clock,
};
const STATUS_LABEL = {
  feriado: "Feriado", folga: "Folga", folga_debitada: "Folga", ferias: "Férias", atestado: "Atestado",
  justificado: "Justificado", trabalhado: "Trabalhado", ajustado: "Ajustado", falta: "Falta",
  em_andamento: "Em andamento",
};

export default function HourBank() {
  const { user } = useAuth();
  const canEdit = user?.role === "admin" || user?.data?.account_type === "manager";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [stores, setStores] = useState([]);
  const [punches, setPunches] = useState([]);
  const [absences, setAbsences] = useState([]);
  const [vacations, setVacations] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [schedules, setSchedules] = useState([]);

  const [period, setPeriod] = useState("month");
  const [periodDate, setPeriodDate] = useState(monthStr());
  const [storeFilter, setStoreFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [justify, setJustify] = useState(null); // { employee, date, existing }
  const [expandedDate, setExpandedDate] = useState(null);
  const [editingPunch, setEditingPunch] = useState(null);
  const [addingPunch, setAddingPunch] = useState(null); // { employee, date, punchType }
  const [exportingFull, setExportingFull] = useState(false);

  const today = new Date();

  async function loadAll() {
    setLoading(true);
    try {
      // Marcações do período selecionado — um mês cheio tem mais registros do
      // que um limite fixo, e os primeiros dias do mês ficavam de fora.
      const pr = periodRange(period, periodDate);
      const [emps, sts, recs, abs, vac, adj, hol, wsc] = await Promise.all([
        base44.entities.Employee.list("-created_date", 500),
        base44.entities.Store.list("name"),
        loadPunchesInRange(pr.start, pr.end),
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
      setAdjustments(adj);
      setHolidays(hol);
      setSchedules(wsc);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
    setLoading(false);
  }

  useEffect(() => { loadAll(); }, [period, periodDate]);

  const range = useMemo(() => periodRange(period, periodDate), [period, periodDate]);

  const summaries = useMemo(() => {
    return employees
      .filter((e) => e.status !== "terminated")
      .map((emp) => {
        const store = stores.find((s) => s.id === emp.store_id);
        const res = computeEmployeeDays({
          employee: emp, store, punches, absences, vacations, adjustments, holidays,
          schedules: schedules.filter((s) => s.employee_id === emp.id),
          start: range.start, end: range.end, today,
        });
        const incomplete = incompletePunchDaysForEmployee(punches, emp.id, range.start, range.end, !!emp.two_punch,
          (recs, d) => isAfternoonDay(recs, store, d, tzForStore(store)));
        return { emp, store, ...res, incomplete };
      });
  }, [employees, punches, absences, vacations, adjustments, holidays, schedules, stores, range]);

  const filtered = summaries
    .filter((s) => storeFilter === "all" || s.emp.store_id === storeFilter)
    .filter((s) => !search || (s.emp.full_name || "").toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (a.emp.full_name || "").localeCompare(b.emp.full_name || "", "pt-BR"));

  const selected = summaries.find((s) => s.emp.id === selectedId) || null;

  function onJustifySaved(saved) {
    setAdjustments((prev) => {
      if (!saved) {
        const was = justify?.existing;
        return was ? prev.filter((a) => a.id !== was.id) : prev;
      }
      const idx = prev.findIndex((a) => a.id === saved.id);
      if (idx >= 0) { const next = [...prev]; next[idx] = saved; return next; }
      return [saved, ...prev];
    });
    setJustify(null);
  }

  function onPunchChanged(rec) {
    if (rec?.id) setPunches((prev) => {
      const idx = prev.findIndex((p) => p.id === rec.id);
      if (idx >= 0) { const next = [...prev]; next[idx] = rec; return next; }
      return [...prev, rec];
    });
    setEditingPunch(null);
    setAddingPunch(null);
    setExpandedDate(null);
  }

  function handleExport(s) {
    exportFrequencySheet({
      employee: s.emp, store: s.store,
      start: range.start, end: range.end,
      punches: punches.filter((p) => p.employee_id === s.emp.id),
      adjustments: adjustments.filter((a) => a.employee_id === s.emp.id),
      vacations: vacations.filter((v) => v.employee_id === s.emp.id),
      absences: absences.filter((a) => a.employee_id === s.emp.id),
      holidays,
      schedules: schedules.filter((sc) => sc.employee_id === s.emp.id),
    });
  }

  // Histórico completo: do primeiro registro (ou admissão) até hoje, com resumo
  // mês a mês e detalhamento diário — em PDF.
  async function handleFullHistory(s) {
    setExportingFull(true);
    try {
      let start = s.emp.hire_date;
      if (!start) {
        const first = await base44.entities.PunchRecord.filter(
          { employee_id: s.emp.id }, { sort: "work_date", limit: 1 }
        );
        start = first.items?.[0]?.work_date || (s.emp.created_date || "").slice(0, 10) || zonedTodayStr();
      }
      const end = zonedTodayStr();
      const recs = await loadPunchesInRange(start, end, { employee_id: s.emp.id });
      exportFullHistory({
        employee: s.emp, store: s.store, punches: recs,
        adjustments: adjustments.filter((a) => a.employee_id === s.emp.id),
        vacations: vacations.filter((v) => v.employee_id === s.emp.id),
        absences: absences.filter((a) => a.employee_id === s.emp.id),
        holidays,
        schedules: schedules.filter((sc) => sc.employee_id === s.emp.id),
      });
    } finally {
      setExportingFull(false);
    }
  }

  // -------- Detalhe do funcionário --------
  if (selected) {
    const days = [...selected.days].reverse();
    const selTz = resolveStoreTz(selected.store);
    return (
      <div className="space-y-6">
        <button onClick={() => setSelectedId(null)} className="flex items-center gap-1.5 text-sm text-[hsl(0_0%_63.9%)] hover:text-white transition-colors">
          <ArrowLeft className="w-4 h-4" /> Voltar à lista
        </button>

        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-display font-semibold tracking-tight">{selected.emp.full_name}</h1>
            <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">{selected.emp.role || "—"} · {selected.store?.name || "—"}</p>
            <p className="text-xs text-[hsl(0_0%_45%)] mt-0.5">{period === "month" ? monthLabel(periodDate) : `${range.start} a ${range.end}`}</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className={`text-3xl font-display font-semibold tabular-nums ${selected.balanceMin >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {minToHHmm(selected.balanceMin)}
              </div>
              <div className="text-xs text-[hsl(0_0%_63.9%)]">Saldo do período</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <MiniStat label="Dias trabalhados" value={selected.workedDays} accent="emerald" />
          <MiniStat label="Faltas (a justificar)" value={selected.faltas} accent={selected.faltas > 0 ? "rose" : "slate"} />
          <MiniStat label="Dias justificados" value={selected.justificados} accent="sky" />
          <MiniStat label="Saldo" value={minToHHmm(selected.balanceMin)} accent={selected.balanceMin >= 0 ? "emerald" : "rose"} />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => handleExport(selected)}
            title="Exportar extrato de horas em PDF"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-400 transition-colors min-h-[44px]"
          >
            <Download className="w-4 h-4" /> Extrato ({period === "month" ? "mês" : "semana"})
          </button>
          <button
            onClick={() => handleFullHistory(selected)}
            disabled={exportingFull}
            title="Exportar todo o histórico de horas do funcionário em PDF"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_14.9%)] transition-colors min-h-[44px] disabled:opacity-60"
          >
            {exportingFull ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {exportingFull ? "Gerando..." : "Histórico completo"}
          </button>
          {selected.faltas > 0 && (
            <span className="flex items-center gap-1.5 text-xs text-amber-400">
              <AlertCircle className="w-3.5 h-3.5" /> {selected.faltas} falta(s) não justificada(s) — constarão no extrato como débito de horas
            </span>
          )}
          {selected.holidayWorkedMin > 0 && (
            <span className="flex items-center gap-1.5 text-xs text-violet-400">
              <PartyPopper className="w-3.5 h-3.5" /> {minToHHmm(selected.holidayWorkedMin)} em feriado — a pagar à parte
            </span>
          )}
        </div>

        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] divide-y divide-[hsl(0_0%_10%)] overflow-hidden">
          {days.length === 0 ? (
            <div className="p-8 text-center text-sm text-[hsl(0_0%_63.9%)]">Nenhum dia no período.</div>
          ) : days.map((d) => {
            const Icon = STATUS_ICON[d.status];
            const dateObj = new Date(d.date + "T00:00");
            const existing = adjustments.find((a) => a.employee_id === selected.emp.id && a.date === d.date);
            const dayPunches = punches.filter((p) => p.employee_id === selected.emp.id && (p.work_date || (p.timestamp || "").slice(0, 10)) === d.date);
            const hasPunches = dayPunches.length > 0;
            const isOpen = expandedDate === d.date;
            // Falta parcial (só exibição): o dia tem marcações em apenas um
            // período (manhã ou tarde) da escala.
            const partial = hasPunches
              ? partialAbsencePeriod({
                  punches: dayPunches,
                  employee: selected.emp,
                  store: selected.store,
                  dow: dowOfDateStr(d.date),
                  tz: selTz,
                })
              : null;
            return (
              <div key={d.date} className={isOpen ? "bg-[hsl(0_0%_10%)]" : ""}>
                <div
                  className={`flex flex-wrap items-center gap-3 p-4 transition-colors ${hasPunches ? "cursor-pointer hover:bg-[hsl(0_0%_10%)]" : ""}`}
                  onClick={hasPunches ? () => setExpandedDate(isOpen ? null : d.date) : undefined}
                >
                  <div className="w-10 h-10 rounded-xl bg-[hsl(0_0%_10%)] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-[hsl(0_0%_63.9%)]" />
                  </div>
                  <div className="flex-1 min-w-[140px]">
                    <div className="text-sm font-medium flex items-center gap-1.5">
                      {dateObj.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })}
                      {hasPunches && <ChevronDown className={`w-3.5 h-3.5 text-[hsl(0_0%_63.9%)] transition-transform ${isOpen ? "rotate-180" : ""}`} />}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {d.note && <span className="text-xs text-[hsl(0_0%_63.9%)] truncate max-w-[200px]">{d.note}</span>}
                      {d.compensationAppliedMin > 0 && (
                        <span className="text-[10px] text-amber-400">compensou {minToHHmm(d.compensationAppliedMin)}</span>
                      )}
                      {d.compensatedMin > 0 && (
                        <span className="text-[10px] text-sky-400">abatido {minToHHmm(d.compensatedMin)}</span>
                      )}
                      {d.partialAbonoMin > 0 && (
                        <span className="text-[10px] font-medium text-sky-400 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-sky-500/10 border border-sky-500/20">
                          <FileText className="w-3 h-3 shrink-0" /> abono {minToHHmm(d.partialAbonoMin)}
                        </span>
                      )}
                      {partial && (
                        <span className="text-[10px] font-medium text-amber-400 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20">
                          <AlertCircle className="w-3 h-3 shrink-0" /> {partialAbsenceLabel(partial)}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-lg border shrink-0 ${STATUS_CHIP[d.status]}`}>
                    {STATUS_LABEL[d.status]}
                  </span>
                  <div className="text-right shrink-0 w-20">
                    {d.status === "trabalhado" || d.status === "ajustado" ? (
                      <>
                        <div className="text-sm font-medium tabular-nums">{minToHHmm(d.workedMin)}</div>
                        <div className={`text-[11px] tabular-nums ${d.balanceMin >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{minToHHmm(d.balanceMin)}</div>
                      </>
                    ) : d.status === "falta" || d.partialAbonoMin > 0 ? (
                      <div className={`text-sm font-medium tabular-nums ${d.balanceMin >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{minToHHmm(d.balanceMin)}</div>
                    ) : (
                      <div className="text-xs text-[hsl(0_0%_45%)]">—</div>
                    )}
                  </div>
                  {canEdit && (
                    <button
                      onClick={(e) => { e.stopPropagation(); setJustify({ employee: selected.emp, date: d.date, existing: existing || null }); }}
                      title="Ajustar / justificar dia"
                      className="w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 flex items-center justify-center transition-colors shrink-0"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {isOpen && hasPunches && (
                  <div className="px-4 pb-4 pl-16 space-y-1.5">
                    {PUNCH_SEQUENCE.map((pt) => {
                      const rec = dayPunches.find((p) => p.punch_type === pt);
                      // Dia sem nenhuma marcação de almoço: jornada contínua —
                      // não mostra as linhas de almoço como "faltantes".
                      const hasAnyLunch = dayPunches.some((p) => p.punch_type === "lunch_out" || p.punch_type === "lunch_in");
                      if (!hasAnyLunch && (pt === "lunch_out" || pt === "lunch_in")) return null;
                      const meta = punchMeta(pt);
                      const time = rec ? zonedTimeStr(rec.timestamp, selTz) : null;
                      return (
                        <div key={pt} className="flex items-center gap-3 rounded-lg bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] px-3 py-2">
                          <span className="text-xs text-[hsl(0_0%_63.9%)] w-28 shrink-0">{meta.label}</span>
                          {time ? (
                            <>
                              <span className="text-sm font-medium tabular-nums flex-1">{time}</span>
                              {canEdit && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setEditingPunch(rec); }}
                                  title="Editar horário"
                                  className="text-[11px] text-indigo-300 hover:text-indigo-200 px-2 py-1 rounded-md hover:bg-indigo-500/10 transition-colors min-h-[32px]"
                                >
                                  Editar
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              <span className="text-xs text-amber-400 flex-1">— faltante</span>
                              {canEdit && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setAddingPunch({ employee: selected.emp, date: d.date, punchType: pt }); }}
                                  title="Adicionar marcação"
                                  className="text-[11px] text-amber-300 hover:text-amber-200 px-2 py-1 rounded-md hover:bg-amber-500/10 transition-colors min-h-[32px] flex items-center gap-1"
                                >
                                  <Plus className="w-3 h-3" /> Adicionar
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {justify && (
          <DayJustifyDialog
            employee={justify.employee}
            store={selected.store}
            date={justify.date}
            existing={justify.existing}
            onClose={() => setJustify(null)}
            onSaved={onJustifySaved}
          />
        )}

        {editingPunch && (
          <PunchEditDialog
            record={editingPunch}
            tz={selTz}
            store={selected.store}
            onClose={() => setEditingPunch(null)}
            onSaved={onPunchChanged}
          />
        )}
        {addingPunch && (
          <PunchAddDialog
            employee={addingPunch.employee}
            store={selected.store}
            date={addingPunch.date}
            punchType={addingPunch.punchType}
            onClose={() => setAddingPunch(null)}
            onSaved={onPunchChanged}
          />
        )}
      </div>
    );
  }

  // -------- Lista de funcionários --------
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Banco de Horas</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Saldo de horas por funcionário, considerando faltas, férias e atestados.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[
          { k: "month", label: "Mês" },
          { k: "week", label: "Semana" },
        ].map((p) => (
          <button
            key={p.k}
            onClick={() => { setPeriod(p.k); setPeriodDate(p.k === "month" ? monthStr() : todayStr()); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${period === p.k ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
          >
            {p.label}
          </button>
        ))}
        <input
          type={period === "month" ? "month" : "date"}
          value={periodDate}
          onChange={(e) => { const v = e.target.value; if (v) setPeriodDate(v); }}
          className="px-3 py-1.5 rounded-lg bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-xs focus:outline-none focus:border-indigo-500"
        />
        <span className="text-[11px] text-[hsl(0_0%_63.9%)]">{period === "month" ? monthLabel(periodDate) : `${range.start} a ${range.end}`}</span>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar funcionário..."
          className="flex-1 px-4 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm placeholder:text-[hsl(0_0%_45%)] focus:outline-none focus:border-indigo-500"
        />
        {stores.length > 0 && (
          <select
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500"
          >
            <option value="all">Todas as lojas</option>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]"><Loader2 className="w-4 h-4 animate-spin" /> Carregando...</div>
      ) : loadError ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-center text-sm text-rose-300">
          Não foi possível carregar as marcações. Verifique a internet e tente de novo.
          <button onClick={loadAll} className="block mx-auto mt-3 px-4 py-2 rounded-xl bg-rose-500 text-white min-h-[44px]">Tentar novamente</button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-8 text-center text-[hsl(0_0%_63.9%)]">
          <Hourglass className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhum funcionário no período.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((s) => (
            <button
              key={s.emp.id}
              onClick={() => setSelectedId(s.emp.id)}
              className="text-left rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5 hover:border-indigo-500 hover:bg-indigo-500/5 transition-all"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500/20 to-violet-500/10 flex items-center justify-center text-xs font-semibold text-indigo-300 shrink-0">
                  {(s.emp.full_name || "?").slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{s.emp.full_name}</div>
                  <div className="text-xs text-[hsl(0_0%_63.9%)] truncate flex items-center gap-1">
                    <Store className="w-3 h-3" /> {s.store?.name || "—"}
                  </div>
                </div>
                <div className={`text-lg font-display font-semibold tabular-nums ${s.balanceMin >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                  {minToHHmm(s.balanceMin)}
                </div>
              </div>
              <div className="flex items-center gap-3 text-[11px] flex-wrap">
                <span className="text-emerald-400">{s.workedDays} trab.</span>
                {s.incomplete > 0 && <span className="text-amber-400 flex items-center gap-0.5"><AlertCircle className="w-3 h-3" /> {s.incomplete} batida(s) faltante(s)</span>}
                {s.faltas > 0 && <span className="text-rose-400 flex items-center gap-0.5"><UserX className="w-3 h-3" /> {s.faltas} falta(s)</span>}
                {s.justificados > 0 && <span className="text-sky-400">{s.justificados} justif.</span>}
              </div>
            </button>
          ))}
        </div>
      )}

      {justify && (
        <DayJustifyDialog
          employee={justify.employee}
          store={stores.find((s) => s.id === justify.employee.store_id)}
          date={justify.date}
          existing={justify.existing}
          onClose={() => setJustify(null)}
          onSaved={onJustifySaved}
        />
      )}
    </div>
  );
}

const MINI_ACCENT = {
  emerald: "text-emerald-400",
  rose: "text-rose-400",
  sky: "text-sky-400",
  slate: "text-[hsl(0_0%_63.9%)]",
};
function MiniStat({ label, value, accent }) {
  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-4">
      <div className={`text-2xl font-display font-semibold tabular-nums ${MINI_ACCENT[accent] || ""}`}>{value}</div>
      <div className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">{label}</div>
    </div>
  );
}