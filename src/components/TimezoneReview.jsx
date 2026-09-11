import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { CalendarClock, Loader2, AlertTriangle, CheckCircle2, ArrowRight } from "lucide-react";
import { loadAppTimezone, resolveStoreTz, zonedDateStr, zonedTimeStr } from "@/lib/timezone";
import { punchMeta } from "@/lib/punchTypes";

// Revisão do histórico: lista os registros cuja data gravada difere da data
// correta no fuso da loja (fuso próprio ou padrão da operação) — ex.: batidas
// após a meia-noite, ou lojas que ganharam fuso próprio. O gestor decide se
// aplica a correção — nenhum registro existente é alterado sem aprovação.
export default function TimezoneReview() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [confirming, setConfirming] = useState(false);
  const [applying, setApplying] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      await loadAppTimezone();
      try {
        const [recs, stores] = await Promise.all([
          base44.entities.PunchRecord.list("-timestamp", 3000),
          base44.entities.Store.list("name").catch(() => []),
        ]);
        // Fuso de cada registro: o da loja onde a batida foi registrada.
        const tzById = {};
        (stores || []).forEach((s) => { tzById[s.id] = resolveStoreTz(s); });
        setItems(
          recs
            .filter((p) => p.work_date && p.timestamp && p.work_date !== zonedDateStr(p.timestamp, tzById[p.store_id]))
            .map((p) => ({
              id: p.id,
              employee: p.employee_name || "Funcionário",
              type: punchMeta(p.punch_type).label,
              time: zonedTimeStr(p.timestamp, tzById[p.store_id]),
              oldDate: p.work_date,
              newDate: zonedDateStr(p.timestamp, tzById[p.store_id]),
              store: p.store_name || "",
            }))
            .sort((a, b) => b.oldDate.localeCompare(a.oldDate))
        );
      } catch {}
      setLoading(false);
    })();
  }, []);

  async function apply() {
    setApplying(true);
    setError("");
    try {
      const updates = items.map((i) => ({ id: i.id, work_date: i.newDate }));
      for (let i = 0; i < updates.length; i += 500) {
        await base44.entities.PunchRecord.bulkUpdate(updates.slice(i, i + 500));
      }
      setItems([]);
      setConfirming(false);
      setDone(true);
    } catch {
      setError("Não foi possível aplicar a correção. Tente novamente.");
    }
    setApplying(false);
  }

  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
          <CalendarClock className="w-5 h-5 text-amber-400" />
        </div>
        <div>
          <h2 className="text-base font-display font-semibold">Revisão de registros existentes</h2>
          <p className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">
            Marcações cuja data gravada difere da data correta no fuso da loja — ex.: ponto após a meia-noite,
            ou lojas que ganharam fuso próprio. Você decide se corrige; meses fechados só mudam após sua aprovação.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)] mt-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Analisando registros...
        </div>
      ) : items.length === 0 ? (
        <div className="flex items-center gap-1.5 text-xs text-emerald-400 mt-4">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {done ? "Correção aplicada — todos os registros estão com a data correta." : "Nenhum registro precisa de correção."}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="text-xs text-[hsl(0_0%_63.9%)]">
            {items.length} registro(s) com data divergente:
          </div>
          <div className="max-h-64 overflow-y-auto rounded-xl border border-[hsl(0_0%_14.9%)] divide-y divide-[hsl(0_0%_10%)]">
            {items.map((i) => (
              <div key={i.id} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                <span className="text-[hsl(0_0%_80%)] truncate flex-1 min-w-0">
                  {i.employee}
                  {i.store && <span className="text-[hsl(0_0%_45%)]"> · {i.store}</span>}
                </span>
                <span className="text-[hsl(0_0%_63.9%)] shrink-0 hidden sm:inline">{i.type}</span>
                <span className="tabular-nums text-[hsl(0_0%_63.9%)] w-12 text-right shrink-0">{i.time}</span>
                <span className="tabular-nums text-rose-400 line-through shrink-0">{i.oldDate}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[hsl(0_0%_45%)] shrink-0" />
                <span className="tabular-nums text-emerald-400 shrink-0">{i.newDate}</span>
              </div>
            ))}
          </div>

          {error && (
            <div className="flex items-center gap-1.5 text-xs text-rose-400">
              <AlertTriangle className="w-3.5 h-3.5" /> {error}
            </div>
          )}

          {confirming ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4">
              <p className="text-xs text-[hsl(0_0%_80%)] mb-3">
                Confirmar a correção das datas de {items.length} registro(s)? Os extratos e saldos desses
                períodos serão recalculados. Esta ação fica registrada no histórico do sistema.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirming(false)}
                  disabled={applying}
                  className="px-4 py-2 rounded-lg bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-xs font-medium hover:bg-[hsl(0_0%_14.9%)] disabled:opacity-50 min-h-[40px]"
                >
                  Cancelar
                </button>
                <button
                  onClick={apply}
                  disabled={applying}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-500 text-white text-xs font-medium hover:bg-rose-400 disabled:opacity-50 min-h-[40px]"
                >
                  {applying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {applying ? "Aplicando..." : "Confirmar correção"}
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setConfirming(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-white text-sm font-medium hover:bg-amber-400 transition-colors min-h-[44px]"
            >
              <CalendarClock className="w-4 h-4" /> Corrigir datas ({items.length})
            </button>
          )}
        </div>
      )}
    </div>
  );
}