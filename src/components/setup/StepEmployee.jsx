import React, { useState } from "react";
import { UserPlus, CheckCircle2 } from "lucide-react";
import { StepHead, Field, inputCls, StepActions } from "@/components/setup/SetupUI";

export default function StepEmployee({ existing, onBack, onSave, onSkip, busy, error }) {
  const [form, setForm] = useState({ full_name: "", role: "" });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const valid = form.full_name.trim() && form.role.trim();

  return (
    <div>
      <StepHead icon={UserPlus} title="Primeiro funcionário" text="Cadastre alguém que vai bater ponto. O nome aparece na lista quando ele usar o QR Code da loja." />
      {existing && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> <span className="truncate">{existing.full_name} já cadastrado</span>
        </div>
      )}
      <div className="space-y-4">
        <Field label="Nome completo"><input value={form.full_name} onChange={set("full_name")} className={inputCls} placeholder="Ex: Maria Souza" autoComplete="off" /></Field>
        <Field label="Cargo" hint="Ex: Vendedor, Caixa, Gerente."><input value={form.role} onChange={set("role")} className={inputCls} placeholder="Ex: Vendedora" /></Field>
        {error && <p className="text-sm text-rose-400">{error}</p>}
      </div>
      <StepActions
        onBack={onBack}
        onNext={valid ? () => onSave(form) : onSkip}
        nextLabel={valid ? "Cadastrar e continuar" : existing ? "Continuar" : "Pular por agora"}
        busy={busy}
      />
    </div>
  );
}