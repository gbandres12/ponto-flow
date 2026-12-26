import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Loader2, Check, Users, Search, Building2, AlertTriangle, Sparkles, CalendarDays } from "lucide-react";
import WeeklyGridEditor, { DAY_LABELS, DAY_ORDER, defaultGrid, gridWeeklyMinutes } from "@/components/WeeklyGridEditor";

// Escalas por funcionário em massa: aplica a mesma grade semanal a todos os
// funcionários ativos das lojas selecionadas (substitui os dias configurados).
export default function BulkEmployeeSchedules() {
  const [stores, setStores] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [storeIds, setStoreIds] = useState([]);
  const [empIds, setEmpIds] = useState([]);
  const [search, setSearch] = useState("");
  const [grid, setGrid] = useState(defaultGrid);
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNote, setAiNote] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [sts, emps] = await Promise.all([
          base44.entities.Store.list("name").catch(() => []),
          base44.entities.Employee.list("full_name", 1000).catch(() => []),
        ]);
        setStores(sts);
        setEmployees(emps.filter((e) => (e.status || "active") === "active"));
      } catch {}
      setLoading(false);
    })();
  }, []);

  const visibleEmps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees
      .filter((e) => storeIds.includes(e.store_id))
      .filter((e) => !q || (e.full_name || "").toLowerCase().includes(q))
      .sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "", "pt-BR"));
  }, [employees, storeIds, search]);

  const weeklyMin = gridWeeklyMinutes(grid);

  function toggleStore(id) {
    setStoreIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      // Ao mexer nas lojas, a seleção de pessoas é recalculada: mantém apenas
      // quem continua dentro das lojas marcadas.
      setEmpIds((cur) => cur.filter((eid) => employees.some((e) => e.id === eid && next.includes(e.store_id))));
      return next;
    });
  }

  function toggleEmp(id) {
    setEmpIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  // Grade a partir de um turno único + os dias de folga escolhidos.
  function gridFromShift(shift, daysOff) {
    // Intervalo vazio (00:00 = 00:00) não é almoço — evita debitar 0 min.
    const hasBreak = !!shift.break_start && !!shift.break_end && shift.break_start !== shift.break_end;
    const next = {};
    DAY_ORDER.forEach((d) => {
      const work = !daysOff.includes(d);
      next[d] = {
        workday: work,
        start: work ? shift.start : "",
        end: work ? shift.end : "",
        break_start: work && hasBreak ? shift.break_start : "",
        break_end: work && hasBreak ? shift.break_end : "",
      };
    });
    return next;
  }

  // Turno base: o da primeira loja selecionada (segunda-feira) ou o padrão.
  function baseShift() {
    const st = stores.find((s) => storeIds.includes(s.id));
    const sh = st?.weekly_schedule?.monday?.shifts?.[0];
    if (sh && sh.start && sh.end) {
      return { start: sh.start, end: sh.end, break_start: sh.break_start || "", break_end: sh.break_end || "" };
    }
    return { start: "08:30", end: "17:00", break_start: "12:00", break_end: "13:00" };
  }

  function apply5x2() {
    setGrid(gridFromShift(baseShift(), ["saturday", "sunday"]));
    setAiNote(null);
  }

  async function suggestWithAI() {
    if (!storeIds.length) {
      toast({ title: "Selecione as lojas", description: "A sugestão considera a jornada das lojas escolhidas.", variant: "destructive" });
      return;
    }
    setAiLoading(true);
    try {
      const res = await base44.functions.invoke("suggestSchedule", { store_ids: storeIds });
      const s = res.data?.suggestion;
      if (!s) throw new Error(res.data?.error || "A IA não retornou uma sugestão.");
      const daysOff = Array.isArray(s.days_off) ? s.days_off : [];
      const next = gridFromShift(s, daysOff);
      // Sábado costuma ter horário próprio (mais curto) na sugestão.
      const sat = s.saturday;
      if (next.saturday.workday && sat && sat.start && sat.end) {
        const hasBreak = !!sat.break_start && !!sat.break_end && sat.break_start !== sat.break_end;
        next.saturday = {
          workday: true,
          start: sat.start,
          end: sat.end,
          break_start: hasBreak ? sat.break_start : "",
          break_end: hasBreak ? sat.break_end : "",
        };
      }
      setGrid(next);
      setAiNote(s);
    } catch (err) {
      toast({
        title: "Não foi possível gerar a sugestão",
        description: err?.message || "Tente novamente em instantes.",
        variant: "destructive",
      });
    }
    setAiLoading(false);
  }

  async function apply() {
    if (!empIds.length) return;
    const dayKeys = DAY_ORDER.filter((d) => grid[d].workday && grid[d].start && grid[d].end);
    if (!dayKeys.length) {
      toast({ title: "Nenhum dia de trabalho definido", description: "Ative ao menos um dia com entrada e saída.", variant: "destructive" });
      return;
    }
    const ok = confirm(
      `Aplicar a escala em ${empIds.length} funcionário(s)?\n\n` +
        `Carga semanal: ${Math.floor(weeklyMin / 60)}h${String(weeklyMin % 60).padStart(2, "0")}\n` +
        `Os dias já configurados dessas pessoas serão substituídos.`
    );
    if (!ok) return;
    setSaving(true);
    try {
      const chosen = employees.filter((e) => empIds.includes(e.id));
      // Só a escala padrão é substituída — os ajustes de uma semana são mantidos.
      await base44.entities.WorkSchedule.deleteMany({
        employee_id: { $in: empIds },
        day_of_week: { $in: dayKeys },
        week_start: { $exists: false },
      });
      const weekly_hours = Math.round((weeklyMin / 60) * 10) / 10;
      const records = [];
      chosen.forEach((emp) => {
        dayKeys.forEach((d) => {
          records.push({
            employee_id: emp.id,
            employee_name: emp.full_name,
            store_id: emp.store_id,
            day_of_week: d,
            start_time: grid[d].start,
            end_time: grid[d].end,
            break_start: grid[d].break_start || "",
            break_end: grid[d].break_end || "",
            weekly_hours,
          });
        });
      });
      for (let i = 0; i < records.length; i += 400) {
        await base44.entities.WorkSchedule.bulkCreate(records.slice(i, i + 400));
      }
      toast({
        title: "Escalas atualizadas",
        description: `${chosen.length} funcionário(s) · ${dayKeys.length} dia(s) na semana.`,
      });
    } catch (err) {
      toast({
        title: "Não foi possível aplicar a escala",
        description: err?.message || "Verifique suas permissões nestas lojas.",
        variant: "destructive",
      });
    }
    setSaving(false);
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
        <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Lojas */}
      <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Building2 className="w-4 h-4 text-indigo-400" /> Lojas
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button onClick={() => setStoreIds(stores.map((s) => s.id))} className="text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-1.5 rounded-lg hover:bg-[hsl(0_0%_10%)]">
              Todas
            </button>
            <button onClick={() => { setStoreIds([]); setEmpIds([]); }} className="text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-1.5 rounded-lg hover:bg-[hsl(0_0%_10%)]">
              Limpar
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {stores.map((s) => {
            const on = storeIds.includes(s.id);
            return (
              <button
                key={s.id}
                onClick={() => toggleStore(s.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left text-sm transition-colors min-h-[48px] ${
                  on ? "border-indigo-500 bg-indigo-500/10 text-white" : "border-[hsl(0_0%_14.9%)] hover:border-[hsl(0_0%_22%)] text-[hsl(0_0%_80%)]"
                }`}
              >
                <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${on ? "bg-indigo-500 border-indigo-500" : "border-[hsl(0_0%_25%)]"}`}>
                  {on && <Check className="w-3 h-3 text-white" />}
                </span>
                <span className="flex-1 truncate">{s.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Funcionários */}
      <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
        <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Users className="w-4 h-4 text-indigo-400" /> Funcionários ({empIds.length}/{visibleEmps.length})
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setEmpIds(visibleEmps.map((e) => e.id))}
              disabled={!visibleEmps.length}
              className="text-xs text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-1.5 rounded-lg hover:bg-[hsl(0_0%_10%)] disabled:opacity-40"
            >
              Selecionar todos
            </button>
            <button onClick={() => setEmpIds([])} className="text-xs text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-1.5 rounded-lg hover:bg-[hsl(0_0%_10%)]">
              Limpar
            </button>
          </div>
        </div>
        {storeIds.length === 0 ? (
          <p className="text-sm text-[hsl(0_0%_63.9%)]">Selecione ao menos uma loja para listar os funcionários.</p>
        ) : (
          <>
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(0_0%_63.9%)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar funcionário..."
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm placeholder:text-[hsl(0_0%_45%)] focus:outline-none focus:border-indigo-500 min-h-[44px]"
              />
            </div>
            {visibleEmps.length === 0 ? (
              <p className="text-sm text-[hsl(0_0%_63.9%)]">Nenhum funcionário ativo nestas lojas.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[300px] overflow-y-auto pr-1">
                {visibleEmps.map((e) => {
                  const on = empIds.includes(e.id);
                  return (
                    <button
                      key={e.id}
                      onClick={() => toggleEmp(e.id)}
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left text-sm transition-colors min-h-[48px] ${
                        on ? "border-indigo-500 bg-indigo-500/10 text-white" : "border-[hsl(0_0%_14.9%)] hover:border-[hsl(0_0%_22%)] text-[hsl(0_0%_80%)]"
                      }`}
                    >
                      <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${on ? "bg-indigo-500 border-indigo-500" : "border-[hsl(0_0%_25%)]"}`}>
                        {on && <Check className="w-3 h-3 text-white" />}
                      </span>
                      <span className="flex-1 truncate">{e.full_name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      {/* 5x2 com sugestão de IA */}
      <section className="rounded-2xl border border-violet-500/30 bg-violet-500/5 p-5 space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium text-violet-300">
              <Sparkles className="w-4 h-4 shrink-0" /> Escala 5x2 com sugestão de IA
            </div>
            <p className="text-xs text-[hsl(0_0%_63.9%)] mt-1 leading-relaxed">
              A IA lê a jornada das lojas selecionadas, o quadro de funcionários e as regras da CLT para sugerir os 5 dias de trabalho, os 2 dias de folga e os horários. A grade abaixo é preenchida e você pode ajustar antes de aplicar.
            </p>
          </div>
          <button
            onClick={suggestWithAI}
            disabled={aiLoading || !storeIds.length}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-500 text-white text-sm font-medium hover:bg-violet-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors min-h-[44px] shrink-0"
          >
            {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {aiLoading ? "Analisando..." : "Sugerir com IA"}
          </button>
        </div>
        {aiNote && (
          <div className="rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-3 space-y-2">
            <div className="flex items-center gap-2 text-[11px] text-violet-300">
              <CalendarDays className="w-3.5 h-3.5" />
              Folgas sugeridas: {aiNote.days_off?.map((d) => DAY_LABELS[d] || d).join(" e ") || "—"}
              {aiNote.weekly_hours ? ` · ${aiNote.weekly_hours}h/semana` : ""}
            </div>
            <p className="text-xs text-[hsl(0_0%_80%)] leading-relaxed">{aiNote.rationale}</p>
            {(aiNote.notes || []).length > 0 && (
              <ul className="text-[11px] text-[hsl(0_0%_63.9%)] space-y-1 list-disc pl-4">
                {aiNote.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Grade */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-sm font-medium">Escala semanal a aplicar</h2>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[hsl(0_0%_63.9%)]">
              Carga semanal <span className="text-indigo-300 font-medium tabular-nums">{Math.floor(weeklyMin / 60)}h{String(weeklyMin % 60).padStart(2, "0")}</span>
            </span>
            <button
              onClick={apply5x2}
              className="text-xs font-medium text-violet-300 hover:text-violet-200 px-2 py-1.5 rounded-lg hover:bg-violet-500/10"
            >
              5x2 (seg–sex)
            </button>
            <button
              onClick={() => { setGrid(defaultGrid()); setAiNote(null); }}
              className="text-xs text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-1.5 rounded-lg hover:bg-[hsl(0_0%_10%)]"
            >
              Restaurar padrão
            </button>
          </div>
        </div>
        <WeeklyGridEditor grid={grid} onChange={setGrid} />
      </section>

      <div className="flex items-center gap-2 text-[11px] text-[hsl(0_0%_45%)]">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        A grade substitui os dias configurados destes funcionários. Dias não marcados ficam sem escala.
      </div>

      <button
        onClick={apply}
        disabled={saving || empIds.length === 0}
        className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors min-h-[48px]"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
        {saving ? "Aplicando..." : `Aplicar a ${empIds.length} funcionário(s)`}
      </button>
    </div>
  );
}