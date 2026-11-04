import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/AuthContext";
import { Stethoscope, Plus, X, Check, Loader2, Calendar, Paperclip, ExternalLink, Clock, Trash2 } from "lucide-react";

const statusMap = {
  pending: { label: "Pendente", cls: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  approved: { label: "Aprovado", cls: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  rejected: { label: "Rejeitado", cls: "bg-rose-500/10 text-rose-400 border-rose-500/20" },
};

const typeLabel = {
  medical_certificate: "Atestado médico",
  justified_absence: "Falta justificada",
  other: "Outro",
};

const inputCls = "w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500";

export default function Absences() {
  const [items, setItems] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ employee_id: "", date: "", type: "medical_certificate", hours_covered: 8, reason: "", file: null });
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState(null);
  // Excluir atestado liberado para gerentes e admins.
  const { user } = useAuth();
  const isManager = user?.role === "admin" || user?.data?.account_type === "manager";

  async function remove(id) {
    if (!window.confirm("Apagar este atestado? Essa ação não pode ser desfeita.")) return;
    setActing(id);
    try {
      await base44.entities.Absence.delete(id);
      load();
    } catch (err) {
      toast({
        title: "Não foi possível apagar o atestado",
        description: err?.message || "Verifique suas permissões nesta loja.",
        variant: "destructive",
      });
    }
    setActing(null);
  }

  async function load() {
    setLoading(true);
    try {
      const [a, e] = await Promise.all([
        base44.entities.Absence.list("-created_date", 300),
        base44.entities.Employee.list("-created_date", 500),
      ]);
      setItems(a); setEmployees(e);
    } catch {}
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function submit(e) {
    e.preventDefault();
    if (!form.employee_id || !form.date) return;
    setSaving(true);
    try {
      const emp = employees.find((x) => x.id === form.employee_id);
      let file_url = "";
      if (form.file) {
        const f = new File([form.file], `atestado_${Date.now()}.${(form.file.name || "jpg").split(".").pop()}`, { type: form.file.type || "image/jpeg" });
        const res = await base44.integrations.Core.UploadFile({ file: f });
        file_url = res.file_url;
      }
      await base44.entities.Absence.create({
        employee_id: emp.id, employee_name: emp.full_name,
        store_id: emp.store_id, store_name: emp.store_name,
        date: form.date, type: form.type, reason: form.reason,
        hours_covered: Number(form.hours_covered) || 8, file_url,
        status: "pending",
      });
      setForm({ employee_id: "", date: "", type: "medical_certificate", hours_covered: 8, reason: "", file: null });
      setShowForm(false);
      load();
    } catch (err) {
      toast({
        title: "Não foi possível salvar o atestado",
        description: err?.message || "Verifique se a loja desse funcionário está liberada para você.",
        variant: "destructive",
      });
    }
    setSaving(false);
  }

  async function act(id, status) {
    setActing(id);
    try {
      await base44.entities.Absence.update(id, { status });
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
          <h1 className="text-2xl font-display font-semibold tracking-tight">Atestados & Faltas</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Justifique horas faltadas com atestados e abonos.</p>
        </div>
        <button onClick={() => setShowForm(!showForm)} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors">
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? "Cancelar" : "Justificar"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={submit} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-6 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Funcionário *</span>
              <select required value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} className={inputCls}>
                <option value="">Selecione...</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.full_name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Data da falta *</span>
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputCls} />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Tipo</span>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={inputCls}>
                <option value="medical_certificate">Atestado médico</option>
                <option value="justified_absence">Falta justificada</option>
                <option value="other">Outro</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Horas abonadas</span>
              <input type="number" min="0" max="24" step="0.5" value={form.hours_covered} onChange={(e) => setForm({ ...form, hours_covered: e.target.value })} className={inputCls} />
            </label>
          </div>
          <label className="block">
            <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Motivo</span>
            <textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} rows={2} className={`${inputCls} resize-none`} placeholder="Descreva o motivo..." />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Anexo (foto do atestado)</span>
            <input type="file" accept="image/*,application/pdf" onChange={(e) => setForm({ ...form, file: e.target.files?.[0] || null })} className="text-sm file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-indigo-500 file:text-white file:text-xs" />
          </label>
          <button type="submit" disabled={saving} className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-400 disabled:opacity-60 transition-colors min-h-[44px]">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Enviar justificativa
          </button>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]"><Loader2 className="w-4 h-4 animate-spin" /> Carregando...</div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 text-[hsl(0_0%_63.9%)]">
          <Stethoscope className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhuma justificativa de falta registrada.</p>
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
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[hsl(0_0%_14.9%)] text-[hsl(0_0%_80%)]">{typeLabel[r.type] || r.type}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${st.cls}`}>{st.label}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-[hsl(0_0%_63.9%)] mb-1">
                      <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> {fmtDate(r.date)}</span>
                      <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {r.hours_covered || 0}h abonadas</span>
                    </div>
                    {r.reason && <p className="text-xs text-[hsl(0_0%_80%)] mt-1.5">{r.reason}</p>}
                    {r.file_url && (
                      <a href={r.file_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 mt-2 text-xs text-indigo-400 hover:text-indigo-300">
                        <Paperclip className="w-3.5 h-3.5" /> Ver anexo <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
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
                  {isManager && (
                    <button onClick={() => remove(r.id)} disabled={acting === r.id} title="Apagar" className="w-10 h-10 rounded-lg bg-[hsl(0_0%_10%)] text-[hsl(0_0%_63.9%)] hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-50 flex items-center justify-center transition-colors shrink-0">
                      {acting === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                    </button>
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