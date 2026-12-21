import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { CalendarDays, Plus, X, Trash2, Loader2, Clock, Zap, Building2 } from "lucide-react";

const days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const dayLabels = { monday: "Segunda", tuesday: "Terça", wednesday: "Quarta", thursday: "Quinta", friday: "Sexta", saturday: "Sábado", sunday: "Domingo" };

// Converte "HH:MM" em minutos
function toMin(t) {
  if (!t) return 0;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

// Minutos trabalhados = (fim - inicio) - (fim almoço - inicio almoço)
function workMinutes(s) {
  const span = toMin(s.end_time) - toMin(s.start_time);
  if (span <= 0) return 0;
  const brk = s.break_start && s.break_end ? toMin(s.break_end) - toMin(s.break_start) : 0;
  return Math.max(0, span - brk);
}

function fmtHours(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${m.toString().padStart(2, "0")}` : `${h}h`;
}

// Jornada padrao: Seg-Sex 08:30-17:30 com 1h de almoço (8h/dia), Sab 08:30-12:30 com 30min (3h30)
const DEFAULT_JOURNEY = [
  { day_of_week: "monday", start_time: "08:30", end_time: "17:30", break_start: "12:00", break_end: "13:00" },
  { day_of_week: "tuesday", start_time: "08:30", end_time: "17:30", break_start: "12:00", break_end: "13:00" },
  { day_of_week: "wednesday", start_time: "08:30", end_time: "17:30", break_start: "12:00", break_end: "13:00" },
  { day_of_week: "thursday", start_time: "08:30", end_time: "17:30", break_start: "12:00", break_end: "13:00" },
  { day_of_week: "friday", start_time: "08:30", end_time: "17:30", break_start: "12:00", break_end: "13:00" },
  { day_of_week: "saturday", start_time: "08:30", end_time: "12:30", break_start: "10:00", break_end: "10:30" },
];

export default function Schedules() {
  const [stores, setStores] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [storeId, setStoreId] = useState("");
  const [empId, setEmpId] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ day_of_week: "monday", start_time: "08:30", end_time: "17:30", break_start: "12:00", break_end: "13:00" });
  const [submitting, setSubmitting] = useState(false);
  const [applying, setApplying] = useState(false);

  async function loadData() {
    setLoading(true);
    try {
      const [sts, emps] = await Promise.all([
        base44.entities.Store.list("name").catch(() => []),
        base44.entities.Employee.filter({ status: "active" }).catch(() => []),
      ]);
      setStores(sts);
      setEmployees(emps);
      setStoreId((cur) => cur || sts[0]?.id || "");
    } catch {}
    setLoading(false);
  }

  // Escalas da loja escolhida — base dos totais de cada funcionário.
  async function loadSchedules(id) {
    if (!id) {
      setSchedules([]);
      return;
    }
    try {
      const page = await base44.entities.WorkSchedule.filter({ store_id: id }, { limit: 500 });
      setSchedules(page.items || []);
    } catch {
      setSchedules([]);
    }
  }

  useEffect(() => { loadData(); }, []);
  useEffect(() => { loadSchedules(storeId); }, [storeId]);

  const storeEmployees = employees.filter((e) => e.store_id === storeId);

  // Ao trocar de loja, seleciona o primeiro funcionário dela.
  useEffect(() => {
    if (!storeEmployees.some((e) => e.id === empId)) setEmpId(storeEmployees[0]?.id || "");
  }, [storeId, employees]);

  const emp = employees.find((e) => e.id === empId) || null;
  const empSchedules = schedules.filter((s) => s.employee_id === empId);

  // Total semanal do funcionario selecionado
  const weeklyTotal = empSchedules.reduce((acc, s) => acc + workMinutes(s), 0);

  const byDay = days.map((d) => ({ day: d, items: empSchedules.filter((s) => s.day_of_week === d) }));

  async function submit() {
    if (!empId || !form.start_time || !form.end_time) return;
    setSubmitting(true);
    try {
      await base44.entities.WorkSchedule.create({
        employee_id: empId,
        employee_name: emp?.full_name || "",
        store_id: emp?.store_id,
        weekly_hours: Math.round((weeklyTotal + workMinutes(form)) / 60 * 10) / 10,
        ...form,
      });
      setShowForm(false);
      await loadSchedules(storeId);
    } catch (err) {
      toast({
        title: "Não foi possível salvar a escala",
        description: err?.message || "Verifique se a loja desse funcionário está liberada para você.",
        variant: "destructive",
      });
    }
    setSubmitting(false);
  }

  async function applyDefaultJourney() {
    if (!empId) return;
    setApplying(true);
    try {
      // Remove escalas existentes do funcionario e aplica a padrao
      for (const s of empSchedules) {
        await base44.entities.WorkSchedule.delete(s.id);
      }
      const totalMin = DEFAULT_JOURNEY.reduce((acc, j) => acc + workMinutes(j), 0);
      await base44.entities.WorkSchedule.bulkCreate(
        DEFAULT_JOURNEY.map((j) => ({
          employee_id: empId,
          employee_name: emp?.full_name || "",
          store_id: emp?.store_id,
          weekly_hours: Math.round(totalMin / 60 * 10) / 10,
          ...j,
        }))
      );
      await loadSchedules(storeId);
    } catch (err) {
      toast({
        title: "Não foi possível aplicar a jornada padrão",
        description: err?.message || "Verifique suas permissões nesta loja.",
        variant: "destructive",
      });
    }
    setApplying(false);
  }

  async function remove(id) {
    try {
      await base44.entities.WorkSchedule.delete(id);
      await loadSchedules(storeId);
    } catch (err) {
      toast({
        title: "Não foi possível excluir este horário",
        description: err?.message || "Verifique suas permissões nesta loja.",
        variant: "destructive",
      });
    }
  }

  if (loading) {
    return <div className="text-sm text-[hsl(0_0%_63.9%)]">Carregando...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Escalas</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Jornada semanal e base de cálculo de horas.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Link to="/escalas-em-massa" className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_10%)] transition-colors">
            <CalendarDays className="w-4 h-4" /> Em massa
          </Link>
          <button onClick={applyDefaultJourney} disabled={!empId || applying}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-white text-sm font-medium hover:bg-amber-400 disabled:opacity-50 transition-colors">
            {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            Jornada padrão
          </button>
          <button onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors">
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showForm ? "Fechar" : "Nova escala"}
          </button>
        </div>
      </div>

      {/* Escolha da loja e funcionários dela */}
      <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Building2 className="w-4 h-4 text-indigo-400" /> Escolha a loja
          </div>
          <select
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500 min-w-[220px] min-h-[44px]"
          >
            {stores.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        {storeEmployees.length === 0 ? (
          <p className="text-sm text-[hsl(0_0%_63.9%)]">Nenhum funcionário ativo nesta loja.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {storeEmployees.map((e) => {
              const on = e.id === empId;
              const total = schedules
                .filter((s) => s.employee_id === e.id)
                .reduce((a, s) => a + workMinutes(s), 0);
              return (
                <button
                  key={e.id}
                  onClick={() => setEmpId(e.id)}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left text-sm transition-colors min-h-[48px] ${
                    on
                      ? "border-indigo-500 bg-indigo-500/10 text-white"
                      : "border-[hsl(0_0%_14.9%)] hover:border-[hsl(0_0%_22%)] text-[hsl(0_0%_80%)]"
                  }`}
                >
                  <span className="truncate">{e.full_name}</span>
                  <span className={`text-[11px] tabular-nums shrink-0 ${total ? "text-emerald-400" : "text-[hsl(0_0%_45%)]"}`}>
                    {total ? fmtHours(total) : "sem escala"}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {employees.length === 0 ? (
        <div className="text-center py-16 text-[hsl(0_0%_63.9%)]">
          <CalendarDays className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Cadastre funcionários para definir escalas.</p>
        </div>
      ) : (
        <>
          <h2 className="text-sm font-medium">
            {emp ? `Escala de ${emp.full_name}` : "Selecione um funcionário"}
          </h2>

          {/* Resumo semanal */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
              <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Carga semanal</div>
              <div className="text-3xl font-display font-semibold tracking-tight mt-1">{fmtHours(weeklyTotal)}</div>
              <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1">Base de cálculo do banco de horas</div>
            </div>
            <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
              <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Dias trabalhados</div>
              <div className="text-3xl font-display font-semibold tracking-tight mt-1">{empSchedules.length}</div>
              <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1">na semana</div>
            </div>
            <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
              <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Média diária</div>
              <div className="text-3xl font-display font-semibold tracking-tight mt-1">{empSchedules.length ? fmtHours(Math.round(weeklyTotal / empSchedules.length)) : "—"}</div>
              <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1">horas por dia</div>
            </div>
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
                <div>
                  <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Almoço</label>
                  <div className="mt-1.5 flex gap-1">
                    <input type="time" value={form.break_start} onChange={(e) => setForm({ ...form, break_start: e.target.value })}
                      className="w-full px-2 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-xs focus:outline-none focus:border-indigo-500" />
                    <input type="time" value={form.break_end} onChange={(e) => setForm({ ...form, break_end: e.target.value })}
                      className="w-full px-2 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-xs focus:outline-none focus:border-indigo-500" />
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button onClick={submit} disabled={submitting}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-400 disabled:opacity-60 transition-colors">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Adicionar escala
                </button>
                <span className="text-xs text-[hsl(0_0%_63.9%)] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> {fmtHours(workMinutes(form))} trabalhadas neste dia
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {byDay.map(({ day, items }) => (
              <div key={day} className={`rounded-2xl border p-5 ${items.length ? "border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)]" : "border-dashed border-[hsl(0_0%_14.9%)] bg-transparent"}`}>
                <div className="flex items-center justify-between mb-3">
                  <div className="text-sm font-medium">{dayLabels[day]}</div>
                  {items.length > 0 && <span className="text-[11px] text-indigo-400 font-medium">{fmtHours(items.reduce((a, s) => a + workMinutes(s), 0))}</span>}
                </div>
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
                          {s.break_start && s.break_end && <div className="text-[11px] text-[hsl(0_0%_63.9%)]">Almoço {s.break_start}–{s.break_end}</div>}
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
        </>
      )}
    </div>
  );
}