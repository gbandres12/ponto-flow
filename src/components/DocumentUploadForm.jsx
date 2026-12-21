import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Check, Loader2, Upload, Users, X } from "lucide-react";

const inputCls =
  "w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500 min-h-[44px]";

// Envio de documento para assinatura: escolhe a loja, marca os funcionários,
// anexa o arquivo (armazenado de forma privada) e o aviso aparece no ponto.
export default function DocumentUploadForm({ stores, employees, onDone, onCancel }) {
  const [storeId, setStoreId] = useState(stores[0]?.id || "");
  const [empIds, setEmpIds] = useState([]);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const storeEmps = useMemo(
    () => employees.filter((e) => e.store_id === storeId).sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "", "pt-BR")),
    [employees, storeId]
  );

  async function submit() {
    const chosen = employees.filter((e) => empIds.includes(e.id));
    if (!title.trim()) return toast({ title: "Dê um título ao documento", variant: "destructive" });
    if (!file) return toast({ title: "Anexe o arquivo do documento", variant: "destructive" });
    if (!chosen.length) return toast({ title: "Selecione ao menos um funcionário", variant: "destructive" });
    setSaving(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      const storeName = stores.find((s) => s.id === storeId)?.name || "";
      await base44.entities.EmployeeDocument.bulkCreate(
        chosen.map((e) => ({
          employee_id: e.id,
          employee_name: e.full_name,
          employee_user_id: e.user_id || "",
          store_id: e.store_id,
          store_name: e.store_name || storeName,
          title: title.trim(),
          message: message.trim(),
          file_uri,
          file_name: file.name,
          status: "pending",
        }))
      );
      toast({
        title: "Documento enviado",
        description: `${chosen.length} funcionário(s) verão o aviso ao registrar o ponto.`,
      });
      onDone();
    } catch (err) {
      toast({
        title: "Não foi possível enviar o documento",
        description: err?.message || "Tente novamente em instantes.",
        variant: "destructive",
      });
    }
    setSaving(false);
  }

  return (
    <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-medium">Novo documento para assinatura</div>
        <button onClick={onCancel} className="text-[hsl(0_0%_63.9%)] hover:text-white p-1.5 rounded-lg hover:bg-[hsl(0_0%_10%)]">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1 uppercase tracking-wider">Loja</span>
          <select
            value={storeId}
            onChange={(e) => { setStoreId(e.target.value); setEmpIds([]); }}
            className={inputCls}
          >
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1 uppercase tracking-wider">Título do documento</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Contrato de trabalho" className={inputCls} />
        </label>
      </div>

      <label className="block">
        <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1 uppercase tracking-wider">Recado (opcional)</span>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={2}
          placeholder="Ex.: Leia e assine até o dia 30."
          className={inputCls}
        />
      </label>

      <label className="block">
        <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1 uppercase tracking-wider">Arquivo (PDF ou imagem)</span>
        <input
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
          className="w-full text-sm text-[hsl(0_0%_80%)] file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-indigo-500 file:text-white file:text-xs file:font-medium"
        />
        {file && (
          <span className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-emerald-400">
            <Upload className="w-3 h-3" /> {file.name}
          </span>
        )}
      </label>

      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="flex items-center gap-1.5 text-[10px] font-medium text-[hsl(0_0%_45%)] uppercase tracking-wider">
            <Users className="w-3.5 h-3.5" /> Funcionários ({empIds.length}/{storeEmps.length})
          </span>
          <div className="flex items-center gap-2 text-xs">
            <button onClick={() => setEmpIds(storeEmps.map((e) => e.id))} className="text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-1 rounded-lg hover:bg-[hsl(0_0%_10%)]">
              Todos
            </button>
            <button onClick={() => setEmpIds([])} className="text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-1 rounded-lg hover:bg-[hsl(0_0%_10%)]">
              Limpar
            </button>
          </div>
        </div>
        {storeEmps.length === 0 ? (
          <p className="text-sm text-[hsl(0_0%_63.9%)]">Nenhum funcionário ativo nesta loja.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[240px] overflow-y-auto pr-1">
            {storeEmps.map((e) => {
              const on = empIds.includes(e.id);
              return (
                <button
                  key={e.id}
                  onClick={() => setEmpIds((p) => (on ? p.filter((x) => x !== e.id) : [...p, e.id]))}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left text-sm transition-colors min-h-[44px] ${
                    on ? "border-indigo-500 bg-indigo-500/10 text-white" : "border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_80%)] hover:border-[hsl(0_0%_22%)]"
                  }`}
                >
                  <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${on ? "bg-indigo-500 border-indigo-500" : "border-[hsl(0_0%_25%)]"}`}>
                    {on && <Check className="w-3 h-3 text-white" />}
                  </span>
                  <span className="flex-1 truncate">{e.full_name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <button
        onClick={submit}
        disabled={saving}
        className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 disabled:opacity-50 transition-colors min-h-[48px]"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
        {saving ? "Enviando..." : "Enviar para assinatura"}
      </button>
    </section>
  );
}