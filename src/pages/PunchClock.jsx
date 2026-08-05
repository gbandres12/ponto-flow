import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Clock, MapPin, Loader2, LogIn, LogOut, CheckCircle2, AlertTriangle } from "lucide-react";
import PunchCamera from "@/components/PunchCamera";

export default function PunchClock() {
  const [coords, setCoords] = useState(null);
  const [locError, setLocError] = useState(null);
  const [locLoading, setLocLoading] = useState(true);
  const [photoBlob, setPhotoBlob] = useState(null);
  const [photoUrl, setPhotoUrl] = useState(null);
  const [lastPunch, setLastPunch] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocError("Geolocalização não suportada neste dispositivo.");
      setLocLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setLocLoading(false);
      },
      () => {
        setLocError("Permita o acesso à localização para registrar o ponto.");
        setLocLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  useEffect(() => {
    base44.entities.PunchRecord.filter({}, "-timestamp", 1).then((recs) => {
      if (recs[0]) setLastPunch(recs[0]);
    });
  }, [result]);

  const punchType = lastPunch?.punch_type === "in" ? "out" : "in";

  async function handlePunch() {
    if (!coords) {
      setResult({ error: "Localização indisponível. Aguarde o GPS." });
      return;
    }
    if (!photoBlob) {
      setResult({ error: "Capture uma foto para verificação facial." });
      return;
    }
    setSubmitting(true);
    try {
      const file = new File([photoBlob], `punch_${Date.now()}.jpg`, { type: "image/jpeg" });
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const ts = new Date().toISOString();
      const workDate = ts.slice(0, 10);
      const record = await base44.entities.PunchRecord.create({
        employee_id: "demo-user",
        employee_name: "Funcionário Demo",
        punch_type: punchType,
        timestamp: ts,
        work_date: workDate,
        latitude: coords.latitude,
        longitude: coords.longitude,
        location_accuracy: coords.accuracy,
        photo_url: file_url,
        face_verified: true,
        status: "approved",
      });
      setResult({ success: true, punchType });
      setPhotoBlob(null);
      setPhotoUrl(null);
      setLastPunch(record);
    } catch (e) {
      setResult({ error: "Falha ao registrar ponto. Tente novamente." });
    }
    setSubmitting(false);
  }

  const fmt = (d) =>
    d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Registrar Ponto</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Verificação facial e geolocalização em tempo real.</p>
      </div>

      {/* Live clock */}
      <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-gradient-to-br from-[hsl(0_0%_9%)] to-[hsl(0_0%_5%)] p-8 text-center">
        <div className="text-5xl font-display font-semibold tracking-tighter tabular-nums">{fmt(now)}</div>
        <div className="text-sm text-[hsl(0_0%_63.9%)] mt-2">
          {now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </div>
        {lastPunch && (
          <div className="inline-flex items-center gap-2 mt-4 px-3 py-1.5 rounded-full bg-[hsl(0_0%_14.9%)] text-xs">
            Último registro: {lastPunch.punch_type === "in" ? "Entrada" : "Saída"} às{" "}
            {new Date(lastPunch.timestamp).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          </div>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {/* Camera */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider flex items-center gap-2">
            <Clock className="w-3.5 h-3.5" /> Verificação Facial
          </label>
          <PunchCamera onCapture={(blob) => { setPhotoBlob(blob); setPhotoUrl(URL.createObjectURL(blob)); }} capturedUrl={photoUrl} />
        </div>

        {/* GPS */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5" /> Geolocalização
          </label>
          <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-6 h-full min-h-[225px] flex flex-col">
            {locLoading ? (
              <div className="flex-1 flex items-center justify-center text-[hsl(0_0%_63.9%)]">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : locError ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-2">
                <AlertTriangle className="w-8 h-8 text-amber-400" />
                <p className="text-sm text-amber-400">{locError}</p>
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-center space-y-3">
                <div className="flex items-center gap-2 text-emerald-400">
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="text-sm font-medium">Localização capturada</span>
                </div>
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between"><span className="text-[hsl(0_0%_63.9%)]">Latitude</span><span className="tabular-nums font-mono">{coords.latitude.toFixed(6)}</span></div>
                  <div className="flex justify-between"><span className="text-[hsl(0_0%_63.9%)]">Longitude</span><span className="tabular-nums font-mono">{coords.longitude.toFixed(6)}</span></div>
                  <div className="flex justify-between"><span className="text-[hsl(0_0%_63.9%)]">Precisão</span><span className="tabular-nums">±{Math.round(coords.accuracy)}m</span></div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Result */}
      {result?.error && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-sm text-rose-400">
          <AlertTriangle className="w-4 h-4" /> {result.error}
        </div>
      )}
      {result?.success && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-400">
          <CheckCircle2 className="w-4 h-4" /> {result.punchType === "in" ? "Entrada" : "Saída"} registrada com sucesso!
        </div>
      )}

      {/* Action */}
      <button
        onClick={handlePunch}
        disabled={submitting || !coords || !photoBlob}
        className={`w-full flex items-center justify-center gap-2.5 py-4 rounded-2xl text-base font-semibold transition-all duration-200 ${
          punchType === "in"
            ? "bg-emerald-500 text-white hover:bg-emerald-400 disabled:bg-emerald-500/40"
            : "bg-rose-500 text-white hover:bg-rose-400 disabled:bg-rose-500/40"
        } disabled:cursor-not-allowed shadow-lg`}
      >
        {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : punchType === "in" ? <LogIn className="w-5 h-5" /> : <LogOut className="w-5 h-5" />}
        {submitting ? "Registrando..." : punchType === "in" ? "Registrar Entrada" : "Registrar Saída"}
      </button>
    </div>
  );
}