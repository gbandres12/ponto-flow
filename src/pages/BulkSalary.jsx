import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Link } from "react-router-dom";
import { ArrowLeft, Building2, Loader2, Users, Check, AlertTriangle } from "lucide-react";
import { computeRates } from "@/lib/salaryCalc";

const fmtMoney = (v) =>
  Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const round2 = (n) => Math.round(n * 100) / 100;

const MODES = [
  { key: "percent", label: "Aumento %", hint: "10 = salário atual + 10%" },
  { key: "increase", label: "Acréscimo R$", hint: "Soma um valor fixo ao salário" },
  { key: "fixed", label: "Novo salário R$", hint: "Mesmo salário para todos" },
];

export default function BulkSalary() {
  const [stores, setStores] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState([]);
  const [mode, setMode] = useState("percent");
  const [value, setValue] = useState("");
  const [recomputeRates, setRecomputeRates] = useState(true);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [sts, emps] = await Promise.all([
        base44.entities.Store.list("name").catch(() => []),
        base44.entities.Employee.list("full_name", 1000).catch(() => []),
      ]);
      setStores(sts);
      setEmployees(emps);
    } catch {}
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const selectedSet = new Set(selected);

  function toggleStore(id) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const storeName = (id) => stores.find((s) => s.id === id)?.name || "—";

  const rows = useMemo(() => {
    const v = Number(value);
    if (!(v > 0) || selected.length === 0) return [];
    return employees
      .filter((e) => selectedSet.has(e.store_id) && (e.status || "active") === "active")
      .map((e) => {
        const base = Number(e.base_salary) || 0;
        if (mode !== "fixed" && base <= 0) return null;
        const next =
          mode === "fixed" ? v : mode === "percent" ? base * (1 + v / 100) : base + v;
        const nextBase = round2(next);
        const rates = computeRates(nextBase, e.additional_percent);
        return { emp: e, base, nextBase, ...rates };
      })
      .filter(Boolean)
      .sort((a, b) => (a.emp.full_name || "").localeCompare(b.emp.full_name || "", "pt-BR"));
  }, [employees, selected, mode, value]);

  const totalBefore = rows.reduce((s, r) => s + r.base, 0);
  const totalAfter = rows.reduce((s, r) => s + r.nextBase, 0);

  async function apply() {
    if (!rows.length) return;
    const ok = confirm(
      `Atualizar o salário de ${rows.length} funcionário(s) em ${selected.length} loja(s)?\n\n` +
        `Total mensal: ${fmtMoney(totalBefore)} → ${fmtMoney(totalAfter)}`
    );
    if (!ok) return;
    setSaving(true);
    try {
      await base44.entities.Employee.bulkUpdate(
        rows.map((r) => ({
          id: r.emp.id,
          base_salary: r.nextBase,
          ...(recomputeRates
            ? {
                hourly_rate: r.hourly_rate || null,
                overtime_rate: r.overtime_rate || null,
              }
            : {}),
        }))
      );
      toast({
        title: "Salários atualizados",
        description: `${rows.length} funcionário(s) em ${selected.length} loja(s).`,
      });
      setValue("");
      await load();
    } catch (err) {
      toast({
        title: "Não foi possível atualizar",
        description: err?.message || "Verifique suas permissões nestas lojas.",
        variant: "destructive",
      });
    }
    setSaving(false);
  }

  const inputCls =
    "w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500 min-h-[44px]";

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <Link
            to="/funcionarios"
            className="inline-flex items-center gap-1.5 text-xs text-[hsl(0_0%_63.9%)] hover:text-white mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Funcionários
          </Link>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Salários em massa</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">
            Ajuste o salário base de todos os funcionários ativos das lojas selecionadas.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
        </div>
      ) : (
        <>
          {/* Lojas */}
          <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Building2 className="w-4 h-4 text-indigo-400" /> Lojas
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  onClick={() => setSelected(stores.map((s) => s.id))}
                  className="text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-1.5 rounded-lg hover:bg-[hsl(0_0%_10%)]"
                >
                  Todas
                </button>
                <button
                  onClick={() => setSelected([])}
                  className="text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-1.5 rounded-lg hover:bg-[hsl(0_0%_10%)]"
                >
                  Limpar
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {stores.map((s) => {
                const on = selectedSet.has(s.id);
                const count = employees.filter(
                  (e) => e.store_id === s.id && (e.status || "active") === "active"
                ).length;
                return (
                  <button
                    key={s.id}
                    onClick={() => toggleStore(s.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left text-sm transition-colors min-h-[48px] ${
                      on
                        ? "border-indigo-500 bg-indigo-500/10 text-white"
                        : "border-[hsl(0_0%_14.9%)] hover:border-[hsl(0_0%_22%)] text-[hsl(0_0%_80%)]"
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        on ? "bg-indigo-500 border-indigo-500" : "border-[hsl(0_0%_25%)]"
                      }`}
                    >
                      {on && <Check className="w-3 h-3 text-white" />}
                    </span>
                    <span className="flex-1 truncate">{s.name}</span>
                    <span className="text-[11px] text-[hsl(0_0%_63.9%)] shrink-0">{count}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Ajuste */}
          <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
            <div className="text-sm font-medium mb-3">Tipo de ajuste</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {MODES.map((m) => (
                <button
                  key={m.key}
                  onClick={() => setMode(m.key)}
                  className={`px-3 py-3 rounded-xl border text-left transition-colors min-h-[64px] ${
                    mode === m.key
                      ? "border-indigo-500 bg-indigo-500/10"
                      : "border-[hsl(0_0%_14.9%)] hover:border-[hsl(0_0%_22%)]"
                  }`}
                >
                  <div className="text-sm font-medium">{m.label}</div>
                  <div className="text-[11px] text-[hsl(0_0%_63.9%)] mt-0.5">{m.hint}</div>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 items-end">
              <label className="block">
                <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">
                  {mode === "percent" ? "Percentual (%)" : "Valor (R$)"}
                </span>
                <input
                  type="number"
                  step="0.01"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder={mode === "percent" ? "10" : "0.00"}
                  className={inputCls}
                />
              </label>
              <label className="flex items-center gap-3 text-xs text-[hsl(0_0%_80%)] min-h-[44px]">
                <input
                  type="checkbox"
                  checked={recomputeRates}
                  onChange={(e) => setRecomputeRates(e.target.checked)}
                  className="w-4 h-4 accent-indigo-500"
                />
                Recalcular valor da hora (÷220) e da hora extra (×1,5)
              </label>
            </div>
          </section>

          {/* Prévia */}
          <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[hsl(0_0%_10%)]">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Users className="w-4 h-4 text-indigo-400" /> Prévia ({rows.length})
              </div>
              {rows.length > 0 && (
                <div className="text-xs text-[hsl(0_0%_63.9%)] tabular-nums">
                  {fmtMoney(totalBefore)} → <span className="text-emerald-400">{fmtMoney(totalAfter)}</span>
                </div>
              )}
            </div>
            {rows.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-[hsl(0_0%_63.9%)]">
                Selecione as lojas e informe o ajuste para ver a prévia.
              </div>
            ) : (
              <div className="divide-y divide-[hsl(0_0%_10%)] max-h-[420px] overflow-y-auto">
                {rows.map((r) => (
                  <div key={r.emp.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm truncate">{r.emp.full_name}</div>
                      <div className="text-[11px] text-[hsl(0_0%_63.9%)] truncate">
                        {storeName(r.emp.store_id)} · {r.emp.role || "—"}
                      </div>
                    </div>
                    <div className="text-sm tabular-nums text-[hsl(0_0%_63.9%)] w-24 text-right">
                      {r.base > 0 ? fmtMoney(r.base) : "—"}
                    </div>
                    <div className="text-xs text-[hsl(0_0%_45%)]">→</div>
                    <div className="text-sm tabular-nums font-medium w-24 text-right">
                      {fmtMoney(r.nextBase)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {rows.length > 0 && (
            <div className="flex items-center gap-2 text-[11px] text-[hsl(0_0%_45%)]">
              <AlertTriangle className="w-3.5 h-3.5" /> Somente funcionários ativos. A alteração não afeta meses já fechados.
            </div>
          )}

          <button
            onClick={apply}
            disabled={saving || rows.length === 0}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors min-h-[48px]"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            {saving ? "Atualizando..." : `Aplicar a ${rows.length} funcionário(s)`}
          </button>
        </>
      )}
    </div>
  );
}