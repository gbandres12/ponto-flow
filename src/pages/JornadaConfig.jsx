import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Clock, Loader2, Check, Plus, X, Building2, RotateCcw, Save, Moon, Gift } from "lucide-react";
import {
  WEEK_DAYS,
  shiftHours,
  expectedHoursForDay,
  weeklyExpectedHours,
  defaultWeeklySchedule,
} from "@/lib/hourBankCalc";

const DAY_LABELS = {
  sunday: "Domingo",
  monday: "Segunda",
  tuesday: "Terça",
  wednesday: "Quarta",
  thursday: "Quinta",
  friday: "Sexta",
  saturday: "Sábado",
};
const DAY_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

function dowIndex(name) {
  return WEEK_DAYS.indexOf(name);
}

function normalizeSchedule(s) {
  const base = defaultWeeklySchedule();
  if (!s) return base;
  const out = {};
  for (const d of WEEK_DAYS) {
    const cfg = s[d] || base[d];
    out[d] = {
      workday: !!cfg.workday,
      shifts: Array.isArray(cfg.shifts) ? cfg.shifts.map((sh) => ({ ...sh })) : [],
    };
  }
  return out;
}

function buildScheduleToSave(sched, nightCompensationEnabled) {
  const out = {};
  for (const d of WEEK_DAYS) {
    const cfg = sched[d];
    const shifts = cfg.workday ? cfg.shifts : [];
    // Com night compensation: o turno noturno (que cruza a meia-noite) é extra —
    // não conta nas horas esperadas do dia, só no saldo se o funcionário trabalhar.
    const dayShifts = nightCompensationEnabled
      ? shifts.filter((sh) => !(sh.start && sh.end && sh.end < sh.start))
      : shifts;
    const hours = cfg.workday ? dayShifts.reduce((s, sh) => s + shiftHours(sh), 0) : 0;
    out[d] = {
      workday: cfg.workday,
      shifts,
      expected_hours: Number(hours.toFixed(2)),
    };
  }
  return out;
}

const inputCls = "w-full px-2.5 py-2 rounded-lg bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-sm tabular-nums focus:outline-none focus:border-indigo-500 min-h-[40px]";

