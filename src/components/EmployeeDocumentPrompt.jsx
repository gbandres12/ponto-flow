import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { FileSignature, Loader2, ExternalLink, CheckCircle2, PenLine, X } from "lucide-react";

// Aviso de documento pendente de assinatura, mostrado ao funcionário logo
// depois de registrar o ponto. Ele abre o arquivo e assina digitando o nome.
export default function EmployeeDocumentPrompt({ employee }) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState(employee?.full_name || "");
  const [signing, setSigning] = useState("");
  const [opening, setOpening] = useState("");
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!employee?.id) return;
    let cancelled = false;
    setLoading(true);
    setDismissed(false);
    setName(employee.full_name || "");
    base44.entities.EmployeeDocument.filter(
      { employee_id: employee.id, status: "pending" },
      { limit: 20 }
    )
      .then((page) => { if (!cancelled) setDocs(page.items || []); })
      .catch(() => { if (!cancelled) setDocs([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [employee?.id]);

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

  async function sign(doc) {
    const typed = (name || "").trim();
    if (typed.length < 5) {
      toast({ title: "Digite seu nome completo para assinar", variant: "destructive" });
      return;
    }
    setSigning(doc.id);
    try {
      await base44.entities.EmployeeDocument.update(doc.id, {
        status: "signed",
        signed_at: new Date().toISOString(),
        signed_name: typed,
      });
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
      toast({ title: "Documento assinado", description: doc.title });
    } catch (err) {
      toast({
        title: "Não foi possível assinar",
        description: err?.message || "Tente novamente.",
        variant: "destructive",
      });
    }
    setSigning("");
  }

  if (loading || dismissed || docs.length === 0) return null;

  return (
    <div className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
          <FileSignature className="w-5 h-5 text-amber-400" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-amber-300">Você tem documento pendente de assinatura</div>
          <p className="text-xs text-amber-200/80 mt-0.5">
            {docs.length === 1 ? "1 documento aguardando" : `${docs.length} documentos aguardando`} a assinatura de {employee.full_name}.
          </p>
        </div>
        <button onClick={() => setDismissed(true)} className="text-[hsl(0_0%_63.9%)] hover:text-white p-1.5 rounded-lg hover:bg-[hsl(0_0%_10%)] shrink-0" title="Depois">
          <X className="w-4 h-4" />
        </button>
      </div>

      {docs.map((doc) => (
        <div key={doc.id} className="rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-3 space-y-2">
          <div className="text-sm font-medium">{doc.title}</div>
          {doc.message && <p className="text-xs text-[hsl(0_0%_80%)] leading-relaxed">{doc.message}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => openDoc(doc)}
              disabled={!doc.file_uri || opening === doc.id}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[hsl(0_0%_20%)] text-xs text-[hsl(0_0%_80%)] hover:text-white hover:border-[hsl(0_0%_30%)] disabled:opacity-40 min-h-[40px]"
            >
              {opening === doc.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ExternalLink className="w-3.5 h-3.5" />}
              Ler documento
            </button>
            <button
              onClick={() => sign(doc)}
              disabled={signing === doc.id}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500 text-white text-xs font-medium hover:bg-emerald-400 disabled:opacity-50 min-h-[40px]"
            >
              {signing === doc.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              Assinar
            </button>
          </div>
        </div>
      ))}

      <label className="block">
        <span className="flex items-center gap-1.5 text-[10px] font-medium text-amber-200/80 uppercase tracking-wider mb-1">
          <PenLine className="w-3 h-3" /> Assinatura — digite seu nome completo
        </span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome completo"
          className="w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-amber-500 min-h-[44px]"
        />
      </label>
    </div>
  );
}