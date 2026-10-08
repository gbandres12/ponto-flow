import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, X, Save, AlertTriangle } from "lucide-react";
import { punchMeta } from "@/lib/punchTypes";
import ReasonPicker from "@/components/ReasonPicker";
import { zonedInputFromISO, isoFromZonedInput, zonedDateStr } from "@/lib/timezone";
import { punchWorkDate } from "@/lib/nightShift";

// Exibe o instante no fuso da loja do funcionário — não no fuso do navegador do gestor.
function toZonedInput(iso, tz) {
  if (!iso) return "";
  return zonedInputFromISO(iso, tz);
}

export default function PunchEditDialog({ record, tz, store, onClose, onSaved }) {
  const [value, setValue] = useState(toZonedInput(record?.timestamp, tz));
  const [reasonKey, setReasonKey] = useState("");
  const [reasonText, setReasonText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!record) return null;
  const meta = punchMeta(record.punch_type);

  async function save() {
    if (!value) return;
    if (!reasonKey) { setError("Selecione um motivo para a alteração."); return; }
    if (reasonKey === "other" && !reasonText.trim()) { setError("Descreva o motivo da alteração."); return; }
    setSaving(true);
    setError("");
    try {
      const iso = isoFromZonedInput(value, tz);
      if (!iso) { setError("Data e hora inválidas."); setSaving(false); return; }
      const updated = await base44.entities.PunchRecord.update(record.id, {
        timestamp: iso,
        // Turno noturno: marcação de madrugada pertence à jornada anterior.
        work_date: punchWorkDate(iso, store, tz),
        edit_reason_key: reasonKey,
        edit_reason: reasonText.trim(),
      });
      onSaved && onSaved(updated || { ...record, timestamp: iso, work_date: punchWorkDate(iso, store, tz) });
      onClose && onClose();
    } catch {
      setError("Não foi possível salvar. Verifique suas permissões.");
    }
    setSaving(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" onClick={onClose}>
      <div className="relative max-w-md w-full rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="text-sm font-medium">Ajustar horário</div>
            <div className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">
              {meta.label} · {record.employee_name || "Funcionário"}
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Data e hora</label>
        <input
          type="datetime-local"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="mt-1.5 w-full px-4 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500"
        />

        <div className="mt-4">
          <ReasonPicker
            label="Motivo da alteração *"
            reasonKey={reasonKey}
            onKeyChange={setReasonKey}
            text={reasonText}
            onTextChange={setReasonText}
            textPlaceholder='Detalhe a correção (obrigatório para "Outro")'
          />
        </div>

        {error && (
          <div className="mt-3 flex items-center gap-1.5 text-xs text-rose-400">
            <AlertTriangle className="w-3.5 h-3.5" /> {error}
          </div>
        )}

        <button
          onClick={save}
          disabled={saving || !value || !reasonKey || (reasonKey === "other" && !reasonText.trim())}
          className="mt-4 w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 disabled:opacity-50 transition-colors min-h-[44px]"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? "Salvando..." : "Salvar ajuste"}
        </button>
      </div>
    </div>
  );
}