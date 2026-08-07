import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Users, Plus, X, Loader2, ArrowUpDown } from "lucide-react";
import { computeRates } from "@/lib/salaryCalc";

const empty = { full_name: "", cpf: "", employee_code: "", ctps: "", role: "", department: "", hire_date: "", base_salary: "", hourly_rate: "", overtime_rate: "", status: "active" };

const statusMap = {
  active: { label: "Ativo", cls: "bg-emerald-500/10 text-emerald-400" },
  on_leave: { label: "Afastado", cls: "bg-amber-500/10 text-amber-400" },
  terminated: { label: "Demitido", cls: "bg-rose-500/10 text-rose-400" },
};

const inputCls = "w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500";

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">{label}</span>
      {children}
    </label>
  );
}

export default function StoreEmployees({ store, employees, onAdded }) {
  const [show, setShow] = useState(false);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);

  const list = employees.filter((e) => e.store_id === store.id);

  async function submit(e) {
    e.preventDefault();
    if (!form.full_name || !form.role) return;
    setSaving(true);
    try {
      await base44.entities.Employee.create({
        ...form,
        store_id: store.id,
        store_name: store.name,
        base_salary: form.base_salary ? Number(form.base_salary) : null,
        hourly_rate: form.hourly_rate ? Number(form.hourly_rate) : null,
        overtime_rate: form.overtime_rate ? Number(form.overtime_rate) : null,
      });
      setForm(empty);
      setShow(false);
      onAdded?.();
    } catch {}
    setSaving(false);
  }

  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Users className="w-4 h-4 text-indigo-400" /> Funcionários ({list.length})
        </div>
        <button
          onClick={() => { setForm(empty); setShow(true); }}
          className="flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" /> Adicionar
        </button>
      </div>

      {list.length === 0 ? (
        <p className="text-xs text-[hsl(0_0%_45%)]">Nenhum funcionário vinculado a esta loja.</p>
      ) : (
        <div className="space-y-1.5">
          {list.map((e) => {
            const st = statusMap[e.status] || statusMap.active;
            return (
              <div key={e.id} className="flex items-center justify-between gap-2 py-1.5">
                <div className="min-w-0">
                  <div className="text-sm truncate">{e.full_name}</div>
                  <div className="text-[11px] text-[hsl(0_0%_63.9%)]">{e.role || "—"}</div>
                </div>
                <span className={`text-[10px] px-2 py-0.5 rounded-full shrink-0 ${st.cls}`}>{st.label}</span>
              </div>
            );
          })}
        </div>
      )}

      {show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShow(false)}>
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-lg font-display font-semibold">Novo funcionário</h2>
                <p className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">Vinculado a {store.name}</p>
              </div>
              <button onClick={() => setShow(false)} className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submit} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Nome completo *">
                  <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className={inputCls} />
                </Field>
                <Field label="CPF">
                  <input value={form.cpf} onChange={(e) => setForm({ ...form, cpf: e.target.value })} placeholder="000.000.000-00" className={inputCls} />
                </Field>
                <Field label="Matrícula">
                  <input value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} placeholder="000045" className={inputCls} />
                </Field>
                <Field label="CTPS">
                  <input value={form.ctps} onChange={(e) => setForm({ ...form, ctps: e.target.value })} placeholder="00000562562/02221" className={inputCls} />
                </Field>
                <Field label="Cargo *">
                  <input required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="Ex: Vendedor" className={inputCls} />
                </Field>
                <Field label="Lotação">
                  <input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} placeholder="001 Vendas" className={inputCls} />
                </Field>
                <Field label="Data de admissão">
                  <input type="date" value={form.hire_date} onChange={(e) => setForm({ ...form, hire_date: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Status">
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inputCls}>
                    <option value="active">Ativo</option>
                    <option value="on_leave">Afastado</option>
                    <option value="terminated">Demitido</option>
                  </select>
                </Field>
                <Field label="Salário base (R$)">
                  <input type="number" step="0.01" value={form.base_salary} onChange={(e) => {
                    const v = e.target.value;
                    setForm((prev) => {
                      const next = { ...prev, base_salary: v };
                      if (!prev.hourly_rate || !prev.overtime_rate) {
                        const r = computeRates(v);
                        if (!prev.hourly_rate) next.hourly_rate = r.hourly_rate;
                        if (!prev.overtime_rate) next.overtime_rate = r.overtime_rate;
                      }
                      return next;
                    });
                  }} placeholder="2500.00" className={inputCls} />
                </Field>
                <Field label="Valor hora normal (R$)">
                  <input type="number" step="0.01" value={form.hourly_rate} onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })} placeholder="Auto" className={inputCls} />
                </Field>
                <Field label="Valor hora extra (R$)">
                  <input type="number" step="0.01" value={form.overtime_rate} onChange={(e) => setForm({ ...form, overtime_rate: e.target.value })} placeholder="Auto" className={inputCls} />
                </Field>
                <div className="sm:col-span-2 flex items-center justify-between gap-2 rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] px-3 py-2">
                  <span className="text-[11px] text-[hsl(0_0%_63.9%)]">Padrão CLT: salário ÷ 220h = hora normal · extra = hora × 1,5</span>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, ...computeRates(prev.base_salary) }))}
                    disabled={!form.base_salary}
                    className="flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300 disabled:opacity-40 px-2.5 py-2 rounded-lg hover:bg-indigo-500/10 transition-colors min-h-[40px]"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" /> Recalcular
                  </button>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShow(false)} className="flex-1 py-2.5 rounded-xl border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_10%)] transition-colors">
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-60 transition-colors">
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />} Cadastrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}