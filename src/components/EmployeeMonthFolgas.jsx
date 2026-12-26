import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { CalendarDays, Loader2 } from "lucide-react";
import { employeeExpectedMinutesForDay } from "@/lib/hourBankCalc";
import { zonedTodayStr } from "@/lib/timezone";

const DOW_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function pad(n) {
  return String(n).padStart(2, "0");
}

function lastDayOf(y, m) {
  return new Date(y, m, 0).getDate(); // m = 1..12
}

// Folgas avulsas do mês: marca uma data específica como folga concedida do
// funcionário (o dia sai do banco de horas, sem gerar dívida).
export default function EmployeeMonthFolgas({ employee, store, schedules }) {
  const [month, setMonth] = useState(() => zonedTodayStr().slice(0, 7));
  const [adjustments, setAdjustments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");

  const [y, m] = (month || "2026-01").split("-").map(Number);
  const start = `${month}-01`;
  const end = `${month}-${pad(lastDayOf(y, m))}`;

  useEffect(() => {
    if (!employee?.id || !month) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const page = await base44.entities.DayAdjustment.filter(
          { employee_id: employee.id, date: { $gte: start, $lte: end } },
          { limit: 200 }
        );
        if (!cancelled) setAdjustments(page.items || []);
      } catch {
        if (!cancelled) setAdjustments([]);
      }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [employee?.id, month]);

  const folgas = adjustments.filter((a) => a.kind === "folga_concedida");

  if (!employee) return null;

  async function toggle(dateStr, existing) {
    setBusy(dateStr);
    try {
      if (existing) {
        await base44.entities.DayAdjustment.delete(existing.id);
        setAdjustments((prev) => prev.filter((a) => a.id !== existing.id));
      } else {
        const created = await base44.entities.DayAdjustment.create({
          employee_id: employee.id,
          employee_name: employee.full_name,
          store_id: employee.store_id,
          store_name: store?.name || "",
          date: dateStr,
          kind: "folga_concedida",
          hours: 0,
          reason: "Folga concedida",
        });
        setAdjustments((prev) => [...prev, created]);
      }
    } catch (err) {
      toast({
        title: "Não foi possível salvar a folga",
        description: err?.message || "Verifique suas permissões nesta loja.",
        variant: "destructive",
      });
    }
    setBusy("");
  }

  const firstDow = new Date(y, m - 1, 1).getDay();
  const offset = (firstDow + 6) % 7; // segunda = 0
  const days = Array.from({ length: lastDayOf(y, m) }, (_, i) => i + 1);
  const todayStr = zonedTodayStr();

  return (
    <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-sm font-medium">
          <CalendarDays className="w-4 h-4 text-indigo-400" /> Folgas avulsas no mês
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-[hsl(0_0%_63.9%)]">
            {folgas.length} folga{folgas.length === 1 ? "" : "s"} no mês
          </span>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500 min-h-[40px]"
          />
        </div>
      </div>

      <p className="text-xs text-[hsl(0_0%_63.9%)] leading-relaxed">
        Toque num dia de trabalho para conceder folga naquela data. O dia sai do banco de horas sem gerar dívida — use para trocar a folga da semana por outro dia.
      </p>

      <div className="grid grid-cols-7 gap-1 text-center">
        {["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map((d) => (
          <div key={d} className="text-[10px] uppercase tracking-wider text-[hsl(0_0%_45%)] py-1">{d}</div>
        ))}
        {Array.from({ length: offset }).map((_, i) => (
          <div key={`b${i}`} />
        ))}
        {days.map((d) => {
          const dateStr = `${month}-${pad(d)}`;
          const dow = new Date(y, m - 1, d).getDay();
          const expected = employeeExpectedMinutesForDay(schedules, store, dow, dateStr);
          const workday = expected > 0;
          const folga = folgas.find((a) => a.date === dateStr);
          const isToday = dateStr === todayStr;
          return (
            <button
              key={d}
              onClick={() => workday && toggle(dateStr, folga)}
              disabled={!workday || busy === dateStr}
              className={`rounded-lg border p-1.5 min-h-[54px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                folga
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                  : workday
                    ? "border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] text-[hsl(0_0%_80%)] hover:border-[hsl(0_0%_25%)]"
                    : "border-dashed border-[hsl(0_0%_12%)] bg-transparent text-[hsl(0_0%_35%)]"
              } ${isToday ? "ring-1 ring-indigo-500" : ""}`}
            >
              <span className="text-xs font-medium tabular-nums">{d}</span>
              <span className="text-[9px] leading-none">
                {busy === dateStr ? <Loader2 className="w-3 h-3 animate-spin" /> : folga ? "folga" : workday ? DOW_SHORT[dow] : "—"}
              </span>
            </button>
          );
        })}
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-[11px] text-[hsl(0_0%_63.9%)]">
          <Loader2 className="w-3 h-3 animate-spin" /> Carregando o mês...
        </div>
      )}
    </section>
  );
}