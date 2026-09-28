import React, { useState } from "react";
import { Building2, ChevronDown } from "lucide-react";
import { StepHead, Field, inputCls, StepActions } from "@/components/setup/SetupUI";

export default function StepCompany({ store, onBack, onSave, busy, error }) {
  const [form, setForm] = useState({ name: store?.name || "", address: store?.address || "", cnpj: store?.cnpj || "" });
  const [more, setMore] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div>
      <StepHead icon={Building2} title="Qual é a sua loja?" text="Só precisamos do nome para começar. Endereço e CNPJ podem ser preenchidos depois." />
      <div className="space-y-4">
        <Field label="Nome da loja ou empresa">
          <input autoFocus value={form.name} onChange={set("name")} className={inputCls} placeholder="Ex: Padaria São João" />
        </Field>
        <button type="button" onClick={() => setMore(!more)} className="flex items-center gap-1.5 text-xs text-[hsl(0_0%_63.9%)] hover:text-white min-h-[44px]">
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${more ? "rotate-180" : ""}`} /> Dados opcionais
        </button>
        {more && (
          <div className="space-y-4">
            <Field label="Endereço"><input value={form.address} onChange={set("address")} className={inputCls} placeholder="Rua, número, cidade" /></Field>
            <Field label="CNPJ"><input inputMode="numeric" value={form.cnpj} onChange={set("cnpj")} className={inputCls} placeholder="00.000.000/0000-00" /></Field>
          </div>
        )}
        {error && <p className="text-sm text-rose-400">{error}</p>}
      </div>
      <StepActions onBack={onBack} onNext={() => onSave(form)} busy={busy} disabled={!form.name.trim()} />
    </div>
  );
}