export default function JornadaConfig() {
  const [params, setParams] = useSearchParams();
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [schedule, setSchedule] = useState(defaultWeeklySchedule());
  const [nightEnabled, setNightEnabled] = useState(false);
  const [nightRate, setNightRate] = useState("");
  const [nightCompEnabled, setNightCompEnabled] = useState(false);
  const [fortnightBonusEnabled, setFortnightBonusEnabled] = useState(false);
  const [fortnightBonusAmount, setFortnightBonusAmount] = useState("100");
  const [selectedId, setSelectedId] = useState(params.get("loja") || "");

  useEffect(() => {
    (async () => {
      try {
        const sts = await base44.entities.Store.list("name");
        setStores(sts);
        if (!selectedId && sts.length) setSelectedId(sts[0].id);
      } catch {}
      setLoading(false);
    })();
  }, []);

  const selectedStore = useMemo(() => stores.find((s) => s.id === selectedId) || null, [stores, selectedId]);

  useEffect(() => {
    if (selectedStore) {
      setSchedule(normalizeSchedule(selectedStore.weekly_schedule));
      setNightEnabled(!!selectedStore.night_shift_enabled);
      const r = Number(selectedStore.night_shift_rate);
      setNightRate(Number.isFinite(r) && r > 0 ? String(r) : "");
      setNightCompEnabled(!!selectedStore.night_compensation_enabled);
      setFortnightBonusEnabled(!!selectedStore.fortnight_bonus_enabled);
      const ba = Number(selectedStore.fortnight_bonus_amount);
      setFortnightBonusAmount(Number.isFinite(ba) && ba > 0 ? String(ba) : "100");
    }
  }, [selectedId]);

  useEffect(() => {
    if (selectedId && params.get("loja") !== selectedId) {
      setParams({ loja: selectedId }, { replace: true });
    }
  }, [selectedId]);

  function updateDay(day, patch) {
    setSchedule((prev) => ({ ...prev, [day]: { ...prev[day], ...patch } }));
  }

  function updateShift(day, idx, patch) {
    setSchedule((prev) => {
      const shifts = [...prev[day].shifts];
      shifts[idx] = { ...shifts[idx], ...patch };
      return { ...prev, [day]: { ...prev[day], shifts } };
    });
  }

  function addShift(day) {
    setSchedule((prev) => ({
      ...prev,
      [day]: { ...prev[day], shifts: [...prev[day].shifts, { start: "", end: "" }] },
    }));
  }

  function removeShift(day, idx) {
    setSchedule((prev) => ({
      ...prev,
      [day]: { ...prev[day], shifts: prev[day].shifts.filter((_, i) => i !== idx) },
    }));
  }

  // Ativa/desativa o turno noturno da loja. Os horários do turno (inclusive
  // os que terminam de madrugada, ex.: 22:00 → 01:00) são definidos
  // livremente no cartão de cada dia.
  function toggleNight() {
    setNightEnabled((v) => !v);
  }

  function applyDefault() {
    setSchedule(defaultWeeklySchedule());
  }

  async function save() {
    if (!selectedStore) return;
    setSaving(true);
    setSaved(false);
    try {
      const toSave = buildScheduleToSave(schedule, nightCompEnabled);
      const weekdayExpected = toSave.monday.expected_hours || 0;
      const patch = {
        weekly_schedule: toSave,
        daily_hours: weekdayExpected,
        works_saturday: toSave.saturday.workday,
      };
      // Turno noturno: campo isolado nesta loja — nunca altera as demais.
      // Só onde o turno está ativo é que a taxa diferenciada entra no cálculo.
      patch.night_shift_enabled = nightEnabled;
      patch.night_shift_rate = nightRate === "" ? null : Number(nightRate);
      patch.night_compensation_enabled = nightCompEnabled;
      patch.fortnight_bonus_enabled = fortnightBonusEnabled;
      patch.fortnight_bonus_amount = fortnightBonusEnabled ? Number(fortnightBonusAmount) || 100 : null;
      await base44.entities.Store.update(selectedStore.id, patch);
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    } catch (err) {
      toast({
        title: "Não foi possível salvar a jornada da loja",
        description: err?.message || "Verifique se esta loja está vinculada ao seu usuário.",
        variant: "destructive",
      });
    }
    setSaving(false);
  }

  const totalWeekly = useMemo(() => {
    const fake = { weekly_schedule: buildScheduleToSave(schedule) };
    return weeklyExpectedHours(fake);
  }, [schedule]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
        <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
      </div>
    );
  }

  if (stores.length === 0) {
    return (
      <div className="space-y-6">
        <Header />
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-10 text-center">
          <Building2 className="w-10 h-10 mx-auto mb-3 text-[hsl(0_0%_45%)]" />
          <p className="text-sm text-[hsl(0_0%_63.9%)]">Cadastre uma loja antes de configurar a jornada.</p>
          <Link to="/lojas" className="inline-flex items-center gap-1.5 mt-4 text-sm text-indigo-300 hover:text-indigo-200">
            Ir para Lojas →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Header />

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] shrink-0 flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5" /> Loja
        </label>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="flex-1 max-w-sm px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500 min-h-[44px]"
        >
          {stores.map((s) => (
            <option key={s.id} value={s.id}>{s.code ? `${s.code} — ` : ""}{s.name}</option>
          ))}
        </select>
        <div className="flex items-center gap-2 ml-auto">
          <span className="text-xs text-[hsl(0_0%_63.9%)]">Total semanal</span>
          <span className="text-lg font-display font-semibold tabular-nums text-indigo-300">{totalWeekly.toFixed(1)}h</span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={applyDefault}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-xs font-medium text-[hsl(0_0%_63.9%)] hover:text-white hover:border-indigo-500/40 transition-colors min-h-[40px]"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Aplicar padrão (seg-sex 8h + sábado manhã/tarde)
        </button>
        <Link
          to="/escalas-em-massa"
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-xs font-medium text-[hsl(0_0%_63.9%)] hover:text-white hover:border-indigo-500/40 transition-colors min-h-[40px]"
        >
          <Building2 className="w-3.5 h-3.5" /> Aplicar em várias lojas
        </Link>
      </div>

      <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium text-indigo-300">
              <Moon className="w-4 h-4 shrink-0" /> Turno que termina de madrugada
            </div>
            <p className="text-xs text-[hsl(0_0%_63.9%)] mt-1 leading-relaxed">
              Ative se esta loja tem turno que cruza a meia-noite (ex.: termina às 01:00). Defina os horários do turno no cartão do dia correspondente — as batidas após a meia-noite (até 05:59) contam para a jornada do dia anterior. O valor diferenciado da extra noturna vale só nesta loja.
            </p>
          </div>
            <button
              type="button"
              onClick={toggleNight}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors shrink-0 min-h-[44px] ${
                nightEnabled
                  ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                  : "bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"
              }`}
            >
              <span className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${nightEnabled ? "bg-indigo-500" : "bg-[hsl(0_0%_20%)]"}`}>
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${nightEnabled ? "left-[18px]" : "left-0.5"}`} />
              </span>
            {nightEnabled ? "Ativo" : "Inativo"}
          </button>
        </div>
        {nightEnabled && (
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <label className="w-full sm:max-w-[220px]">
              <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1">Valor especial por hora extra (R$)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={nightRate}
                onChange={(e) => setNightRate(e.target.value)}
                placeholder="A definir"
                className={inputCls}
              />
            </label>
            <span className="text-xs text-[hsl(0_0%_45%)] leading-relaxed">
              {nightRate === "" ? "Taxa pendente — o fechamento marca as horas como pendentes." : `Horas extras do turno noturno serão pagas a R$ ${nightRate}/h.`}
              {" "}Os horários do turno ficam no cartão do dia da jornada.
            </span>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-violet-500/30 bg-violet-500/5 p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium text-violet-300">
              <Moon className="w-4 h-4 shrink-0" /> Compensação de turno noturno
            </div>
            <p className="text-xs text-[hsl(0_0%_63.9%)] mt-1 leading-relaxed">
              Terça com turno noturno → folga na quarta. Sexta com turno noturno → meio sábado pago (metade do "dia especial" do funcionário). Só nesta loja.
            </p>
          </div>
          <button type="button" onClick={() => setNightCompEnabled((v) => !v)} className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors shrink-0 min-h-[44px] ${nightCompEnabled ? "bg-violet-500/15 text-violet-300 border border-violet-500/30" : "bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"}`}>
            <span className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${nightCompEnabled ? "bg-violet-500" : "bg-[hsl(0_0%_20%)]"}`}>
              <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${nightCompEnabled ? "left-[18px]" : "left-0.5"}`} />
            </span>
            {nightCompEnabled ? "Ativo" : "Inativo"}
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium text-amber-300">
              <Gift className="w-4 h-4 shrink-0" /> Bônus quinzenal
            </div>
            <p className="text-xs text-[hsl(0_0%_63.9%)] mt-1 leading-relaxed">
              Funcionário sem faltas e sem atraso acima de 15 min em qualquer dia da quinzena ganha o bônus. Atraso é diário (não acumulado). Só nesta loja.
            </p>
          </div>
          <button type="button" onClick={() => setFortnightBonusEnabled((v) => !v)} className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors shrink-0 min-h-[44px] ${fortnightBonusEnabled ? "bg-amber-500/15 text-amber-300 border border-amber-500/30" : "bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"}`}>
            <span className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${fortnightBonusEnabled ? "bg-amber-500" : "bg-[hsl(0_0%_20%)]"}`}>
              <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${fortnightBonusEnabled ? "left-[18px]" : "left-0.5"}`} />
            </span>
            {fortnightBonusEnabled ? "Ativo" : "Inativo"}
          </button>
        </div>
        {fortnightBonusEnabled && (
          <label className="block max-w-[220px]">
            <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1">Valor do bônus (R$)</span>
            <input type="number" step="0.01" min="0" value={fortnightBonusAmount} onChange={(e) => setFortnightBonusAmount(e.target.value)} placeholder="100" className={inputCls} />
          </label>
        )}
      </div>

      <div className="space-y-3">
        {DAY_ORDER.map((day) => {
          const cfg = schedule[day];
          const dow = dowIndex(day);
          const dayHours = cfg.workday ? cfg.shifts.reduce((s, sh) => s + shiftHours(sh), 0) : 0;
          const isWeekend = dow === 0 || dow === 6;
          return (
            <div key={day} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => updateDay(day, { workday: !cfg.workday })}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${
                      cfg.workday
                        ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                        : "bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"
                    }`}
                  >
                    <span className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${cfg.workday ? "bg-indigo-500" : "bg-[hsl(0_0%_20%)]"}`}>
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${cfg.workday ? "left-[18px]" : "left-0.5"}`} />
                    </span>
                    {DAY_LABELS[day]}
                  </button>
                  {isWeekend && (
                    <span className="text-[10px] uppercase tracking-wider text-[hsl(0_0%_45%)]">fim de semana</span>
                  )}
                </div>
                {cfg.workday ? (
                  <span className="text-sm font-medium tabular-nums text-emerald-400">{dayHours.toFixed(1)}h</span>
                ) : (
                  <span className="text-xs text-[hsl(0_0%_45%)]">Folga</span>
                )}
              </div>

              {cfg.workday && (
                <div className="mt-3 space-y-2">
                  {cfg.shifts.length === 0 && (
                    <p className="text-xs text-amber-400 px-1">Nenhum turno cadastrado — adicione um turno para computar horas.</p>
                  )}
                  {cfg.shifts.map((sh, idx) => (
                    <div key={idx} className="rounded-xl bg-[hsl(0_0%_5%)] border border-[hsl(0_0%_10%)] p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-medium text-[hsl(0_0%_63.9%)]">Turno {idx + 1}</span>
                        {sh.start && sh.end && sh.end < sh.start && (
                          <span className="text-[10px] text-indigo-300">· cruza a meia-noite</span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeShift(day, idx)}
                          className="p-1.5 rounded-lg hover:bg-rose-500/10 text-[hsl(0_0%_63.9%)] hover:text-rose-400 transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <ShiftField label="Entrada">
                          <input type="time" value={sh.start || ""} onChange={(e) => updateShift(day, idx, { start: e.target.value })} className={inputCls} />
                        </ShiftField>
                        <ShiftField label="Saída">
                          <input type="time" value={sh.end || ""} onChange={(e) => updateShift(day, idx, { end: e.target.value })} className={inputCls} />
                        </ShiftField>
                        <ShiftField label="Início intervalo">
                          <input type="time" value={sh.break_start || ""} onChange={(e) => updateShift(day, idx, { break_start: e.target.value })} className={inputCls} />
                        </ShiftField>
                        <ShiftField label="Fim intervalo">
                          <input type="time" value={sh.break_end || ""} onChange={(e) => updateShift(day, idx, { break_end: e.target.value })} className={inputCls} />
                        </ShiftField>
                      </div>
                      <div className="text-[11px] text-[hsl(0_0%_45%)] mt-1.5">
                        {shiftHours(sh).toFixed(2)}h líquidas
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => addShift(day)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-[hsl(0_0%_20%)] text-xs font-medium text-[hsl(0_0%_63.9%)] hover:text-indigo-300 hover:border-indigo-500/40 transition-colors min-h-[40px]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Adicionar turno
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-3 sticky bottom-4">
        <button
          onClick={save}
          disabled={saving || !selectedStore}
          className="flex items-center gap-2 px-5 py-3 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-60 transition-colors min-h-[44px] shadow-lg shadow-indigo-500/20"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          {saving ? "Salvando..." : saved ? "Jornada salva" : "Salvar jornada"}
        </button>
        <Link to="/banco-horas" className="text-sm text-[hsl(0_0%_63.9%)] hover:text-white transition-colors">
          Ver Banco de Horas →
        </Link>
      </div>
    </div>
  );
}

function Header() {
  return (
    <div>
      <h1 className="text-2xl font-display font-semibold tracking-tight">Jornada Semanal</h1>
      <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">
        Defina os horários de cada dia da loja, inclusive o sábado dividido em turnos. O banco de horas usa estes horários como meta diária.
      </p>
    </div>
  );
}

function ShiftField({ label, children }) {
  return (
    <label className="block">
      <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1">{label}</span>
      {children}
    </label>
  );
}