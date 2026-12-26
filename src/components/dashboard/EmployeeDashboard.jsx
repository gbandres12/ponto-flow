import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { CalendarDays, Clock, Coffee, FileSignature, Loader2, LogIn, LogOut } from "lucide-react";
import { nextPunchType, punchMeta, CHIP_COLOR } from "@/lib/punchTypes";
import { dayWorkedMinutes, shiftMinutes, schedulesForDate, WEEK_DAYS } from "@/lib/hourBankCalc";
import { minToHHmm } from "@/lib/hourFormat";
import { zonedTodayStr, zonedTimeStr, dowOfDateStr } from "@/lib/timezone";
import EmployeeDocumentPrompt from "@/components/EmployeeDocumentPrompt";

const SEQUENCE = [
  { key: "entry", label: "Entrada", icon: LogIn },
  { key: "lunch_out", label: "Saída almoço", icon: Coffee },
  { key: "lunch_in", label: "Volta almoço", icon: Coffee },
  { key: "exit", label: "Saída", icon: LogOut },
];

// Dashboard do funcionário: o próprio dia — marcações, horas de hoje,
// escala prevista e documentos pendentes de assinatura.
export default function EmployeeDashboard({ user }) {
  const [emp, setEmp] = useState(null);
  const [recs, setRecs] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [pendingDocs, setPendingDocs] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [mine, docs] = await Promise.all([
          base44.entities.Employee.filter({ user_id: user.id }).catch(() => []),
          base44.entities.EmployeeDocument.filter({ status: "pending" }).catch(() => []),
        ]);
        const me = (mine || [])[0] || null;
        if (cancelled) return;
        setEmp(me);
        setPendingDocs(me ? (docs || []).filter((d) => d.employee_id === me.id).length : 0);
        if (me) {
          const today = zonedTodayStr();
          const dow = WEEK_DAYS[dowOfDateStr(today)];
          const [todayRecs, sch] = await Promise.all([
            base44.entities.PunchRecord.filter({ work_date: today, employee_id: me.id }, "timestamp").catch(() => []),
            base44.entities.WorkSchedule.filter({ employee_id: me.id, day_of_week: dow }).catch(() => []),
          ]);
          if (cancelled) return;
          setRecs(todayRecs || []);
          // Respeita o ajuste da semana atual, quando existe.
          setSchedule(schedulesForDate(sch || [], today));
        }
      } catch {}
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [user.id]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
        <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
      </div>
    );
  }

  const firstName = (user.full_name || "").split(" ")[0] || "Olá";
  const sorted = [...recs].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  const entry = sorted.find((r) => r.punch_type === "entry" || r.punch_type === "in");
  const exit = [...sorted].reverse().find((r) => r.punch_type === "exit" || r.punch_type === "out");
  const workedMin = dayWorkedMinutes(sorted, true);
  const expectedMin = schedule.reduce((s, sh) => s + shiftMinutes(sh), 0);
  const next = punchMeta(nextPunchType(sorted, !!emp?.two_punch));
  const NextIcon = next.icon;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Olá, {firstName}</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Seu dia de trabalho: marcações, horas e pendências.</p>
      </div>

      {!emp && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-300">
          Seu usuário ainda não está vinculado a um cadastro de funcionário. Fale com o gestor para ver suas horas aqui.
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi icon={LogIn} label="Entrada hoje" value={entry ? zonedTimeStr(entry.timestamp) : "—"} accent="emerald" />
        <Kpi icon={LogOut} label="Saída hoje" value={exit ? zonedTimeStr(exit.timestamp) : "—"} accent="rose" />
        <Kpi
          icon={Clock}
          label="Horas hoje"
          value={minToHHmm(workedMin)}
          sub={expectedMin > 0 ? `de ${minToHHmm(expectedMin)} previstas` : "sem escala hoje"}
          accent="indigo"
        />
        <Kpi
          icon={FileSignature}
          label="Documentos"
          value={pendingDocs}
          sub="pendentes de assinatura"
          accent="amber"
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Meu ponto hoje */}
        <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-gradient-to-br from-indigo-500/10 to-violet-500/5 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-4 h-4 text-indigo-400" />
            <div className="font-display font-semibold">Meu ponto hoje</div>
          </div>
          <div className="space-y-2">
            {SEQUENCE.map((s) => {
              const rec = sorted.find((r) => r.punch_type === s.key);
              const Icon = s.icon;
              return (
                <div key={s.key} className="flex items-center gap-3 py-1">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${rec ? CHIP_COLOR[punchMeta(s.key).color] : "bg-[hsl(0_0%_14.9%)] text-[hsl(0_0%_45%)]"}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 text-sm">{s.label}</div>
                  <div className={`text-sm tabular-nums ${rec ? "" : "text-[hsl(0_0%_45%)]"}`}>
                    {rec ? zonedTimeStr(rec.timestamp) : "—"}
                  </div>
                </div>
              );
            })}
          </div>
          <Link
            to="/ponto"
            className="mt-4 w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 transition-colors min-h-[48px]"
          >
            <NextIcon className="w-4 h-4" /> Registrar {next.label}
          </Link>
        </section>

        <div className="space-y-5">
          {/* Escala de hoje */}
          <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
            <div className="flex items-center gap-2 mb-3">
              <CalendarDays className="w-4 h-4 text-emerald-400" />
              <div className="font-display font-semibold">Minha escala hoje</div>
            </div>
            {schedule.length === 0 ? (
              <div className="text-sm text-[hsl(0_0%_63.9%)]">Folga hoje.</div>
            ) : (
              <div className="space-y-2">
                {schedule.map((s, i) => (
                  <div key={i} className="flex items-center justify-between gap-3 text-sm">
                    <span className="tabular-nums">{s.start_time} — {s.end_time}</span>
                    <span className="text-[11px] text-[hsl(0_0%_63.9%)]">
                      {s.break_start && s.break_end ? `almoço ${s.break_start}–${s.break_end}` : "sem intervalo"} · {minToHHmm(shiftMinutes(s))}
                    </span>
                  </div>
                ))}
                {emp?.store_name && (
                  <div className="text-[11px] text-[hsl(0_0%_45%)] pt-1">{emp.store_name}</div>
                )}
              </div>
            )}
          </section>

          {/* Documentos pendentes de assinatura */}
          {emp && <EmployeeDocumentPrompt employee={emp} />}
          {emp && pendingDocs === 0 && (
            <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-4 text-sm text-[hsl(0_0%_63.9%)]">
              Nenhum documento pendente de assinatura.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, sub, accent = "indigo" }) {
  const accentMap = {
    indigo: "text-indigo-400 bg-indigo-500/10",
    emerald: "text-emerald-400 bg-emerald-500/10",
    amber: "text-amber-400 bg-amber-500/10",
    rose: "text-rose-400 bg-rose-500/10",
  };
  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-4">
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-[10px] font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">{label}</span>
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${accentMap[accent]}`}>
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>
      <div className="text-2xl font-display font-semibold tracking-tight tabular-nums">{value}</div>
      {sub && <div className="text-[11px] text-[hsl(0_0%_63.9%)] mt-1">{sub}</div>}
    </div>
  );
}