import React, { useEffect, useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { MapPin, CheckCircle2, Search, Clock, Download, Loader2, X, User, Store, Pencil, Trash2, UserX, CalendarOff } from "lucide-react";
import { exportHistoryReport } from "@/lib/historyExport";
import { AVISO_ESCALA_TITULO, AVISO_ESCALA_TEXTO } from "@/lib/pontoAviso";
import { loadPunchesInRange } from "@/lib/loadPunches";
import { useAuth } from "@/lib/AuthContext";
import PunchEditDialog from "@/components/PunchEditDialog";
import ReasonPicker from "@/components/ReasonPicker";
import MissingPunches from "@/components/MissingPunches";
import { punchMeta, CHIP_COLOR } from "@/lib/punchTypes";
import { Image } from "@/components/ui/image";
import { addDaysStr, dowOfDateStr, lastDayOfMonthStr, zonedTodayStr, zonedTimeStr, zonedDateTimeStr } from "@/lib/timezone";

function todayStr() { return zonedTodayStr(); }
function monthStr() { return zonedTodayStr().slice(0, 7); }

function computeRange(period, periodDate) {
  if (period === "day") return { start: periodDate, end: periodDate };
  if (period === "week") {
    const offset = (dowOfDateStr(periodDate) + 6) % 7; // segunda-feira = 0
    const start = addDaysStr(periodDate, -offset);
    return { start, end: addDaysStr(start, 6) };
  }
  const [y, m] = periodDate.split("-").map(Number);
  return { start: `${y}-${String(m).padStart(2, "0")}-01`, end: lastDayOfMonthStr(y, m) };
}

export default function TimeHistory() {
  const [records, setRecords] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [storeFilter, setStoreFilter] = useState("all");
  const [exporting, setExporting] = useState(false);
  const [photoView, setPhotoView] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteReasonText, setDeleteReasonText] = useState("");
  const [view, setView] = useState("records");
  const [period, setPeriod] = useState("day");
  const [periodDate, setPeriodDate] = useState(todayStr());
  const [missingDate, setMissingDate] = useState(todayStr());
  const { user } = useAuth();
  const isManager = user?.role === "admin" || user?.data?.account_type === "manager";
  // "Só ponto" (can_view_history=false) nunca vê histórico; "+Histórico" vê, mas não edita.
  const canView = isManager || user?.data?.can_view_history === true;
  const canEdit = isManager;
  // Funcionário "+Histórico": vê marcações da(s) sua(s) loja(s), sem foto facial.
  const isEmployeeView = canView && !isManager;
  const myStoreIds = user?.data?.store_ids || [];

  async function handleDelete(id) {
    if (!deleteReason || (deleteReason === "other" && !deleteReasonText.trim())) return;
    try {
      await base44.entities.PunchRecord.delete(id);
      setRecords((prev) => prev.filter((r) => r.id !== id));
      setDeletingId(null);
      setDeleteReason("");
      setDeleteReasonText("");
    } catch {
      setDeletingId(null);
    }
  }

  const range = useMemo(() => computeRange(period, periodDate), [period, periodDate]);

  useEffect(() => {
    if (!user) return;
    if (!canView) { setLoading(false); return; }
    (async () => {
      try {
        // Carrega exatamente o período selecionado: um mês cheio tem mais
        // marcações do que um limite fixo, e os primeiros dias do mês
        // (incluindo as entradas) ficavam de fora da tela e do PDF.
        const [recs, sts] = await Promise.all([
          loadPunchesInRange(range.start, range.end).catch(() => []),
          base44.entities.Store.list("name"),
        ]);
        setRecords(recs);
        setStores(sts);
      } catch {}
      setLoading(false);
    })();
  }, [user, canView, range.start, range.end]);

  const storeList = isEmployeeView ? stores.filter((s) => myStoreIds.includes(s.id)) : stores;

  // Funcionário: travar o seletor na primeira loja vinculada (sem opção "Todas").
  useEffect(() => {
    if (isEmployeeView && storeFilter === "all" && storeList.length > 0) {
      setStoreFilter(storeList[0].id);
    }
  }, [isEmployeeView, storeFilter, storeList]);

  const filtered = records.filter((r) => {
    const wd = r.work_date || (r.timestamp || "").slice(0, 10);
    if (!wd || wd < range.start || wd > range.end) return false;
    if (filter !== "all" && r.punch_type !== filter) return false;
    if (storeFilter !== "all" && r.store_id !== storeFilter) return false;
    if (search) {
      const d = zonedDateTimeStr(r.timestamp);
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
    // Dentro do dia, ordem cronológica: a Entrada aparece no topo do dia.
    Object.values(groups).forEach((g) => g.sort((a, b) => (a.timestamp || "").localeCompare(b.timestamp || "")));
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

  // Funcionários "só ponto" (can_view_history=false) nunca veem histórico nem fotos.
  // Aguarda o user carregar para evitar flash de dados antes do bloqueio.
  if (!user || !canView) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Histórico</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Todas as marcações de ponto e controle de faltas.</p>
      </div>

      {/* Mesmo aviso que sai impresso no relatório */}
      <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">{AVISO_ESCALA_TITULO}</div>
        <p className="text-xs text-[hsl(0_0%_80%)] mt-1 leading-relaxed">{AVISO_ESCALA_TEXTO}</p>
      </div>

      {/* Aba de visualização */}
      <div className="flex gap-2">
        {[
          { k: "records", label: "Marcações", icon: Clock },
          { k: "missing", label: "Faltas e Omissões", icon: UserX },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.k}
              onClick={() => setView(t.k)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${view === t.k ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {view === "records" && (
        <>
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
              {[
                { k: "all", label: "Todos" },
                { k: "entry", label: "Entrada" },
                { k: "lunch_out", label: "Saída almoço" },
                { k: "lunch_in", label: "Volta almoço" },
                { k: "exit", label: "Saída final" },
              ].map((f) => (
                <button
                  key={f.k}
                  onClick={() => setFilter(f.k)}
                  className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    filter === f.k ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"
                  }`}
                >
                  {f.label}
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

          {/* Filtro de período */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[hsl(0_0%_63.9%)] flex items-center gap-1.5"><CalendarOff className="w-3.5 h-3.5" /> Período:</span>
            {[
              { k: "day", label: "Dia" },
              { k: "week", label: "Semana" },
              { k: "month", label: "Mês" },
            ].map((p) => (
              <button
                key={p.k}
                onClick={() => { setPeriod(p.k); setPeriodDate(p.k === "month" ? monthStr() : todayStr()); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${period === p.k ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
              >
                {p.label}
              </button>
            ))}
            <input
              type={period === "month" ? "month" : "date"}
              value={periodDate}
              onChange={(e) => setPeriodDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-xs text-white focus:outline-none focus:border-indigo-500"
            />
            <span className="text-[11px] text-[hsl(0_0%_63.9%)]">
              {range.start === range.end ? range.start : `${range.start} a ${range.end}`}
            </span>
          </div>

          {storeList.length > 0 && (
            <div className="flex flex-wrap gap-2 items-center">
              <span className="text-xs text-[hsl(0_0%_63.9%)] flex items-center gap-1.5"><Store className="w-3.5 h-3.5" /> Loja:</span>
              {!isEmployeeView && (
                <button
                  onClick={() => setStoreFilter("all")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${storeFilter === "all" ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
                >
                  Todas
                </button>
              )}
              {storeList.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setStoreFilter(s.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${storeFilter === s.id ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {view === "missing" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[hsl(0_0%_63.9%)] flex items-center gap-1.5"><CalendarOff className="w-3.5 h-3.5" /> Dia:</span>
          <input
            type="date"
            value={missingDate}
            onChange={(e) => setMissingDate(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-xs text-white focus:outline-none focus:border-indigo-500"
          />
          {storeList.length > 0 && (
            <>
              <span className="text-xs text-[hsl(0_0%_63.9%)] flex items-center gap-1.5 ml-2"><Store className="w-3.5 h-3.5" /> Loja:</span>
              {!isEmployeeView && (
                <button
                  onClick={() => setStoreFilter("all")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${storeFilter === "all" ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
                >
                  Todas
                </button>
              )}
              {storeList.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setStoreFilter(s.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${storeFilter === s.id ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
                >
                  {s.name}
                </button>
              ))}
            </>
          )}
        </div>
      )}

      {view === "missing" ? (
        <MissingPunches date={missingDate} storeFilter={storeFilter} stores={storeList} />
      ) : loading ? (
        <div className="text-sm text-[hsl(0_0%_63.9%)]">Carregando...</div>
      ) : groups.length === 0 ? (
        <div className="text-center py-16 text-[hsl(0_0%_63.9%)]">
          <Clock className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhuma marcação no período selecionado.</p>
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
                    {r.photo_url && !isEmployeeView ? (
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
                        <div className="text-sm font-medium tabular-nums">{zonedTimeStr(r.timestamp)}</div>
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
                <div className="text-xs text-[hsl(0_0%_63.9%)]">{punchMeta(photoView.punch_type).label} · {zonedDateTimeStr(photoView.timestamp)}</div>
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
          onSaved={(upd) => upd?.id && setRecords((prev) => prev.map((r) => (r.id === upd.id ? upd : r)))}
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
            <div className="mb-4">
              <ReasonPicker
                label="Motivo da exclusão *"
                reasonKey={deleteReason}
                onKeyChange={setDeleteReason}
                text={deleteReasonText}
                onTextChange={setDeleteReasonText}
                textPlaceholder='Detalhe a exclusão (obrigatório para "Outro")'
              />
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setDeletingId(null); setDeleteReason(""); setDeleteReasonText(""); }} className="flex-1 px-4 py-2.5 rounded-xl bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_14.9%)] transition-colors min-h-[44px]">
                Cancelar
              </button>
              <button onClick={() => handleDelete(deletingId)} disabled={!deleteReason || (deleteReason === "other" && !deleteReasonText.trim())} className="flex-1 px-4 py-2.5 rounded-xl bg-rose-500 text-white text-sm font-medium hover:bg-rose-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-h-[44px]">
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}