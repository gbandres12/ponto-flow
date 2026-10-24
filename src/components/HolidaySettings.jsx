import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Plus, Trash2, PartyPopper, Sparkles, Building2, Repeat, X } from "lucide-react";
import { zonedTodayStr } from "@/lib/timezone";

// Domingo de Páscoa (algoritmo de Meeus) — base para as datas móveis
// (Carnaval, Sexta-feira Santa, Corpus Christi).
function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function addDaysISO(date, n) {
  return new Date(date.getTime() + n * 86400000).toISOString().slice(0, 10);
}

// Feriados nacionais do ano: fixos (repetem todo ano) + móveis via Páscoa.
export function nationalHolidays(year) {
  const easter = easterSunday(year);
  const fixed = [
    ["01-01", "Confraternização Universal"],
    ["04-21", "Tiradentes"],
    ["05-01", "Dia do Trabalho"],
    ["09-07", "Independência do Brasil"],
    ["10-12", "Nossa Senhora Aparecida"],
    ["11-02", "Finados"],
    ["11-15", "Proclamação da República"],
    ["11-20", "Consciência Negra"],
    ["12-25", "Natal"],
  ];
  const list = fixed.map(([md, name]) => ({ date: `${year}-${md}`, name, recurring: true }));
  list.push(
    { date: addDaysISO(easter, -47), name: "Carnaval", recurring: false },
    { date: addDaysISO(easter, -2), name: "Sexta-feira Santa", recurring: false },
    { date: addDaysISO(easter, 60), name: "Corpus Christi", recurring: false },
  );
  return list;
}

function fmtDate(dateStr) {
  const [y, m, d] = (dateStr || "").split("-");
  return `${d}/${m}/${y}`;
}

