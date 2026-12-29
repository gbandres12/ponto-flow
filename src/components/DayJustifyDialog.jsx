import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, X, Trash2, Pencil, Clock, ShieldOff, PartyPopper, AlertTriangle } from "lucide-react";
import ReasonPicker from "@/components/ReasonPicker";
import { expectedHoursForDay } from "@/lib/hourBankCalc";

function toMin(t) {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}
function minToTime(mins) {
  mins = ((mins % 1440) + 1440) % 1440;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
function computeHoursFromTimes(entry, lunchOut, lunchIn, exit) {
  const e = toMin(entry), lo = toMin(lunchOut), li = toMin(lunchIn), x = toMin(exit);
  if (e == null || x == null) return null;
  let mins;
  if (lo != null && li != null) mins = (lo - e) + (x - li);
  else mins = x - e;
  return Math.max(0, mins / 60);
}

const KINDS = [
  { k: "worked", label: "Trabalhou", color: "emerald" },
  { k: "falta", label: "Falta", color: "rose" },
  { k: "justified_absence", label: "Falta justificada", color: "sky" },
  { k: "ferias", label: "Férias", color: "indigo" },
  { k: "folga", label: "Folga", color: "amber" },
  { k: "folga_concedida", label: "Folga concedida", color: "amber" },
  { k: "feriado", label: "Feriado", color: "violet" },
];

export default function DayJustifyDialog({ employee, store, date, existing, initialKind = "worked", onClose, onSaved }) {
  const [kind, setKind] = useState(existing?.kind || initialKind);
  const [entryTime, setEntryTime] = useState(existing?.entry_time || "");
  const [lunchOut, setLunchOut] = useState(existing?.lunch_out_time || "");
  const [lunchIn, setLunchIn] = useState(existing?.lunch_in_time || "");
  const [exitTime, setExitTime] = useState(existing?.exit_time || "");
  const [hours, setHours] = useState(String(existing?.hours ?? 8));
  const [reason, setReason] = useState(existing?.reason || "");
  const [reasonKey, setReasonKey] = useState(existing?.adjustment_reason || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const k = existing?.kind || initialKind;
    setKind(k);
    setEntryTime(existing?.entry_time || "");
    setLunchOut(existing?.lunch_out_time || "");
    setLunchIn(existing?.lunch_in_time || "");
    setExitTime(existing?.exit_time || "");
    setHours(String(existing?.hours ?? 8));
    setReason(existing?.reason || "");
    setReasonKey(existing?.adjustment_reason || "");
    setError("");
  }, [existing, date, initialKind]);

  // Pré-preenche horários plausíveis para registros antigos sem tempos salvos
  useEffect(() => {
    if (kind === "worked" && !entryTime && !exitTime && existing?.hours) {
      const base = 8 * 60; // 08:00
      setEntryTime(minToTime(base));
      setExitTime(minToTime(base + (Number(existing.hours) || 0) * 60));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const computedHours = kind === "worked" ? computeHoursFromTimes(entryTime, lunchOut, lunchIn, exitTime) : null;

  async function handleSave() {
    if (!reasonKey) { setError("Selecione um motivo para a alteração."); return; }
    if (reasonKey === "other" && !reason.trim()) { setError("Descreva o motivo da alteração."); return; }
    setSaving(true);
    setError("");
    try {
      let finalHours = 0;
      if (kind === "worked") {
        finalHours = computedHours != null ? Number(computedHours.toFixed(2)) : (Number(hours) || 0);
      }
      const payload = {
        employee_id: employee.id,
        employee_name: employee.full_name,
        store_id: employee.store_id || store?.id,
        store_name: employee.store_name || store?.name || "—",
        date,
        kind,
        hours: finalHours,
        entry_time: kind === "worked" ? entryTime || null : null,
        lunch_out_time: kind === "worked" ? lunchOut || null : null,
        lunch_in_time: kind === "worked" ? lunchIn || null : null,
        exit_time: kind === "worked" ? exitTime || null : null,
        adjustment_reason: reasonKey,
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
  const suspended = kind === "justified_absence" || kind === "ferias";
  const holidayKind = kind === "feriado";
  const debited = kind === "folga";
  const expectedHours = expectedHoursForDay(store, new Date(date + "T00:00").getDay(), date);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" onClick={onClose}>
      <div className="relative max-w-lg w-full rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-5" onClick={(e) => e.stopPropagation()}>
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
          <div className="grid grid-cols-3 gap-2">
            {KINDS.map((k) => (
              <button
                key={k.k}
                onClick={() => setKind(k.k)}
                className={`px-1.5 py-3 rounded-xl text-xs font-medium transition-colors min-h-[44px] ${
                  kind === k.k
                    ? k.color === "emerald" ? "bg-emerald-500 text-white"
                      : k.color === "rose" ? "bg-rose-500 text-white"
                      : k.color === "sky" ? "bg-sky-500 text-white"
                      : k.color === "amber" ? "bg-amber-500 text-white"
                      : k.color === "violet" ? "bg-violet-500 text-white"
                      : "bg-indigo-500 text-white"
                    : "bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          {kind === "worked" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <TimeField label="Entrada" value={entryTime} onChange={setEntryTime} />
                <TimeField label="Saída almoço" value={lunchOut} onChange={setLunchOut} />
                <TimeField label="Volta almoço" value={lunchIn} onChange={setLunchIn} />
                <TimeField label="Saída final" value={exitTime} onChange={setExitTime} />
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] px-3 py-2.5">
                <span className="text-xs text-[hsl(0_0%_63.9%)] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Total apurado
                </span>
                <span className="text-sm font-semibold tabular-nums">
                  {computedHours != null ? `${computedHours.toFixed(2)}h` : "—"}
                </span>
              </div>
              <p className="text-[11px] text-[hsl(0_0%_45%)]">Será descontada a jornada esperada de {expectedHours}h para o saldo do banco de horas.</p>
            </div>
          )}

          {suspended && (
            <div className="flex items-start gap-2.5 rounded-xl bg-sky-500/10 border border-sky-500/20 px-3 py-3">
              <ShieldOff className="w-4 h-4 text-sky-400 mt-0.5 shrink-0" />
              <div className="text-xs text-sky-300">
                <div className="font-medium">{kind === "ferias" ? "Férias — dia suspenso do cálculo" : "Falta justificada — dia suspenso do cálculo"}</div>
                <div className="text-sky-400/80 mt-0.5">Não debita a jornada esperada de 8h no histórico da movimentação.</div>
              </div>
            </div>
          )}

          {holidayKind && (
            <div className="flex items-start gap-2.5 rounded-xl bg-violet-500/10 border border-violet-500/20 px-3 py-3">
              <PartyPopper className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
              <div className="text-xs text-violet-300">
                <div className="font-medium">Feriado — ninguém é debitado</div>
                <div className="text-violet-400/80 mt-0.5">
                  Quem não veio não perde horas. Quem trabalhou deve ser lançado como "Trabalhou": as horas entram destacadas para pagamento à parte.
                </div>
              </div>
            </div>
          )}

          {debited && (
            <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-3">
              <Clock className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
              <div className="text-xs text-amber-300">
                <div className="font-medium">Folga — debita a jornada esperada</div>
                <div className="text-amber-400/80 mt-0.5">Debita a jornada esperada de {expectedHours}h no histórico da movimentação.</div>
              </div>
            </div>
          )}

          {kind === "falta" && (
            <div className="flex items-start gap-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 px-3 py-3">
              <AlertTriangle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
              <div className="text-xs text-rose-300">
                <div className="font-medium">Falta não justificada — debita a jornada esperada</div>
                <div className="text-rose-400/80 mt-0.5">Desconta {expectedHours}h do banco de horas e conta como falta no relatório de frequência.</div>
              </div>
            </div>
          )}

          <ReasonPicker
            label="Motivo da alteração *"
            reasonKey={reasonKey}
            onKeyChange={setReasonKey}
            text={reason}
            onTextChange={setReason}
            textPlaceholder={kind === "worked" ? 'Detalhe a correção (obrigatório para "Outro")' : kind === "falta" ? "Ex.: não compareceu e não apresentou justificativa" : "Ex.: férias gozadas / falta justificada conforme ficha"}
          />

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
              disabled={saving || (kind === "worked" && computedHours == null) || !reasonKey || (reasonKey === "other" && !reason.trim())}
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

function TimeField({ label, value, onChange }) {
  return (
    <div>
      <label className="text-xs text-[hsl(0_0%_63.9%)] mb-1.5 block">{label}</label>
      <input
        type="time"
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm tabular-nums focus:outline-none focus:border-indigo-500"
      />
    </div>
  );
}