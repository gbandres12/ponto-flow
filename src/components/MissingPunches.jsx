import React, { useEffect, useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, AlertTriangle, CheckCircle2, FileText, Plane, UserX, CalendarOff, Store } from "lucide-react";
import { kindLabel } from "@/lib/leaveKinds";
import { schedulesForDate } from "@/lib/hourBankCalc";
import DayJustifyDialog from "@/components/DayJustifyDialog";

const DOW = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

// Ajustes de dia lançados pelo gestor: mesma leitura do banco de horas.
const ADJ_LABEL = {
  falta: "Falta não justificada",
  justified_absence: "Falta justificada",
  ferias: "Férias",
  folga: "Folga",
  folga_concedida: "Folga concedida",
  feriado: "Feriado",
  worked: "Ajuste manual",
};

function dowLabel(d) {
  return new Date(d + "T00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
}

export default function MissingPunches({ date, storeFilter, stores }) {
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [punches, setPunches] = useState([]);
  const [absences, setAbsences] = useState([]);
  const [vacations, setVacations] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
  // Dia aberto para registrar (ou editar) a falta não justificada.
  const [justify, setJustify] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [emps, schs, pnchs, abs, vac, adjs] = await Promise.all([
        base44.entities.Employee.list("-created_date", 500),
        base44.entities.WorkSchedule.list("created_date", 1000),
        base44.entities.PunchRecord.filter({ work_date: date }).catch(() => []),
        base44.entities.Absence.filter({ date }).catch(() => []),
        base44.entities.Vacation.list("created_date", 500).catch(() => []),
        base44.entities.DayAdjustment.filter({ date }).catch(() => []),
      ]);
      setEmployees(emps);
      setSchedules(schs);
      setPunches(pnchs);
      setAbsences(abs);
      setVacations(vac);
      setAdjustments(adjs);
    } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, [date]);

  const storeName = (id) => stores.find((s) => s.id === id)?.name || "Sem loja";

  const rows = useMemo(() => {
    if (!date) return [];
    const dow = DOW[new Date(date + "T00:00").getDay()];
    // Escala que vale na data (o ajuste daquela semana manda, quando existe).
    const shouldWorkIds = new Set(
      schedulesForDate(schedules, date)
        .filter((s) => s.day_of_week === dow && s.employee_id)
        .map((s) => s.employee_id)
    );
    const punchEmpIds = new Set(punches.map((p) => p.employee_id).filter(Boolean));

    return employees
      .filter((e) => e.status === "active")
      .filter((e) => storeFilter === "all" || e.store_id === storeFilter)
      .filter((e) => shouldWorkIds.has(e.id) || !shouldWorkIds.has(e.id)) // mantem todos para classificar
      .map((e) => {
        const hasSchedule = shouldWorkIds.has(e.id);
        const hasPunch = punchEmpIds.has(e.id);
        const absence = absences.find((a) => a.employee_id === e.id);
        const adjustment = adjustments.find((a) => a.employee_id === e.id);
        const vacation = vacations.find(
          (v) => v.employee_id === e.id && v.start_date <= date && v.end_date >= date
        );
        let status = "ok";
        let reason = "";
        if (!hasPunch) {
          if (vacation) { status = "vacation"; reason = `${kindLabel(vacation.kind)} (${vacation.start_date} a ${vacation.end_date})`; }
          else if (absence) {
            status = "justified";
            const labels = { medical_certificate: "Atestado médico", justified_absence: "Falta justificada", other: "Ausência" };
            reason = labels[absence.type] || "Ausência";
            if (absence.reason) reason += ` · ${absence.reason}`;
          } else if (adjustment?.kind === "falta") {
            // Falta não justificada lançada pelo gestor: é a mesma dívida que o
            // banco de horas desconta da jornada esperada do dia.
            status = "absent";
            reason = adjustment.reason || ADJ_LABEL.falta;
          } else if (adjustment) {
            status = "justified";
            reason = ADJ_LABEL[adjustment.kind] || "Ajuste do dia";
            if (adjustment.reason) reason += ` · ${adjustment.reason}`;
          } else if (!hasSchedule) { status = "noschedule"; reason = "Sem escala para este dia"; }
          else { status = "missing"; reason = "Sem justificativa"; }
        }
        return {
          id: e.id, name: e.full_name, role: e.role, store_name: storeName(e.store_id),
          employee: e, adjustment: adjustment || null,
          hasSchedule, hasPunch, status, reason,
        };
      })
      .sort((a, b) => (a.name || "").localeCompare(b.name || "", "pt-BR"));
  }, [employees, schedules, punches, absences, vacations, adjustments, date, storeFilter, stores]);

  const missing = rows.filter((r) => r.status === "missing");
  const absent = rows.filter((r) => r.status === "absent");
  const justified = rows.filter((r) => r.status === "justified" || r.status === "vacation");
  const noSchedule = rows.filter((r) => r.status === "noschedule");
  const present = rows.filter((r) => r.status === "ok");

  if (loading) {
    return <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]"><Loader2 className="w-4 h-4 animate-spin" /> Verificando marcações...</div>;
  }

  const STATUS_META = {
    missing: { icon: UserX, color: "text-rose-400", bg: "bg-rose-500/10 border-rose-500/20", label: "Sem justificativa" },
    absent: { icon: AlertTriangle, color: "text-rose-300", bg: "bg-rose-500/15 border-rose-500/30", label: "Falta não justificada" },
    justified: { icon: FileText, color: "text-amber-400", bg: "bg-amber-500/10 border-amber-500/20", label: "Justificado" },
    vacation: { icon: Plane, color: "text-sky-400", bg: "bg-sky-500/10 border-sky-500/20", label: "Férias" },
    noschedule: { icon: CalendarOff, color: "text-[hsl(0_0%_63.9%)]", bg: "bg-[hsl(0_0%_10%)] border-[hsl(0_0%_14.9%)]", label: "Sem escala" },
    ok: { icon: CheckCircle2, color: "text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/20", label: "Presente" },
  };

  function Row({ r }) {
    const m = STATUS_META[r.status];
    const Icon = m.icon;
    return (
      <div className={`flex items-center gap-3 p-4 ${r.status === "ok" ? "" : "border-b"} border-[hsl(0_0%_10%)] last:border-0`}>
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500/20 to-violet-500/10 flex items-center justify-center text-xs font-semibold text-indigo-300 shrink-0">
          {(r.name || "?").slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium truncate">{r.name}</div>
          <div className="flex items-center gap-2 flex-wrap mt-0.5">
            {r.store_name && <span className="inline-flex items-center gap-1 text-[11px] text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-1.5 py-0.5 rounded-md"><Store className="w-3 h-3" /> {r.store_name}</span>}
            <span className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border ${m.bg} ${m.color}`}><Icon className="w-3 h-3" /> {m.label}</span>
            {r.reason && <span className="text-[11px] text-[hsl(0_0%_63.9%)] truncate">{r.reason}</span>}
          </div>
        </div>
        {(r.status === "missing" || r.status === "absent") && (
          <button
            onClick={() => setJustify({ employee: r.employee, existing: r.adjustment })}
            className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors min-h-[34px] ${
              r.status === "absent"
                ? "border-[hsl(0_0%_20%)] text-[hsl(0_0%_63.9%)] hover:text-white"
                : "border-rose-500/30 text-rose-300 hover:bg-rose-500/10"
            }`}
          >
            {r.status === "absent" ? "Editar" : "Registrar falta"}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="text-sm text-[hsl(0_0%_63.9%)] flex items-center gap-2">
        <CalendarOff className="w-4 h-4" />
        Verificando o dia <span className="text-white font-medium capitalize">{dowLabel(date)}</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-4">
          <div className="text-2xl font-display font-semibold tabular-nums text-rose-400">{missing.length}</div>
          <div className="text-[11px] text-[hsl(0_0%_63.9%)] mt-0.5">Sem justificativa</div>
        </div>
        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
          <div className="text-2xl font-display font-semibold tabular-nums text-amber-400">{justified.length}</div>
          <div className="text-[11px] text-[hsl(0_0%_63.9%)] mt-0.5">Justificados</div>
        </div>
        <div className="rounded-2xl border border-sky-500/20 bg-sky-500/5 p-4">
          <div className="text-2xl font-display font-semibold tabular-nums text-sky-400">{justified.filter(r => r.status === "vacation").length}</div>
          <div className="text-[11px] text-[hsl(0_0%_63.9%)] mt-0.5">Em férias</div>
        </div>
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <div className="text-2xl font-display font-semibold tabular-nums text-emerald-400">{present.length}</div>
          <div className="text-[11px] text-[hsl(0_0%_63.9%)] mt-0.5">Presentes</div>
        </div>
      </div>

      {missing.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-2 px-1">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            <h3 className="text-sm font-medium text-rose-400">Faltas sem justificativa</h3>
          </div>
          <div className="rounded-2xl border border-rose-500/20 bg-[hsl(0_0%_7%)] overflow-hidden">
            {missing.map((r) => <Row key={r.id} r={r} />)}
          </div>
        </div>
      )}

      {absent.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-2 px-1">
            <UserX className="w-4 h-4 text-rose-300" />
            <h3 className="text-sm font-medium text-rose-300">Faltas registradas ({absent.length})</h3>
            <span className="text-[11px] text-[hsl(0_0%_45%)]">descontam a jornada no banco de horas</span>
          </div>
          <div className="rounded-2xl border border-rose-500/30 bg-[hsl(0_0%_7%)] overflow-hidden">
            {absent.map((r) => <Row key={r.id} r={r} />)}
          </div>
        </div>
      )}

      {justified.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-2 px-1">
            <FileText className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-medium text-amber-400">Ausências justificadas</h3>
          </div>
          <div className="rounded-2xl border border-amber-500/20 bg-[hsl(0_0%_7%)] overflow-hidden">
            {justified.map((r) => <Row key={r.id} r={r} />)}
          </div>
        </div>
      )}

      {noSchedule.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-2 px-1">
            <CalendarOff className="w-4 h-4 text-[hsl(0_0%_63.9%)]" />
            <h3 className="text-sm font-medium text-[hsl(0_0%_63.9%)]">Sem escala para o dia</h3>
          </div>
          <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] overflow-hidden">
            {noSchedule.map((r) => <Row key={r.id} r={r} />)}
          </div>
        </div>
      )}

      {present.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-2 px-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-medium text-emerald-400">Presentes ({present.length})</h3>
          </div>
          <div className="rounded-2xl border border-emerald-500/20 bg-[hsl(0_0%_7%)] overflow-hidden">
            {present.map((r) => <Row key={r.id} r={r} />)}
          </div>
        </div>
      )}

      {rows.length === 0 && (
        <div className="text-center py-12 text-[hsl(0_0%_63.9%)]">
          <UserX className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhum funcionário ativo encontrado.</p>
        </div>
      )}

      {justify && (
        <DayJustifyDialog
          employee={justify.employee}
          store={stores.find((s) => s.id === justify.employee.store_id)}
          date={date}
          existing={justify.existing}
          initialKind="falta"
          onClose={() => setJustify(null)}
          onSaved={() => { setJustify(null); load(); }}
        />
      )}
    </div>
  );
}