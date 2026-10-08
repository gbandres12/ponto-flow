import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, X, Save, AlertTriangle } from "lucide-react";
import { punchMeta, PUNCH_SEQUENCE } from "@/lib/punchTypes";
import ReasonPicker from "@/components/ReasonPicker";
import { isoFromZonedInput, resolveStoreTz, zonedDateStr } from "@/lib/timezone";
import { punchWorkDate } from "@/lib/nightShift";

export default function PunchAddDialog({ employee, store, date, punchType, onClose, onSaved }) {
  const [type, setType] = useState(punchType || "entry");
  const [value, setValue] = useState(`${date}T12:00`);
  const [reasonKey, setReasonKey] = useState("");
  const [reasonText, setReasonText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!employee) return null;

  async function save() {
    if (!value) return;
    if (!reasonKey) { setError("Selecione um motivo para a alteração."); return; }
    if (reasonKey === "other" && !reasonText.trim()) { setError("Descreva o motivo da alteração."); return; }
    setSaving(true);
    setError("");
    try {
      const tz = resolveStoreTz(store);
      const iso = isoFromZonedInput(value, tz);
      if (!iso) { setError("Data e hora inválidas."); setSaving(false); return; }
      const wd = punchWorkDate(iso, store, tz);
      // Guarda anti-duplicidade: mesma marcação já registrada a menos de
      // 3 minutos desse horário no mesmo dia — impede duplicar por engano.
      const existing = await base44.entities.PunchRecord.filter({ employee_id: employee.id, work_date: wd });
      const dup = (existing.items || existing).find(
        (r) => r.punch_type === type && Math.abs(new Date(r.timestamp) - new Date(iso)) < 3 * 60000
      );
      if (dup) {
        setError("Já existe essa mesma marcação a menos de 3 minutos desse horário. Confira no histórico antes de incluir.");
        setSaving(false);
        return;
      }
      const created = await base44.entities.PunchRecord.create({
        employee_id: employee.id,
        employee_name: employee.full_name,
        store_id: employee.store_id || store?.id,
        store_name: employee.store_name || store?.name || "—",
        punch_type: type,
        timestamp: iso,
        // Turno noturno: marcação de madrugada pertence à jornada anterior.
        work_date: punchWorkDate(iso, store, tz),
        edit_reason_key: reasonKey,
        edit_reason: reasonText.trim(),
      });
      onSaved && onSaved(created);
      onClose && onClose();
    } catch {
      setError("Não foi possível salvar. Verifique suas permissões.");
    }
    setSaving(false);
  }

  const dateLabel = new Date(date + "T00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" onClick={onClose}>
      <div className="relative max-w-md w-full rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="text-sm font-medium">Adicionar marcação</div>
            <div className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">{employee.full_name} · {dateLabel}</div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Tipo de marcação</label>
            <div className="grid grid-cols-2 gap-2 mt-1.5">
              {PUNCH_SEQUENCE.map((pt) => {
                const m = punchMeta(pt);
                const on = type === pt;
                return (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => setType(pt)}
                    className={`px-3 py-2.5 rounded-xl text-xs font-medium transition-colors min-h-[44px] ${on ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Data e hora</label>
            <input
              type="datetime-local"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="mt-1.5 w-full px-4 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500"
            />
          </div>

          <ReasonPicker
            label="Motivo da alteração *"
            reasonKey={reasonKey}
            onKeyChange={setReasonKey}
            text={reasonText}
            onTextChange={setReasonText}
            textPlaceholder='Detalhe a inclusão (obrigatório para "Outro")'
          />

          {error && (
            <div className="flex items-center gap-1.5 text-xs text-rose-400">
              <AlertTriangle className="w-3.5 h-3.5" /> {error}
            </div>
          )}

          <button
            onClick={save}
            disabled={saving || !value || !reasonKey || (reasonKey === "other" && !reasonText.trim())}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 disabled:opacity-50 transition-colors min-h-[44px]"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? "Salvando..." : "Adicionar marcação"}
          </button>
        </div>
      </div>
    </div>
  );
}