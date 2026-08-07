import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { CalendarDays, Plus, X, Trash2, Loader2 } from "lucide-react";

const days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const dayLabels = { monday: "Segunda", tuesday: "Terça", wednesday: "Quarta", thursday: "Quinta", friday: "Sexta", saturday: "Sábado", sunday: "Domingo" };

export default function Schedules() {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ day_of_week: "monday", start_time: "09:00", end_time: "18:00", break_start: "12:00", break_end: "13:00" });
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const recs = await base44.entities.WorkSchedule.list("day_of_week", 50);
      setSchedules(recs);
    } catch {}
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function submit() {
    setSubmitting(true);
    try {
      await base44.entities.WorkSchedule.create({
        employee_id: "demo-user",
        employee_name: "Funcionário Demo",
        ...form,
        weekly_hours: 40,
      });
      setShowForm(false);
      load();
    } catch {}
    setSubmitting(false);
  }

  async function remove(id) {
    await base44.entities.WorkSchedule.delete(id);
    load();
  }

  const byDay = days.map((d) => ({ day: d, items: schedules.filter((s) => s.day_of_week === d) }));

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Escalas</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Jornada de trabalho semanal.</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? "Fechar" : "Nova escala"}
        </button>
      </div>

      {showForm && (
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Dia</label>
              <select value={form.day_of_week} onChange={(e) => setForm({ ...form, day_of_week: e.target.value })}
                className="mt-1.5 w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500">
                {days.map((d) => <option key={d} value={d}>{dayLabels[d]}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Início</label>
              <input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                className="mt-1.5 w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500" />
            </div>
            <div>
              <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Fim</label>
              <input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                className="mt-1.5 w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500" />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Almoço</label>
              <div className="mt-1.5 flex gap-1">
                <input type="time" value={form.break_start} onChange={(e) => setForm({ ...form, break_start: e.target.value })}
                  className="w-full px-2 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-xs focus:outline-none focus:border-indigo-500" />
                <input type="time" value={form.break_end} onChange={(e) => setForm({ ...form, break_end: e.target.value })}
                  className="w-full px-2 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-xs focus:outline-none focus:border-indigo-500" />
              </div>
            </div>
          </div>
          <button onClick={submit} disabled={submitting}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-400 disabled:opacity-60 transition-colors">
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Adicionar escala
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-[hsl(0_0%_63.9%)]">Carregando...</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {byDay.map(({ day, items }) => (
            <div key={day} className={`rounded-2xl border p-5 ${items.length ? "border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)]" : "border-dashed border-[hsl(0_0%_14.9%)] bg-transparent"}`}>
              <div className="text-sm font-medium mb-3">{dayLabels[day]}</div>
              {items.length === 0 ? (
                <div className="text-xs text-[hsl(0_0%_45%)]">Folga</div>
              ) : (
                <div className="space-y-2">
                  {items.map((s) => (
                    <div key={s.id} className="flex items-center justify-between">
                      <div className="text-sm">
                        <span className="tabular-nums">{s.start_time}</span>
                        <span className="text-[hsl(0_0%_45%)] mx-1">→</span>
                        <span className="tabular-nums">{s.end_time}</span>
                        {s.break_start && <div className="text-[11px] text-[hsl(0_0%_63.9%)]">Almoço {s.break_start}–{s.break_end}</div>}
                      </div>
                      <button onClick={() => remove(s.id)} className="text-[hsl(0_0%_45%)] hover:text-rose-400 transition-colors p-1">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}