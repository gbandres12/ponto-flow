import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, X, Trash2, Pencil } from "lucide-react";

export default function DayJustifyDialog({ employee, store, date, existing, onClose, onSaved }) {
  const [kind, setKind] = useState(existing?.kind || "worked");
  const [hours, setHours] = useState(String(existing?.hours ?? 8));
  const [reason, setReason] = useState(existing?.reason || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setKind(existing?.kind || "worked");
    setHours(String(existing?.hours ?? 8));
    setReason(existing?.reason || "");
    setError("");
  }, [existing, date]);

  async function handleSave() {
    setSaving(true);
    setError("");
    try {
      const payload = {
        employee_id: employee.id,
        employee_name: employee.full_name,
        store_id: employee.store_id || store?.id,
        store_name: employee.store_name || store?.name || "—",
        date,
        kind,
        hours: kind === "worked" ? Number(hours) || 0 : 0,
        reason: reason.trim(),
      };
      if (existing?.id) {
        const upd = await base44.entities.DayAdjustment.update(existing.id, payload);
        onSaved(upd);
      } else {
        const created = await base44.entities.DayAdjustment.create(payload);
        onSaved(created);
      }
    } catch {
      setError("Não foi possível salvar. Verifique suas permissões.");
    }
    setSaving(false);
  }

  async function handleDelete() {
    if (!existing?.id) return;
    setSaving(true);
    setError("");
    try {
      await base44.entities.DayAdjustment.delete(existing.id);
      onSaved(null);
    } catch {
      setError("Não foi possível remover o ajuste.");
    }
    setSaving(false);
  }

  const dateLabel = new Date(date + "T00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" onClick={onClose}>
      <div className="relative max-w-md w-full rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 flex items-center justify-center">
              <Pencil className="w-4 h-4 text-indigo-400" />
            </div>
            <div>
              <div className="text-sm font-medium">Justificar dia</div>
              <div className="text-xs text-[hsl(0_0%_63.9%)]">{employee?.full_name} · {dateLabel}</div>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)]"><X className="w-4 h-4" /></button>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setKind("worked")}
              className={`px-3 py-3 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${kind === "worked" ? "bg-emerald-500 text-white" : "bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
            >
              Trabalhou (horas)
            </button>
            <button
              onClick={() => setKind("justified_absence")}
              className={`px-3 py-3 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${kind === "justified_absence" ? "bg-sky-500 text-white" : "bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
            >
              Falta justificada
            </button>
          </div>

          {kind === "worked" && (
            <div>
              <label className="text-xs text-[hsl(0_0%_63.9%)] mb-1.5 block">Horas trabalhadas no dia</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="24"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[11px] text-[hsl(0_0%_45%)] mt-1">Será descontada a jornada esperada de 8h para o saldo.</p>
            </div>
          )}

          <div>
            <label className="text-xs text-[hsl(0_0%_63.9%)] mb-1.5 block">Motivo / observação</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              placeholder={kind === "worked" ? "Ex.: batia ponto na ficha manual" : "Ex.: falta justificada conforme ficha de ponto"}
              className="w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm placeholder:text-[hsl(0_0%_45%)] focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>

          {error && <div className="text-xs text-rose-400">{error}</div>}

          <div className="flex gap-2">
            {existing?.id && (
              <button
                onClick={handleDelete}
                disabled={saving}
                className="px-4 py-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 text-sm font-medium hover:bg-rose-500/20 transition-colors min-h-[44px] flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" /> Remover
              </button>
            )}
            <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_14.9%)] transition-colors min-h-[44px]">
              Cancelar
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex-1 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-50 transition-colors min-h-[44px] flex items-center justify-center gap-2"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Salvar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}