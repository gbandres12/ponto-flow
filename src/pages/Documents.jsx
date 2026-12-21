import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import moment from "moment";
import { FileSignature, Loader2, Plus, X, Trash2, ExternalLink, CheckCircle2, Clock } from "lucide-react";
import DocumentUploadForm from "@/components/DocumentUploadForm";

// Área de documentos para assinatura: o gestor anexa o arquivo e escolhe os
// funcionários. O aviso aparece para o funcionário ao registrar o ponto.
export default function Documents() {
  const [docs, setDocs] = useState([]);
  const [stores, setStores] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [storeFilter, setStoreFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("pending");
  const [opening, setOpening] = useState("");

  async function load() {
    try {
      const [dcs, sts, emps] = await Promise.all([
        base44.entities.EmployeeDocument.list("-created_date", 300).catch(() => []),
        base44.entities.Store.list("name").catch(() => []),
        base44.entities.Employee.list("full_name", 1000).catch(() => []),
      ]);
      setDocs(dcs || []);
      setStores(sts || []);
      setEmployees((emps || []).filter((e) => (e.status || "active") === "active"));
    } catch {}
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const visible = docs.filter(
    (d) => (!storeFilter || d.store_id === storeFilter) && (statusFilter === "all" || d.status === statusFilter)
  );
  const pending = docs.filter((d) => d.status === "pending").length;
  const signed = docs.filter((d) => d.status === "signed").length;

  async function openDoc(doc) {
    setOpening(doc.id);
    try {
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: doc.file_uri });
      window.open(signed_url, "_blank", "noopener");
    } catch {
      toast({ title: "Não foi possível abrir o documento", variant: "destructive" });
    }
    setOpening("");
  }

  async function remove(doc) {
    if (!confirm(`Excluir "${doc.title}" de ${doc.employee_name}?`)) return;
    try {
      await base44.entities.EmployeeDocument.delete(doc.id);
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
    } catch (err) {
      toast({ title: "Não foi possível excluir", description: err?.message, variant: "destructive" });
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
        <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Documentos</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">
            Anexe o documento e escolha o funcionário: o aviso aparece na hora em que ele registra o ponto.
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors min-h-[44px]"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? "Fechar" : "Novo documento"}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
          <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Aguardando assinatura</div>
          <div className="text-3xl font-display font-semibold tracking-tight mt-1 text-amber-400">{pending}</div>
        </div>
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
          <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Assinados</div>
          <div className="text-3xl font-display font-semibold tracking-tight mt-1 text-emerald-400">{signed}</div>
        </div>
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
          <div className="text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Total</div>
          <div className="text-3xl font-display font-semibold tracking-tight mt-1">{docs.length}</div>
        </div>
      </div>

      {showForm && (
        <DocumentUploadForm
          stores={stores}
          employees={employees}
          onDone={() => { setShowForm(false); load(); }}
          onCancel={() => setShowForm(false)}
        />
      )}

      <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-sm font-medium">
            <FileSignature className="w-4 h-4 text-indigo-400" /> Envios
          </div>
          <div className="flex items-center gap-2">
            <select
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-xs focus:outline-none focus:border-indigo-500 min-h-[40px]"
            >
              <option value="">Todas as lojas</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-xs focus:outline-none focus:border-indigo-500 min-h-[40px]"
            >
              <option value="pending">Pendentes</option>
              <option value="signed">Assinados</option>
              <option value="all">Todos</option>
            </select>
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="text-sm text-[hsl(0_0%_63.9%)] py-6 text-center">
            {docs.length === 0 ? "Nenhum documento enviado ainda." : "Nenhum documento neste filtro."}
          </p>
        ) : (
          <div className="space-y-2">
            {visible.map((d) => (
              <div key={d.id} className="rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-3 flex items-start gap-3 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{d.title}</div>
                  <div className="text-xs text-[hsl(0_0%_63.9%)] truncate">
                    {d.employee_name} · {d.store_name || "—"}
                  </div>
                  <div className="mt-1">
                    {d.status === "signed" ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                        <CheckCircle2 className="w-3 h-3" /> Assinado por {d.signed_name || d.employee_name}
                        {d.signed_at ? ` em ${moment(d.signed_at).format("DD/MM/YYYY HH:mm")}` : ""}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-400">
                        <Clock className="w-3 h-3" /> Aguardando assinatura no ponto
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openDoc(d)}
                    disabled={!d.file_uri || opening === d.id}
                    className="p-2 rounded-lg text-[hsl(0_0%_63.9%)] hover:text-white hover:bg-[hsl(0_0%_10%)] disabled:opacity-40"
                    title="Abrir documento"
                  >
                    {opening === d.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => remove(d)}
                    className="p-2 rounded-lg text-[hsl(0_0%_45%)] hover:text-rose-400 hover:bg-[hsl(0_0%_10%)]"
                    title="Excluir"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}