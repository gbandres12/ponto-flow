import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Loader2, Trash2, Plus, GripVertical, MoveRight, X } from "lucide-react";

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const LABELS = {
  monday: "Segunda",
  tuesday: "Terça",
  wednesday: "Quarta",
  thursday: "Quinta",
  friday: "Sexta",
  saturday: "Sábado",
  sunday: "Domingo",
};

const DEFAULT_SHIFT = { start_time: "08:00", end_time: "17:00", break_start: "12:00", break_end: "13:00" };

function toMin(t) {
  if (!t) return 0;
  const [h, m] = String(t).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function workMin(s) {
  if (!s?.start_time || !s?.end_time) return 0;
  let span = toMin(s.end_time) - toMin(s.start_time);
  if (span <= 0) span += 24 * 60;
  const brk = s.break_start && s.break_end ? toMin(s.break_end) - toMin(s.break_start) : 0;
  return Math.max(0, span - (brk > 0 ? brk : 0));
}

function fmt(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

const inputCls =
  "w-full px-2 py-2 rounded-lg bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-xs tabular-nums focus:outline-none focus:border-indigo-500 min-h-[38px]";

// Escala semanal do funcionário: cada dia é Trabalha ou Folga, com horários
// editáveis direto no cartão. A folga pode ficar em qualquer dia da semana.
export default function EmployeeWeekEditor({ employee, schedules, onChange }) {
  const [busy, setBusy] = useState("");
  // Turno escolhido para mudar de dia (clique) e dia sob o cursor no arrasto.
  const [moving, setMoving] = useState(null);
  const [dragOver, setDragOver] = useState("");

  if (!employee) return null;

  const recsFor = (day) => schedules.filter((s) => s.day_of_week === day);

  async function addShift(day) {
    setBusy(day);
    try {
      await base44.entities.WorkSchedule.create({
        employee_id: employee.id,
        employee_name: employee.full_name,
        store_id: employee.store_id,
        day_of_week: day,
        ...DEFAULT_SHIFT,
      });
      onChange();
    } catch (err) {
      toast({
        title: "Não foi possível abrir o dia",
        description: err?.message || "Verifique suas permissões nesta loja.",
        variant: "destructive",
      });
    }
    setBusy("");
  }

  async function setFolga(day) {
    setBusy(day);
    try {
      for (const r of recsFor(day)) {
        await base44.entities.WorkSchedule.delete(r.id);
      }
      onChange();
    } catch (err) {
      toast({
        title: "Não foi possível marcar a folga",
        description: err?.message || "Verifique suas permissões nesta loja.",
        variant: "destructive",
      });
    }
    setBusy("");
  }

  async function updateTime(rec, field, value) {
    try {
      await base44.entities.WorkSchedule.update(rec.id, { [field]: value });
      onChange();
    } catch (err) {
      toast({
        title: "Não foi possível salvar o horário",
        description: err?.message || "Verifique suas permissões nesta loja.",
        variant: "destructive",
      });
    }
  }

  // Move um turno (com os horários) para outro dia da semana.
  async function moveShift(rec, targetDay) {
    if (!rec || rec.day_of_week === targetDay) {
      setMoving(null);
      return;
    }
    setBusy(targetDay);
    try {
      await base44.entities.WorkSchedule.update(rec.id, { day_of_week: targetDay });
      setMoving(null);
      onChange();
    } catch (err) {
      toast({
        title: "Não foi possível mover o turno",
        description: err?.message || "Verifique suas permissões nesta loja.",
        variant: "destructive",
      });
    }
    setBusy("");
  }

  async function removeShift(rec) {
    try {
      await base44.entities.WorkSchedule.delete(rec.id);
      onChange();
    } catch (err) {
      toast({
        title: "Não foi possível excluir este horário",
        description: err?.message || "Verifique suas permissões nesta loja.",
        variant: "destructive",
      });
    }
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {moving && (
        <div className="col-span-full flex items-center justify-between gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-200">
          <span>
            Mova o turno de {LABELS[moving.rec.day_of_week]} ({moving.rec.start_time}–{moving.rec.end_time}) para o dia de destino.
          </span>
          <button
            type="button"
            onClick={() => setMoving(null)}
            className="flex items-center gap-1 px-2 py-1 rounded-lg border border-indigo-500/40 hover:bg-indigo-500/20 shrink-0"
          >
            <X className="w-3 h-3" /> Cancelar
          </button>
        </div>
      )}
      {DAYS.map((day) => {
        const recs = recsFor(day);
        const total = recs.reduce((a, s) => a + workMin(s), 0);
        const working = recs.length > 0;
        return (
          <div
            key={day}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(day);
            }}
            onDragLeave={() => setDragOver((d) => (d === day ? "" : d))}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver("");
              const id = e.dataTransfer.getData("text/plain");
              moveShift(schedules.find((r) => r.id === id), day);
            }}
            className={`relative rounded-2xl border p-4 transition-colors ${
              working
                ? "border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)]"
                : "border-dashed border-[hsl(0_0%_14.9%)] bg-transparent"
            } ${dragOver === day ? "border-indigo-500 ring-2 ring-indigo-500/60" : ""}`}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="text-sm font-medium">{LABELS[day]}</div>
              <button
                type="button"
                onClick={() => (working ? setFolga(day) : addShift(day))}
                disabled={busy === day}
                className={`text-[11px] font-medium px-2 py-1 rounded-lg border transition-colors min-h-[30px] ${
                  working
                    ? "border-[hsl(0_0%_20%)] text-[hsl(0_0%_63.9%)] hover:text-white hover:border-[hsl(0_0%_30%)]"
                    : "border-indigo-500/40 text-indigo-300 hover:bg-indigo-500/10"
                }`}
              >
                {busy === day ? <Loader2 className="w-3 h-3 animate-spin" /> : working ? "Folga" : "Trabalha"}
              </button>
            </div>

            {!working ? (
              <div className="text-xs text-[hsl(0_0%_45%)]">Folga</div>
            ) : (
              <div className="space-y-3">
                {recs.map((s) => (
                  <div key={s.id} className="space-y-1.5 rounded-xl border border-[hsl(0_0%_12%)] bg-[hsl(0_0%_5%)] p-2">
                    <div className="flex items-center justify-between">
                      <span
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData("text/plain", s.id)}
                        onDragEnd={() => setDragOver("")}
                        title="Arraste para outro dia"
                        className="flex items-center gap-1 text-[11px] text-emerald-400 tabular-nums cursor-grab active:cursor-grabbing select-none"
                      >
                        <GripVertical className="w-3 h-3 text-[hsl(0_0%_45%)]" /> {fmt(workMin(s))}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setMoving({ rec: s })}
                          className="text-[hsl(0_0%_45%)] hover:text-indigo-300 transition-colors p-1"
                          title="Mover para outro dia"
                        >
                          <MoveRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeShift(s)}
                          className="text-[hsl(0_0%_45%)] hover:text-rose-400 transition-colors p-1"
                          title="Excluir este turno"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <Field label="Entrada">
                        <input type="time" value={s.start_time || ""} onChange={(e) => updateTime(s, "start_time", e.target.value)} className={inputCls} />
                      </Field>
                      <Field label="Saída">
                        <input type="time" value={s.end_time || ""} onChange={(e) => updateTime(s, "end_time", e.target.value)} className={inputCls} />
                      </Field>
                      <Field label="Almoço início">
                        <input type="time" value={s.break_start || ""} onChange={(e) => updateTime(s, "break_start", e.target.value)} className={inputCls} />
                      </Field>
                      <Field label="Almoço fim">
                        <input type="time" value={s.break_end || ""} onChange={(e) => updateTime(s, "break_end", e.target.value)} className={inputCls} />
                      </Field>
                    </div>
                  </div>
                ))}
                <button
                  onClick={() => addShift(day)}
                  disabled={busy === day}
                  className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] hover:text-white transition-colors"
                >
                  <Plus className="w-3 h-3" /> Outro turno
                </button>
              </div>
            )}

            {working && recs.length > 1 && (
              <div className="mt-2 text-[11px] text-indigo-400 tabular-nums">{fmt(total)} no dia</div>
            )}

            {moving && (
              <button
                type="button"
                onClick={() => moveShift(moving.rec, day)}
                disabled={busy === day || moving.rec.day_of_week === day}
                className={`absolute inset-0 rounded-2xl flex items-center justify-center text-xs font-medium transition-colors ${
                  moving.rec.day_of_week === day
                    ? "bg-[hsl(0_0%_3.9%)]/85 text-[hsl(0_0%_45%)] cursor-not-allowed"
                    : "bg-indigo-500/15 border-2 border-dashed border-indigo-500/70 text-indigo-200 hover:bg-indigo-500/25"
                }`}
              >
                {busy === day ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : moving.rec.day_of_week === day ? (
                  "Dia atual"
                ) : (
                  "Mover para cá"
                )}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-[9px] font-medium text-[hsl(0_0%_45%)] mb-0.5 uppercase tracking-wider">{label}</span>
      {children}
    </label>
  );
}