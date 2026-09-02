import React, { useEffect, useState } from "react";
import { Globe, Save, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import {
  COMMON_TIMEZONES, isValidTimezone, loadAppTimezone, saveAppTimezone, zonedTimeStr,
} from "@/lib/timezone";

const CUSTOM = "__custom__";

export default function TimezoneSettings() {
  const [tz, setTz] = useState(COMMON_TIMEZONES[0].value);
  const [custom, setCustom] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadAppTimezone().then((current) => {
      const isCommon = COMMON_TIMEZONES.some((t) => t.value === current);
      setTz(isCommon ? current : CUSTOM);
      setCustom(isCommon ? "" : current);
      setLoading(false);
    });
  }, []);

  const effective = tz === CUSTOM ? custom.trim() : tz;
  const valid = isValidTimezone(effective);

  async function save() {
    if (!valid) {
      setError("Fuso horário inválido. Use um identificador IANA (ex.: Europe/Lisbon).");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await saveAppTimezone(effective);
      setSaved(true);
      setTimeout(() => window.location.reload(), 900);
    } catch {
      setError("Não foi possível salvar. Verifique suas permissões.");
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 rounded-xl bg-indigo-500/15 flex items-center justify-center shrink-0">
          <Globe className="w-5 h-5 text-indigo-400" />
        </div>
        <div>
          <h2 className="text-base font-display font-semibold">Fuso horário oficial</h2>
          <p className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">
            Todas as datas, horários e cálculos usam este fuso — mesmo que gestores ou quiosques acessem de outro país.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)] mt-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando configuração...
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Fuso da operação</label>
              <select
                value={tz}
                onChange={(e) => { setTz(e.target.value); setError(""); }}
                className="mt-1.5 w-full px-4 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500"
              >
                {COMMON_TIMEZONES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
                <option value={CUSTOM}>Outro (identificador IANA)…</option>
              </select>
            </div>
            {tz === CUSTOM && (
              <div>
                <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">Identificador IANA</label>
                <input
                  value={custom}
                  onChange={(e) => { setCustom(e.target.value); setError(""); }}
                  placeholder="Ex.: Europe/Lisbon"
                  className="mt-1.5 w-full px-4 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm placeholder:text-[hsl(0_0%_45%)] focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}
          </div>

          <div className="text-xs text-[hsl(0_0%_63.9%)]">
            Prévia da hora atual neste fuso:{" "}
            <span className="text-white font-medium tabular-nums">
              {valid ? zonedTimeStr(new Date(), effective) : "—"}
            </span>
          </div>

          {error && (
            <div className="flex items-center gap-1.5 text-xs text-rose-400">
              <AlertTriangle className="w-3.5 h-3.5" /> {error}
            </div>
          )}
          {saved && (
            <div className="flex items-center gap-1.5 text-xs text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" /> Fuso salvo — recarregando o sistema...
            </div>
          )}

          <button
            onClick={save}
            disabled={saving || saved || !valid}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-h-[44px]"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? "Salvando..." : "Salvar fuso horário"}
          </button>
        </div>
      )}
    </div>
  );
}