import React, { useMemo, useState } from "react";
import {
  Building2, Clock, Check, X, Loader2, AlertCircle, CheckCheck, Building,
} from "lucide-react";

// Pendências de ajuste agrupadas por loja, com filtro de unidade e aprovação
// em lote (por loja ou por seleção manual).
export default function ManagerPendingAdjustments({ pending, stores, actingIds = [], onAct }) {
  const [storeFilter, setStoreFilter] = useState("all");
  const [selected, setSelected] = useState([]);

  const storeName = (id) => stores.find((s) => s.id === id)?.name || "Sem loja";
  const isActing = (id) => actingIds.includes(id);

  const groups = useMemo(() => {
    const byStore = {};
    pending
      .filter((r) => storeFilter === "all" || (r.store_id || "_none") === storeFilter)
      .forEach((r) => {
        const key = r.store_id || "_none";
        if (!byStore[key]) {
          byStore[key] = { store_id: r.store_id, store_name: storeName(r.store_id), items: [] };
        }
        byStore[key].items.push(r);
      });
    return Object.values(byStore).sort((a, b) => b.items.length - a.items.length);
  }, [pending, storeFilter, stores]);

  const visibleIds = groups.flatMap((g) => g.items.map((r) => r.id));
  // Seleção sempre restrita ao que está visível no filtro atual.
  const sel = selected.filter((id) => visibleIds.includes(id));
  const allSelected = visibleIds.length > 0 && sel.length === visibleIds.length;

  function toggle(id) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleAll() {
    setSelected(allSelected ? [] : visibleIds);
  }

  function run(ids, status) {
    setSelected((prev) => prev.filter((id) => !ids.includes(id)));
    onAct(ids, status);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-400" />
          <h2 className="text-base font-display font-semibold">Pendências de ajuste por loja</h2>
          <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400">{pending.length}</span>
        </div>
        {stores.length > 0 && (
          <select
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500 min-h-[40px]"
          >
            <option value="all">Todas as lojas</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}
      </div>

      {visibleIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-3 px-3 py-2 rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)]">
          <label className="flex items-center gap-2 text-xs text-[hsl(0_0%_63.9%)] cursor-pointer min-h-[32px]">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleAll}
              className="w-4 h-4 accent-indigo-500"
            />
            Selecionar todas ({visibleIds.length})
          </label>
          <div className="flex items-center gap-2 ml-auto">
            <span className="text-xs text-[hsl(0_0%_63.9%)]">{sel.length} selecionada(s)</span>
            <button
              onClick={() => run(sel, "approved")}
              disabled={sel.length === 0 || actingIds.length > 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 disabled:opacity-40 text-xs font-medium transition-colors min-h-[36px]"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Aprovar
            </button>
            <button
              onClick={() => run(sel, "rejected")}
              disabled={sel.length === 0 || actingIds.length > 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 disabled:opacity-40 text-xs font-medium transition-colors min-h-[36px]"
            >
              <X className="w-3.5 h-3.5" /> Rejeitar
            </button>
          </div>
        </div>
      )}

      {groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[hsl(0_0%_14.9%)] p-10 text-center">
          {pending.length === 0 ? (
            <>
              <Check className="w-9 h-9 mx-auto mb-2 text-emerald-400/60" />
              <p className="text-sm text-[hsl(0_0%_63.9%)]">Nenhuma pendência de ajuste no momento.</p>
            </>
          ) : (
            <>
              <Building className="w-9 h-9 mx-auto mb-2 text-[hsl(0_0%_45%)]" />
              <p className="text-sm text-[hsl(0_0%_63.9%)]">Nenhuma pendência nesta loja.</p>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => {
            const groupIds = g.items.map((r) => r.id);
            const allGroupSel = groupIds.every((id) => sel.includes(id));
            return (
              <div key={g.store_id || "_none"} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[hsl(0_0%_10%)] bg-[hsl(0_0%_5%)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={allGroupSel}
                      onChange={() => setSelected(allGroupSel
                        ? sel.filter((id) => !groupIds.includes(id))
                        : [...new Set([...sel, ...groupIds])])}
                      className="w-4 h-4 accent-indigo-500 shrink-0"
                    />
                    <Building2 className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span className="text-sm font-medium truncate">{g.store_name}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 shrink-0">
                      {g.items.length} pendente{g.items.length > 1 ? "s" : ""}
                    </span>
                  </div>
                  <button
                    onClick={() => run(groupIds, "approved")}
                    disabled={actingIds.length > 0}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-40 text-xs font-medium transition-colors min-h-[36px]"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Aprovar todas
                  </button>
                </div>
                <div className="divide-y divide-[hsl(0_0%_10%)]">
                  {g.items.map((r) => (
                    <div key={r.id} className="flex items-start justify-between gap-3 p-4">
                      <input
                        type="checkbox"
                        checked={sel.includes(r.id)}
                        onChange={() => toggle(r.id)}
                        className="w-4 h-4 mt-0.5 accent-indigo-500 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium truncate">{r.employee_name || "Funcionário"}</div>
                        <div className="flex items-center gap-1.5 text-xs text-[hsl(0_0%_63.9%)] mt-1">
                          <Clock className="w-3 h-3" />
                          {r.requested_timestamp
                            ? new Date(r.requested_timestamp).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
                            : "—"}
                        </div>
                        {r.reason && <p className="text-xs text-[hsl(0_0%_80%)] mt-1.5 line-clamp-2">{r.reason}</p>}
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          onClick={() => run([r.id], "approved")}
                          disabled={isActing(r.id)}
                          title="Aprovar"
                          className="w-10 h-10 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50 flex items-center justify-center transition-colors"
                        >
                          {isActing(r.id) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => run([r.id], "rejected")}
                          disabled={isActing(r.id)}
                          title="Rejeitar"
                          className="w-10 h-10 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 disabled:opacity-50 flex items-center justify-center transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}