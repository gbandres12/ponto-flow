import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/AuthContext";
import { FileCheck, Clock, Check, X, Loader2, Plus } from "lucide-react";
import { isoFromZonedInput, zonedDateTimeStr } from "@/lib/timezone";

export default function Adjustments() {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ reason: "", requested_timestamp: "" });
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const recs = await base44.entities.AdjustmentRequest.list("-created_date", 50);
      setRequests(recs);
    } catch {}
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function submit() {
    if (!form.reason || !form.requested_timestamp) return;
    setSubmitting(true);
    try {
      const storeIds = user?.data?.store_ids || [];
      await base44.entities.AdjustmentRequest.create({
        employee_id: user?.id || "demo-user",
        employee_name: user?.full_name || user?.email || "Funcionário",
        store_id: storeIds[0] || "",
        reason: form.reason,
        requested_timestamp: isoFromZonedInput(form.requested_timestamp),
        status: "pending",
      });
      setForm({ reason: "", requested_timestamp: "" });
      setShowForm(false);
      load();
    } catch (err) {
      toast({
        title: "Não foi possível enviar a solicitação",
        description: err?.message || "Tente novamente em instantes.",
        variant: "destructive",
      });
    }
    setSubmitting(false);
  }

  async function approve(id) {
    await base44.entities.AdjustmentRequest.update(id, { status: "approved", manager_notes: "Aprovado" });
    load();
  }
  async function reject(id) {
    await base44.entities.AdjustmentRequest.update(id, { status: "rejected", manager_notes: "Rejeitado" });
    load();
  }

  const statusStyle = {
    pending: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    approved: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    rejected: "bg-rose-500/10 text-rose-400 border-rose-500/20",
  };
  const statusLabel = { pending: "Pendente", approved: "Aprovado", rejected: "Rejeitado" };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Ajustes</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Solicite e gerencie ajustes de ponto.</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? "Cancelar" : "Solicitar ajuste"}
        </button>
      </div>

      {showForm && (
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-6 space-y-4">
          <div>
            <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Horário solicitado</label>
            <input
              type="datetime-local"
              value={form.requested_timestamp}
              onChange={(e) => setForm({ ...form, requested_timestamp: e.target.value })}
              className="mt-1.5 w-full px-4 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Motivo</label>
            <textarea
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              rows={3}
              placeholder="Explique o motivo do ajuste..."
              className="mt-1.5 w-full px-4 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm placeholder:text-[hsl(0_0%_45%)] focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>
          <button
            onClick={submit}
            disabled={submitting}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-400 disabled:opacity-60 transition-colors"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            Enviar solicitação
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-[hsl(0_0%_63.9%)]">Carregando...</div>
      ) : requests.length === 0 ? (
        <div className="text-center py-16 text-[hsl(0_0%_63.9%)]">
          <FileCheck className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhuma solicitação de ajuste.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <div key={r.id} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-medium">{r.employee_name || "Funcionário"}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border ${statusStyle[r.status]}`}>
                      {statusLabel[r.status]}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-[hsl(0_0%_63.9%)] mb-2">
                    <Clock className="w-3.5 h-3.5" />
                    {r.requested_timestamp ? zonedDateTimeStr(r.requested_timestamp) : "—"}
                  </div>
                  <p className="text-sm text-[hsl(0_0%_80%)]">{r.reason}</p>
                </div>
                {r.status === "pending" && (
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => approve(r.id)} className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 flex items-center justify-center transition-colors">
                      <Check className="w-4 h-4" />
                    </button>
                    <button onClick={() => reject(r.id)} className="w-9 h-9 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 flex items-center justify-center transition-colors">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}