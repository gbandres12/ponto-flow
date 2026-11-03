import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Users, Plus, X, Loader2 } from "lucide-react";
import SalaryFields from "@/components/SalaryFields";

const empty = { full_name: "", user_id: "", cpf: "", employee_code: "", ctps: "", role: "", department: "", hire_date: "", base_salary: "", additional_percent: "", hourly_rate: "", overtime_rate: "", transport_allowance: "", meal_allowance: "", status: "active" };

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
  const [users, setUsers] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    base44.entities.User.list("-created_date", 200).then(setUsers).catch(() => setUsers([]));
  }, []);

  const list = employees.filter((e) => e.store_id === store.id);

  async function submit(e) {
    e.preventDefault();
    if (!form.full_name || !form.role) return;
    setSaving(true);
    try {
      await base44.entities.Employee.create({
        ...form,
        user_id: form.user_id || null,
        store_id: store.id,
        store_name: store.name,
        base_salary: form.base_salary ? Number(form.base_salary) : null,
        additional_percent: form.additional_percent ? Number(form.additional_percent) : null,
        hourly_rate: form.hourly_rate ? Number(form.hourly_rate) : null,
        overtime_rate: form.overtime_rate ? Number(form.overtime_rate) : null,
        transport_allowance: form.transport_allowance ? Number(form.transport_allowance) : null,
        meal_allowance: form.meal_allowance ? Number(form.meal_allowance) : null,
      });
      setForm(empty);
      setShow(false);
      setError("");
      onAdded?.();
    } catch (err) {
      setError(err?.message || "Não foi possível cadastrar. Verifique se você tem acesso a esta loja.");
    }
    setSaving(false);
  }

  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Users className="w-4 h-4 text-indigo-400" /> Funcionários ({list.length})
        </div>
        <button
          onClick={() => { setForm(empty); setError(""); setShow(true); }}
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
              {error && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm">{error}</div>
              )}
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
                <div className="sm:col-span-2">
                  <Field label="Conta de usuário (login)">
                    <select value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })} className={inputCls}>
                      <option value="">Sem vínculo</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>{u.full_name ? `${u.full_name} · ` : ""}{u.email}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <SalaryFields form={form} setForm={setForm} inputCls={inputCls} />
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