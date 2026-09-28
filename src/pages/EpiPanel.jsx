import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { HardHat, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import Image from "@/components/PrivatePhoto";
import { punchMeta } from "@/lib/punchTypes";
import { zonedTodayStr, zonedTimeStr } from "@/lib/timezone";

export default function EpiPanel() {
  const [date, setDate] = useState(zonedTodayStr());
  const [issues, setIssues] = useState([]);
  const [okCount, setOkCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [photo, setPhoto] = useState(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      base44.entities.PunchRecord.filter({ work_date: date, epi_checked: true, "epi_missing.0": { $exists: true } }, "timestamp", 500),
      base44.entities.PunchRecord.count({ work_date: date, epi_checked: true }),
    ]).then(([recs, total]) => {
      setIssues(recs);
      setOkCount(total - recs.length);
    }).finally(() => setLoading(false));
  }, [date]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Controle de EPI</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Batidas do dia sem capacete, colete ou bota declarada.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="px-3 py-2 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500" />
        <span className="text-xs text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> {okCount} batida(s) com EPI completo</span>
        <span className="text-xs text-amber-400 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> {issues.length} com EPI incompleto</span>
      </div>
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]"><Loader2 className="w-4 h-4 animate-spin" /> Carregando...</div>
      ) : issues.length === 0 ? (
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-8 text-center text-[hsl(0_0%_63.9%)]">
          <HardHat className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhuma pendência de EPI neste dia.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] divide-y divide-[hsl(0_0%_10%)] overflow-hidden">
          {issues.map((r) => (
            <div key={r.id} className="flex items-center gap-3 p-4">
              <button onClick={() => setPhoto(r)} className="w-14 h-14 rounded-xl overflow-hidden border border-[hsl(0_0%_14.9%)] shrink-0 hover:border-indigo-500">
                {r.photo_url && <Image src={r.photo_url} alt="Foto da batida" className="w-full h-full" />}
              </button>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{r.employee_name}</div>
                <div className="text-xs text-[hsl(0_0%_63.9%)] truncate">{r.store_name} · {punchMeta(r.punch_type).label} · {zonedTimeStr(r.timestamp)}</div>
                <div className="text-xs text-amber-400 mt-0.5">Sem {(r.epi_missing || []).join(", ")}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      {photo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80" onClick={() => setPhoto(null)}>
          <div className="max-w-md w-full rounded-2xl overflow-hidden border border-[hsl(0_0%_14.9%)] aspect-[3/4]">
            <Image src={photo.photo_url} alt="Foto da batida" className="w-full h-full" fittingType="fit" />
          </div>
        </div>
      )}
    </div>
  );
}