import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Loader2, Check, Building2, AlertTriangle, Clock } from "lucide-react";
import WeeklyGridEditor, { DAY_ORDER, defaultGrid, gridWeeklyMinutes, toMin } from "@/components/WeeklyGridEditor";
import { WEEK_DAYS, shiftMinutes } from "@/lib/hourBankCalc";

// Jornada semanal (meta de horas da loja) em massa: aplica a mesma grade de
// horários às lojas selecionadas. Turno noturno e bônus continuam por loja.
export default function BulkStoreJourneys() {
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [storeIds, setStoreIds] = useState([]);
  const [grid, setGrid] = useState(defaultGrid);
  const [saving, setSaving] = useState(false);
  const [targetHours, setTargetHours] = useState("");
  const [applyToEmployees, setApplyToEmployees] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setStores(await base44.entities.Store.list("name").catch(() => []));
      } catch {}
      setLoading(false);
    })();
  }, []);

  const weeklyMin = gridWeeklyMinutes(grid);

  function toggleStore(id) {
    setStoreIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function addMinutesToTime(time, mins) {
    const [h, m] = String(time).split(":").map(Number);
    let total = (h || 0) * 60 + (m || 0) + mins;
    total = ((total % 1440) + 1440) % 1440;
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  }

  // Distribui a carga obrigatória da semana entre os dias marcados como
  // trabalho, mantendo a entrada e o intervalo de almoço de cada dia.
  function distributeHours(hours) {
    const total = Number(hours);
    const days = DAY_ORDER.filter((d) => grid[d].workday && grid[d].start && grid[d].end);
    if (!total || total <= 0 || !days.length) {
      toast({
        title: "Não foi possível distribuir",
        description: "Informe a carga semanal e marque ao menos um dia com entrada e saída.",
        variant: "destructive",
      });
      return;
    }
    const dailyMin = Math.round((total * 60) / days.length);
    const next = { ...grid };
    days.forEach((d) => {
      const cfg = grid[d];
      let brk = 0;
      if (cfg.break_start && cfg.break_end) {
        brk = toMin(cfg.break_end) - toMin(cfg.break_start);
        if (brk < 0) brk += 1440;
      }
      next[d] = { ...cfg, end: addMinutesToTime(cfg.start, dailyMin + brk) };
    });
    setGrid(next);
  }

  function buildSchedule() {
    const out = {};
    WEEK_DAYS.forEach((d) => {
      const cfg = grid[d];
      const shifts =
        cfg.workday && cfg.start && cfg.end
          ? [
              {
                start: cfg.start,
                end: cfg.end,
                ...(cfg.break_start && cfg.break_end
                  ? { break_start: cfg.break_start, break_end: cfg.break_end }
                  : {}),
              },
            ]
          : [];
      const hours = shifts.reduce((s, sh) => s + shiftMinutes(sh), 0);
      out[d] = { workday: !!cfg.workday, shifts, expected_hours: Number((hours / 60).toFixed(2)) };
    });
    return out;
  }

  async function apply() {
    if (!storeIds.length) return;
    const hasWorkday = DAY_ORDER.some((d) => grid[d].workday && grid[d].start && grid[d].end);
    if (!hasWorkday) {
      toast({ title: "Nenhum dia de trabalho definido", description: "Ative ao menos um dia com entrada e saída.", variant: "destructive" });
      return;
    }
    const names = stores.filter((s) => storeIds.includes(s.id)).map((s) => s.name).join(", ");
    const ok = confirm(
      `Aplicar esta jornada em ${storeIds.length} loja(s)?\n\n${names}\n\n` +
        `Carga semanal: ${Math.floor(weeklyMin / 60)}h${String(weeklyMin % 60).padStart(2, "0")}\n` +
        `A jornada atual dessas lojas será substituída.` +
        (applyToEmployees ? `\n\nAs escalas dos funcionários ativos dessas lojas também serão refeitas.` : "")
    );
    if (!ok) return;
    setSaving(true);
    try {
      const schedule = buildSchedule();
      const patch = {
        weekly_schedule: schedule,
        daily_hours: schedule.monday.expected_hours || 0,
        works_saturday: !!schedule.saturday.workday,
      };
      await base44.entities.Store.bulkUpdate(storeIds.map((id) => ({ id, ...patch })));

      // Opcional: replica a grade na escala dos funcionários ativos das lojas.
      let empCount = 0;
      if (applyToEmployees) {
        const dayKeys = DAY_ORDER.filter((d) => grid[d].workday && grid[d].start && grid[d].end);
        const emps = await base44.entities.Employee.filter({
          status: "active",
          store_id: { $in: storeIds },
        });
        const empIds = emps.map((e) => e.id);
        if (empIds.length) {
          // Só a escala padrão é substituída — os ajustes de uma semana são mantidos.
          await base44.entities.WorkSchedule.deleteMany({
            employee_id: { $in: empIds },
            day_of_week: { $in: dayKeys },
            week_start: { $exists: false },
          });
          const weekly_hours = Math.round((weeklyMin / 60) * 10) / 10;
          const records = [];
          emps.forEach((emp) => {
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
          empCount = emps.length;
        }
      }

      toast({
        title: "Jornadas atualizadas",
        description:
          `${storeIds.length} loja(s) · meta semanal de ${Math.floor(weeklyMin / 60)}h${String(weeklyMin % 60).padStart(2, "0")}` +
          (applyToEmployees ? ` · ${empCount} funcionário(s) com escala refeita.` : "."),
      });
    } catch (err) {
      toast({
        title: "Não foi possível aplicar a jornada",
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
      <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Building2 className="w-4 h-4 text-indigo-400" /> Lojas ({storeIds.length})
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button onClick={() => setStoreIds(stores.map((s) => s.id))} className="text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-1.5 rounded-lg hover:bg-[hsl(0_0%_10%)]">
              Todas
            </button>
            <button onClick={() => setStoreIds([])} className="text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-1.5 rounded-lg hover:bg-[hsl(0_0%_10%)]">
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

      {/* Horas obrigatórias da semana */}
      <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Clock className="w-4 h-4 text-indigo-400" /> Horas obrigatórias por semana
        </div>
        <p className="text-xs text-[hsl(0_0%_63.9%)] leading-relaxed">
          Informe a carga semanal da loja (ex.: 42). O sistema distribui as horas entre os dias marcados como trabalho, mantendo o horário de entrada e o intervalo de almoço.
        </p>
        <div className="flex items-end gap-3 flex-wrap">
          <label className="block">
            <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1">Meta semanal (h)</span>
            <input
              type="number"
              step="0.5"
              min="1"
              value={targetHours}
              onChange={(e) => setTargetHours(e.target.value)}
              placeholder="42"
              className="w-28 px-3 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm tabular-nums focus:outline-none focus:border-indigo-500 min-h-[44px]"
            />
          </label>
          <button
            onClick={() => distributeHours(targetHours)}
            disabled={!targetHours}
            className="px-4 py-2.5 rounded-xl border border-indigo-500/40 text-indigo-300 text-sm font-medium hover:bg-indigo-500/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors min-h-[44px]"
          >
            Distribuir nos dias
          </button>
          <span className="text-xs text-[hsl(0_0%_63.9%)] pb-3">
            Carga atual{" "}
            <span className="text-indigo-300 font-medium tabular-nums">
              {Math.floor(weeklyMin / 60)}h{String(weeklyMin % 60).padStart(2, "0")}
            </span>
          </span>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-sm font-medium">Jornada a aplicar</h2>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[hsl(0_0%_63.9%)]">
              Carga semanal <span className="text-indigo-300 font-medium tabular-nums">{Math.floor(weeklyMin / 60)}h{String(weeklyMin % 60).padStart(2, "0")}</span>
            </span>
            <button
              onClick={() => {
                const base = defaultGrid();
                base.saturday = { workday: false, start: "", end: "", break_start: "", break_end: "" };
                base.sunday = { workday: false, start: "", end: "", break_start: "", break_end: "" };
                setGrid(base);
              }}
              className="text-xs font-medium text-violet-300 hover:text-violet-200 px-2 py-1.5 rounded-lg hover:bg-violet-500/10"
            >
              5x2 (seg–sex)
            </button>
            <button
              onClick={() => setGrid(defaultGrid())}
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
        Aplica um turno por dia. Turno que cruza a meia-noite, turno noturno e bônus quinzenal continuam sendo ajustados na Jornada Semanal de cada loja.
      </div>

      <label className="flex items-start gap-2.5 text-sm text-[hsl(0_0%_80%)] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={applyToEmployees}
          onChange={(e) => setApplyToEmployees(e.target.checked)}
          className="w-4 h-4 mt-0.5 accent-indigo-500 shrink-0"
        />
        <span>
          Aplicar também na escala dos funcionários ativos destas lojas
          <span className="block text-[11px] text-[hsl(0_0%_45%)]">
            Substitui os dias trabalhados já configurados para cada pessoa.
          </span>
        </span>
      </label>

      <button
        onClick={apply}
        disabled={saving || storeIds.length === 0}
        className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors min-h-[48px]"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
        {saving ? "Aplicando..." : `Aplicar jornadas em massa (${storeIds.length} loja(s))`}
      </button>
    </div>
  );
}