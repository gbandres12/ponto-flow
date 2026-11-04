import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Plane, Plus, X, Check, Loader2, Calendar, Building2, Baby } from "lucide-react";
import { VACATION_KINDS, kindLabel } from "@/lib/leaveKinds";

const statusMap = {
  pending: { label: "Pendente", cls: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  approved: { label: "Aprovado", cls: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  rejected: { label: "Rejeitado", cls: "bg-rose-500/10 text-rose-400 border-rose-500/20" },
};

function businessDays(start, end) {
  let count = 0;
  const cur = new Date(start);
  const e = new Date(end);
  while (cur <= e) {
    const dow = cur.getDay();
    if (dow !== 0 && dow !== 6) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

const inputCls = "w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500";

export default function Vacations() {
  const [items, setItems] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ employee_id: "", kind: "ferias", start_date: "", end_date: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const [v, e, s] = await Promise.all([
        base44.entities.Vacation.list("-created_date", 200),
        base44.entities.Employee.list("-created_date", 500),
        base44.entities.Store.list("name"),
      ]);
      setItems(v); setEmployees(e); setStores(s);
    } catch {}
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function submit(e) {
    e.preventDefault();
    if (!form.employee_id || !form.start_date || !form.end_date) return;
    setSaving(true);
    try {
      const emp = employees.find((x) => x.id === form.employee_id);
      const days = businessDays(form.start_date, form.end_date);
      await base44.entities.Vacation.create({
        employee_id: emp.id, employee_name: emp.full_name,
        store_id: emp.store_id, store_name: emp.store_name,
        kind: form.kind,
        start_date: form.start_date, end_date: form.end_date,
        days, status: "pending", notes: form.notes,
      });
      setForm({ employee_id: "", kind: "ferias", start_date: "", end_date: "", notes: "" });
      setShowForm(false);
      load();
    } catch (err) {
      toast({
        title: "Não foi possível salvar as férias/afastamento",
        description: err?.message || "Verifique se a loja desse funcionário está liberada para você.",
        variant: "destructive",
      });
    }
    setSaving(false);
  }

  async function act(id, status) {
    setActing(id);
    try {
      await base44.entities.Vacation.update(id, { status });
      load();
    } catch (err) {
      toast({
        title: "Não foi possível alterar o status",
        description: err?.message || "Verifique suas permissões nesta loja.",
        variant: "destructive",
      });
    }
    setActing(null);
  }

  const fmtDate = (d) => d ? new Date(d + "T00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Férias & Licenças</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Férias, licença maternidade e paternidade por período.</p>
        </div>
        <button onClick={() => setShowForm(!showForm)} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors">
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? "Cancelar" : "Novo afastamento"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={submit} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-6 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Funcionário *</span>
              <select required value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} className={inputCls}>
                <option value="">Selecione...</option>
                {employees.filter((x) => x.status === "active").map((e) => (
                  <option key={e.id} value={e.id}>{e.full_name}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Tipo de afastamento *</span>
                <select required value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className={inputCls}>
                  {VACATION_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Início *</span>
                <input type="date" required value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} className={inputCls} />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Fim *</span>
                <input type="date" required value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} className={inputCls} />
              </label>
            </div>
          </div>
          <label className="block">
            <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Observação</span>
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} className={`${inputCls} resize-none`} placeholder="Detalhes do período..." />
          </label>
          {form.start_date && form.end_date && (
            <div className="text-xs text-indigo-400 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> {businessDays(form.start_date, form.end_date)} dia(s) úteis
            </div>
          )}
          <button type="submit" disabled={saving} className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-400 disabled:opacity-60 transition-colors min-h-[44px]">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Solicitar
          </button>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]"><Loader2 className="w-4 h-4 animate-spin" /> Carregando...</div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 text-[hsl(0_0%_63.9%)]">
          <Plane className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhum afastamento registrado.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((r) => {
            const st = statusMap[r.status] || statusMap.pending;
            return (
              <div key={r.id} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="text-sm font-medium">{r.employee_name || "Funcionário"}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 inline-flex items-center gap-1">
                        {r.kind === "licenca_maternidade" || r.kind === "licenca_paternidade" ? <Baby className="w-3 h-3" /> : <Plane className="w-3 h-3" />}
                        {kindLabel(r.kind)}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${st.cls}`}>{st.label}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[hsl(0_0%_63.9%)] mb-1">
                      <Calendar className="w-3.5 h-3.5" /> {fmtDate(r.start_date)} → {fmtDate(r.end_date)} · {r.days || 0} dia(s) úteis
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[hsl(0_0%_63.9%)]">
                      <Building2 className="w-3.5 h-3.5" /> {r.store_name || "—"}
                    </div>
                    {r.notes && <p className="text-xs text-[hsl(0_0%_80%)] mt-2">{r.notes}</p>}
                  </div>
                  {r.status === "pending" && (
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => act(r.id, "approved")} disabled={acting === r.id} title="Aprovar" className="w-10 h-10 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50 flex items-center justify-center transition-colors">
                        {acting === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      </button>
                      <button onClick={() => act(r.id, "rejected")} disabled={acting === r.id} title="Rejeitar" className="w-10 h-10 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 disabled:opacity-50 flex items-center justify-center transition-colors">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}