export default function HolidaySettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [holidays, setHolidays] = useState([]);
  const [stores, setStores] = useState([]);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [recurring, setRecurring] = useState(false);
  const [allStoresMode, setAllStoresMode] = useState(true);
  const [storeIds, setStoreIds] = useState([]);
  const [year, setYear] = useState(() => zonedTodayStr().slice(0, 4));
  const [message, setMessage] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [hol, sts] = await Promise.all([
          base44.entities.Holiday.list("date", 1000),
          base44.entities.Store.list("name").catch(() => []),
        ]);
        setHolidays(hol);
        setStores(sts);
      } catch {}
      setLoading(false);
    })();
  }, []);

  // Já cadastrado? Casa por data exata ou, para recorrentes, pelo dia/mês.
  function exists(h) {
    return holidays.some(
      (x) =>
        (x.store_id || "") === (h.store_id || "") &&
        (x.date === h.date || (x.recurring && String(x.date).slice(5) === String(h.date).slice(5)))
    );
  }

  async function addHoliday() {
    if (!date || !name.trim()) {
      setMessage("Informe a data e o nome do feriado.");
      return;
    }
    if (!allStoresMode && storeIds.length === 0) {
      setMessage("Selecione ao menos uma loja (ou use \u201cTodas as lojas\u201d).");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      if (allStoresMode) {
        const created = await base44.entities.Holiday.create({
          date,
          name: name.trim(),
          recurring,
          store_id: null,
          store_name: null,
        });
        setHolidays((prev) => [...prev, created]);
        setMessage("Feriado cadastrado para todas as lojas.");
      } else {
        // Uma gravação por loja selecionada: o cálculo casa o feriado pela
        // store_id do funcionário, então cada loja precisa do seu registro.
        const created = await base44.entities.Holiday.bulkCreate(
          storeIds.map((id) => ({
            date,
            name: name.trim(),
            recurring,
            store_id: id,
            store_name: stores.find((s) => s.id === id)?.name || "",
          }))
        );
        setHolidays((prev) => [...prev, ...created]);
        setMessage(`Feriado cadastrado para ${storeIds.length} loja(s).`);
      }
      setDate("");
      setName("");
      setRecurring(false);
      setStoreIds([]);
      setAllStoresMode(true);
    } catch {
      setMessage("Não foi possível salvar o feriado.");
    }
    setSaving(false);
  }

  async function removeHoliday(id) {
    setSaving(true);
    try {
      await base44.entities.Holiday.delete(id);
      setHolidays((prev) => prev.filter((h) => h.id !== id));
    } catch {
      setMessage("Não foi possível remover o feriado.");
    }
    setSaving(false);
  }

  async function fillNational() {
    const y = Number(year);
    if (!Number.isInteger(y) || y < 2000 || y > 2100) {
      setMessage("Informe um ano válido.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const toAdd = nationalHolidays(y).filter((h) => !exists(h));
      if (toAdd.length === 0) {
        setMessage(`Os feriados nacionais de ${y} já estão cadastrados.`);
      } else {
        const created = await base44.entities.Holiday.bulkCreate(toAdd);
        setHolidays((prev) => [...prev, ...created]);
        setMessage(`${toAdd.length} feriado(s) nacional(is) de ${y} cadastrado(s).`);
      }
    } catch {
      setMessage("Não foi possível preencher os feriados nacionais.");
    }
    setSaving(false);
  }

  const inputCls =
    "w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500 min-h-[44px]";
  const sorted = [...holidays].sort((a, b) => (a.date || "").localeCompare(b.date || ""));

  return (
    <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center shrink-0">
          <PartyPopper className="w-4 h-4 text-violet-400" />
        </div>
        <div>
          <h2 className="text-base font-display font-semibold">Feriados</h2>
          <p className="text-xs text-[hsl(0_0%_63.9%)]">
            No feriado ninguém é debitado; quem trabalha ganha as horas à parte.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          type="number"
          value={year}
          onChange={(e) => setYear(e.target.value)}
          aria-label="Ano"
          className={`${inputCls} w-24`}
        />
        <button
          onClick={fillNational}
          disabled={saving || loading}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-500 text-white text-sm font-medium hover:bg-violet-400 disabled:opacity-50 transition-colors min-h-[44px]"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          Preencher feriados nacionais
        </button>
        <span className="text-[11px] text-[hsl(0_0%_45%)]">Fixos + Carnaval, Sexta-feira Santa e Corpus Christi</span>
      </div>

      <div className="mt-3 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
        <label className="block">
          <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1">Data</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </label>
        <label className="block col-span-2">
          <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1">Nome</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Aniversário da cidade"
            className={inputCls}
          />
        </label>
        <label className="block">
          <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1">Lojas</span>
          <select
            value={allStoresMode ? "__all__" : ""}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "__all__") {
                setAllStoresMode(true);
                setStoreIds([]);
              } else if (v) {
                setAllStoresMode(false);
                setStoreIds((prev) => (prev.includes(v) ? prev : [...prev, v]));
              }
            }}
            className={inputCls}
          >
            <option value="__all__">Todas as lojas</option>
            <option value="">Adicionar loja...</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id} disabled={storeIds.includes(s.id)}>
                {s.name}
              </option>
            ))}
          </select>
          {!allStoresMode && (
            <span className="block mt-1.5 text-[11px] text-[hsl(0_0%_45%)]">
              {storeIds.length > 0
                ? `${storeIds.length} loja(s) selecionada(s)`
                : "Nenhuma loja selecionada"}
            </span>
          )}
        </label>
        <label className="flex items-center gap-2 px-1 pb-3 text-xs text-[hsl(0_0%_63.9%)] min-h-[44px]">
          <input
            type="checkbox"
            checked={recurring}
            onChange={(e) => setRecurring(e.target.checked)}
            className="w-4 h-4 accent-violet-500"
          />
          Repete todo ano
        </label>
        <button
          onClick={addHoliday}
          disabled={saving || loading}
          className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-50 transition-colors min-h-[44px]"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Adicionar
        </button>
      </div>

      {!allStoresMode && storeIds.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-3">
          {storeIds.map((id) => {
            const st = stores.find((s) => s.id === id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => setStoreIds((prev) => prev.filter((x) => x !== id))}
                title="Remover loja da seleção"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-500/15 text-violet-300 text-xs font-medium hover:bg-rose-500/15 hover:text-rose-300 transition-colors min-h-[32px]"
              >
                <Building2 className="w-3 h-3 shrink-0" /> <span className="truncate max-w-[180px]">{st?.name || id}</span>
                <X className="w-3 h-3 shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      {message && <p className="text-xs text-[hsl(0_0%_63.9%)] mt-2">{message}</p>}

      <div className="mt-4 rounded-xl border border-[hsl(0_0%_14.9%)] divide-y divide-[hsl(0_0%_10%)] overflow-hidden">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-[hsl(0_0%_63.9%)] p-4">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Carregando feriados...
          </div>
        ) : sorted.length === 0 ? (
          <div className="p-6 text-center text-xs text-[hsl(0_0%_63.9%)]">
            Nenhum feriado cadastrado — use o preenchimento automático dos nacionais ou adicione manualmente.
          </div>
        ) : (
          sorted.map((h) => (
            <div key={h.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="text-sm tabular-nums w-24 shrink-0">{fmtDate(h.date)}</span>
              <span className="text-sm flex-1 truncate">{h.name}</span>
              {h.recurring && (
                <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-violet-500/15 text-violet-400 shrink-0">
                  <Repeat className="w-3 h-3" /> Todo ano
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] shrink-0">
                <Building2 className="w-3 h-3" /> {h.store_id ? h.store_name || "Loja específica" : "Todas as lojas"}
              </span>
              <button
                onClick={() => removeHoliday(h.id)}
                disabled={saving}
                title="Remover feriado"
                className="p-2 rounded-lg hover:bg-rose-500/10 text-[hsl(0_0%_63.9%)] hover:text-rose-400 transition-colors shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}