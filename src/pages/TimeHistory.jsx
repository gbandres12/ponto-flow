import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { MapPin, CheckCircle2, Search, Clock, Download, Loader2, X, User, Store, Pencil, Trash2 } from "lucide-react";
import { exportHistoryReport } from "@/lib/historyExport";
import { useAuth } from "@/lib/AuthContext";
import PunchEditDialog from "@/components/PunchEditDialog";
import { punchMeta, isEntry, isExit, CHIP_COLOR } from "@/lib/punchTypes";
import { Image } from "@/components/ui/image";

export default function TimeHistory() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [storeFilter, setStoreFilter] = useState("all");
  const [exporting, setExporting] = useState(false);
  const [photoView, setPhotoView] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const { user } = useAuth();
  const canEdit = user?.role === "admin" || user?.data?.account_type === "manager";

  async function handleDelete(id) {
    try {
      await base44.entities.PunchRecord.delete(id);
      setRecords((prev) => prev.filter((r) => r.id !== id));
      setDeletingId(null);
    } catch {
      setDeletingId(null);
    }
  }

  useEffect(() => {
    (async () => {
      try {
        const recs = await base44.entities.PunchRecord.list("-timestamp", 100);
        setRecords(recs);
      } catch {}
      setLoading(false);
    })();
  }, []);

  const stores = Array.from(new Set(records.map((r) => r.store_name).filter(Boolean)));

  const filtered = records.filter((r) => {
    if (filter !== "all" && (filter === "in" ? !isEntry(r.punch_type) : !isExit(r.punch_type))) return false;
    if (storeFilter !== "all" && r.store_name !== storeFilter) return false;
    if (search) {
      const d = new Date(r.timestamp).toLocaleString("pt-BR");
      const hay = `${d} ${r.employee_name || ""} ${r.store_name || ""}`.toLowerCase();
      return hay.includes(search.toLowerCase());
    }
    return true;
  });

  function groupByDate(items) {
    const groups = {};
    items.forEach((r) => {
      const key = r.work_date || r.timestamp.slice(0, 10);
      if (!groups[key]) groups[key] = [];
      groups[key].push(r);
    });
    return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]));
  }

  const groups = groupByDate(filtered);

  function exportPDF() {
    setExporting(true);
    try {
      exportHistoryReport({ records: filtered });
    } catch {}
    setExporting(false);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Histórico</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Todas as marcações de ponto.</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(0_0%_63.9%)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por data ou nome..."
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm placeholder:text-[hsl(0_0%_45%)] focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {["all", "in", "out"].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                filter === f ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"
              }`}
            >
              {f === "all" ? "Todos" : f === "in" ? "Entradas" : "Saídas"}
            </button>
          ))}
          <button
            onClick={exportPDF}
            disabled={exporting || groups.length === 0}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors ml-auto"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Exportar PDF
          </button>
        </div>
      </div>

      {stores.length > 0 && (
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-xs text-[hsl(0_0%_63.9%)] flex items-center gap-1.5"><Store className="w-3.5 h-3.5" /> Loja:</span>
          <button
            onClick={() => setStoreFilter("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${storeFilter === "all" ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
          >
            Todas
          </button>
          {stores.map((s) => (
            <button
              key={s}
              onClick={() => setStoreFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${storeFilter === s ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-[hsl(0_0%_63.9%)]">Carregando...</div>
      ) : groups.length === 0 ? (
        <div className="text-center py-16 text-[hsl(0_0%_63.9%)]">
          <Clock className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhuma marcação encontrada.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(([date, recs]) => (
            <div key={date}>
              <div className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider mb-2 px-1">
                {new Date(date + "T00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}
              </div>
              <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] divide-y divide-[hsl(0_0%_10%)] overflow-hidden">
                {recs.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center gap-3 sm:gap-4 p-4 hover:bg-[hsl(0_0%_10%)] transition-colors">
                    {r.photo_url ? (
                      <button onClick={() => setPhotoView(r)} className="w-12 h-12 rounded-xl overflow-hidden border border-[hsl(0_0%_14.9%)] shrink-0 hover:border-indigo-500 transition-colors">
                        <Image src={r.photo_url} alt="Foto facial" className="w-full h-full" fittingType="fill" />
                      </button>
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-[hsl(0_0%_10%)] flex items-center justify-center shrink-0">
                        <User className="w-5 h-5 text-[hsl(0_0%_45%)]" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium">{punchMeta(r.punch_type).label}</span>
                        {r.store_name && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-1.5 py-0.5 rounded-md">
                            <Store className="w-3 h-3" /> {r.store_name}
                          </span>
                        )}
                        <span className="text-xs text-[hsl(0_0%_63.9%)] flex items-center gap-1">
                          <User className="w-3 h-3" /> {r.employee_name || "—"}
                        </span>
                        {r.face_verified && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" /> facial
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] mt-0.5">
                        <MapPin className="w-3 h-3" /> {r.latitude?.toFixed(4)}, {r.longitude?.toFixed(4)} {r.location_accuracy ? `· ±${Math.round(r.location_accuracy)}m` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                      <div className="text-right">
                        <div className="text-sm font-medium tabular-nums">{new Date(r.timestamp).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</div>
                      </div>
                      {canEdit && (
                        <button onClick={() => setEditing(r)} title="Editar horário" className="w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 flex items-center justify-center transition-colors">
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      {canEdit && (
                        <button onClick={() => setDeletingId(r.id)} title="Excluir registro" className="w-9 h-9 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 flex items-center justify-center transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {photoView && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" onClick={() => setPhotoView(null)}>
          <div className="relative max-w-md w-full rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-sm font-medium">{photoView.employee_name || "Funcionário"}</div>
                <div className="text-xs text-[hsl(0_0%_63.9%)]">{punchMeta(photoView.punch_type).label} · {new Date(photoView.timestamp).toLocaleString("pt-BR")}</div>
              </div>
              <button onClick={() => setPhotoView(null)} className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            {photoView.photo_url && (
              <div className="rounded-xl overflow-hidden border border-[hsl(0_0%_14.9%)] aspect-[4/3]">
                <Image src={photoView.photo_url} alt="Foto de verificação facial" className="w-full h-full" fittingType="fill" />
              </div>
            )}
            {photoView.face_verified && (
              <div className="mt-3 flex items-center gap-1.5 text-xs text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" /> Verificação facial confirmada
              </div>
            )}
          </div>
        </div>
      )}

      {editing && (
        <PunchEditDialog
          record={editing}
          onClose={() => setEditing(null)}
          onSaved={(upd) => setRecords((prev) => prev.map((r) => (r.id === upd.id ? upd : r)))}
        />
      )}

      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" onClick={() => setDeletingId(null)}>
          <div className="relative max-w-sm w-full rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <div className="text-sm font-medium">Excluir registro de ponto?</div>
                <div className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">Esta ação não pode ser desfeita.</div>
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setDeletingId(null)} className="flex-1 px-4 py-2.5 rounded-xl bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_14.9%)] transition-colors min-h-[44px]">
                Cancelar
              </button>
              <button onClick={() => handleDelete(deletingId)} className="flex-1 px-4 py-2.5 rounded-xl bg-rose-500 text-white text-sm font-medium hover:bg-rose-400 transition-colors min-h-[44px]">
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}