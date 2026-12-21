import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { AlarmClock, CalendarClock, CheckCircle2, FileSignature, Loader2, PenLine, UserX } from "lucide-react";
import { loadPunchesInRange } from "@/lib/loadPunches";
import { periodRange } from "@/lib/hourBankCalc";
import { punchGapCounts } from "@/lib/punchGaps";
import { zonedTodayStr } from "@/lib/timezone";

const TONES = {
  amber: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  rose: "bg-rose-500/10 text-rose-400 border-rose-500/20",
  indigo: "bg-indigo-500/10 text-indigo-300 border-indigo-500/20",
};

const FILTERS = [
  { key: "all", label: "Todas" },
  { key: "docs", label: "Assinatura" },
  { key: "schedule", label: "Escala" },
  { key: "punches", label: "Esquecimentos" },
];

// Lista de tarefas por funcionário: o que está pendente com cada pessoa —
// assinar documento, ajustar escala e marcações que ela esquece de bater.
export default function TeamTasks({ storeId }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    let live = true;
    setLoading(true);
    (async () => {
      const today = zonedTodayStr();
      const range = periodRange("month", today.slice(0, 7));
      try {
        const [emps, schs, pchs, docs] = await Promise.all([
          base44.entities.Employee.filter({ status: "active" }).catch(() => []),
          base44.entities.WorkSchedule.list("-created_date", 3000).catch(() => []),
          loadPunchesInRange(range.start, range.end).catch(() => []),
          base44.entities.EmployeeDocument.filter({ status: "pending" }).catch(() => []),
        ]);
        if (!live) return;
        const list = (emps || [])
          .filter((e) => !storeId || e.store_id === storeId)
          .map((e) => {
            const gaps = punchGapCounts(pchs || [], e.id, range.start, range.end, today);
            const docsCount = (docs || []).filter((d) => d.employee_id === e.id).length;
            const hasSchedule = (schs || []).some((s) => s.employee_id === e.id && s.start_time);
            const tasks = [];
            if (docsCount) {
              tasks.push({
                key: "docs", to: "/documentos", tone: "amber", icon: FileSignature,
                label: `${docsCount} documento${docsCount > 1 ? "s" : ""} para assinar`,
              });
            }
            if (!hasSchedule) {
              tasks.push({ key: "schedule", to: "/escalas", tone: "indigo", icon: CalendarClock, label: "Sem escala cadastrada" });
            }
            if (gaps.entry) {
              tasks.push({
                key: "punches", to: "/banco-horas", tone: "rose", icon: UserX,
                label: `Sem entrada em ${gaps.entry} dia${gaps.entry > 1 ? "s" : ""}`,
              });
            }
            if (gaps.lunchIn) {
              tasks.push({
                key: "punches", to: "/banco-horas", tone: "amber", icon: PenLine,
                label: `Sem volta do almoço em ${gaps.lunchIn} dia${gaps.lunchIn > 1 ? "s" : ""}`,
              });
            }
            if (gaps.exit) {
              tasks.push({
                key: "punches", to: "/banco-horas", tone: "rose", icon: AlarmClock,
                label: `Sem saída em ${gaps.exit} dia${gaps.exit > 1 ? "s" : ""}`,
              });
            }
            return { emp: e, tasks };
          })
          .filter((r) => r.tasks.length > 0)
          .sort((a, b) => b.tasks.length - a.tasks.length || (a.emp.full_name || "").localeCompare(b.emp.full_name || "", "pt-BR"));
        setRows(list);
      } catch {}
      if (live) setLoading(false);
    })();
    return () => { live = false; };
  }, [storeId]);

  const visible = filter === "all" ? rows : rows.filter((r) => r.tasks.some((t) => t.key === filter));

  return (
    <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-indigo-400" />
          <div className="font-display font-semibold">Tarefas da equipe</div>
          {rows.length > 0 && (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-400">
              {rows.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                filter === f.key ? "bg-indigo-500 text-white" : "text-[hsl(0_0%_63.9%)] hover:text-white hover:bg-[hsl(0_0%_10%)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)] py-3">
          <Loader2 className="w-4 h-4 animate-spin" /> Montando as tarefas...
        </div>
      ) : visible.length === 0 ? (
        <div className="flex items-center gap-2 text-sm text-emerald-400 py-3">
          <CheckCircle2 className="w-4 h-4" /> Nenhuma tarefa pendente com a equipe.
        </div>
      ) : (
        <div className="space-y-2">
          {visible.map(({ emp, tasks }) => (
            <div key={emp.id} className="rounded-xl border border-[hsl(0_0%_14.9%)] px-3 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500/20 to-violet-500/10 flex items-center justify-center text-[11px] font-semibold text-indigo-300 shrink-0">
                  {(emp.full_name || "?").slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm truncate">{emp.full_name}</div>
                  <div className="text-[11px] text-[hsl(0_0%_63.9%)] truncate">{emp.store_name || emp.role || "—"}</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {tasks.map((t, i) => {
                  const Icon = t.icon;
                  return (
                    <Link
                      key={`${t.key}-${i}`}
                      to={t.to}
                      className={`inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-md border hover:brightness-125 transition ${TONES[t.tone]}`}
                    >
                      <Icon className="w-3 h-3" /> {t.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}