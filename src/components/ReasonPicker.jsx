import React from "react";
import { ADJUSTMENT_REASONS, REASON_OTHER } from "@/lib/adjustmentReasons";

// Seletor de motivo obrigatório com lista predefinida. "Outro" libera texto livre.
export default function ReasonPicker({
  label = "Motivo *",
  reasonKey,
  onKeyChange,
  text,
  onTextChange,
  textPlaceholder = 'Descreva o motivo (obrigatório para "Outro")',
}) {
  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-[hsl(0_0%_63.9%)]">{label}</label>
      <select
        value={reasonKey}
        onChange={(e) => onKeyChange(e.target.value)}
        className="w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500 min-h-[44px]"
      >
        <option value="">Selecione um motivo…</option>
        {ADJUSTMENT_REASONS.map((r) => (
          <option key={r.key} value={r.key}>{r.label}</option>
        ))}
      </select>
      {reasonKey === REASON_OTHER && (
        <textarea
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          rows={2}
          placeholder={textPlaceholder}
          className="w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm placeholder:text-[hsl(0_0%_45%)] focus:outline-none focus:border-indigo-500 resize-none"
        />
      )}
    </div>
  );
}