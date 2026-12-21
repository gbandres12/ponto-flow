import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Loader2, Check, Building2, AlertTriangle } from "lucide-react";
import WeeklyGridEditor, { DAY_ORDER, defaultGrid, gridWeeklyMinutes } from "@/components/WeeklyGridEditor";
import { WEEK_DAYS, shiftMinutes } from "@/lib/hourBankCalc";

// Jornada semanal (meta de horas da loja) em massa: aplica a mesma grade de
// horários às lojas selecionadas. Turno noturno e bônus continuam por loja.
export default function BulkStoreJourneys() {
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [storeIds, setStoreIds] = useState([]);
  const [grid, setGrid] = useState(defaultGrid);
  const [saving, setSaving] = useState(false);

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
        `A jornada atual dessas lojas será substituída.`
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
      toast({
        title: "Jornadas atualizadas",
        description: `${storeIds.length} loja(s) · meta semanal de ${Math.floor(weeklyMin / 60)}h${String(weeklyMin % 60).padStart(2, "0")}.`,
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