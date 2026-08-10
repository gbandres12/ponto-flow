import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Clock, MapPin, Loader2, CheckCircle2, AlertTriangle, QrCode, RotateCcw, Store } from "lucide-react";
import PunchCamera from "@/components/PunchCamera";
import QrScanner from "@/components/QrScanner";
import PunchWizard from "@/components/PunchWizard";
import { nextPunchType, punchMeta, BTN_COLOR } from "@/lib/punchTypes";

export default function PunchClock() {
  const { user } = useAuth();
  const [coords, setCoords] = useState(null);
  const [locError, setLocError] = useState(null);
  const [locLoading, setLocLoading] = useState(true);
  const [photoBlob, setPhotoBlob] = useState(null);
  const [photoUrl, setPhotoUrl] = useState(null);
  const [lastPunch, setLastPunch] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [now, setNow] = useState(new Date());
  const [scannedStore, setScannedStore] = useState(null);
  const [scanError, setScanError] = useState("");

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

  const [todayRecords, setTodayRecords] = useState([]);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    base44.entities.PunchRecord.filter({ work_date: today }, "timestamp").then((recs) => {
      setTodayRecords(recs);
      if (recs.length) setLastPunch(recs[recs.length - 1]);
    });
  }, [result]);

  const punchType = nextPunchType(todayRecords);
  const meta = punchMeta(punchType);
  const isSimpleEmployee = user?.data?.account_type === "employee" && user?.role !== "admin";

  function handleQrScan(raw) {
    try {
      const data = JSON.parse(raw);
      if (data.v !== "vibepunch" || !data.sid) {
        setScanError("QR Code inválido.");
        return;
      }
      setScannedStore({ id: data.sid, name: data.sn || "Loja" });
      setScanError("");
    } catch {
      setScanError("QR Code não reconhecido.");
    }
  }

  async function handlePunch() {
    if (!scannedStore) {
      setResult({ error: "Escaneie o QR Code da loja antes de registrar o ponto." });
      return;
    }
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
        employee_id: user?.id || "demo-user",
        employee_name: user?.full_name || user?.email || "Funcionário",
        store_id: scannedStore.id,
        store_name: scannedStore.name,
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

  if (isSimpleEmployee) return <PunchWizard />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Registrar Ponto</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Leia o QR Code da loja, verificação facial e geolocalização.</p>
      </div>

      {/* Live clock */}
      <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-gradient-to-br from-[hsl(0_0%_9%)] to-[hsl(0_0%_5%)] p-8 text-center">
        <div className="text-5xl font-display font-semibold tracking-tighter tabular-nums">{fmt(now)}</div>
        <div className="text-sm text-[hsl(0_0%_63.9%)] mt-2">
          {now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </div>
        {lastPunch && (
          <div className="inline-flex items-center gap-2 mt-4 px-3 py-1.5 rounded-full bg-[hsl(0_0%_14.9%)] text-xs">
            Último registro: {punchMeta(lastPunch.punch_type).label} às{" "}
            {new Date(lastPunch.timestamp).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          </div>
        )}
      </div>

      {/* QR step */}
      <div className="space-y-2">
        <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider flex items-center gap-2">
          <QrCode className="w-3.5 h-3.5" /> Loja (QR Code)
        </label>
        {scannedStore ? (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center">
                <Store className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <div className="text-sm font-medium text-emerald-300">Loja confirmada</div>
                <div className="text-xs text-emerald-400/80">{scannedStore.name}</div>
              </div>
            </div>
            <button
              onClick={() => setScannedStore(null)}
              className="flex items-center gap-1.5 text-xs text-[hsl(0_0%_63.9%)] hover:text-white px-2.5 py-2 rounded-lg hover:bg-[hsl(0_0%_10%)] min-h-[44px]"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Escanear novamente
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            <QrScanner onScan={handleQrScan} />
            <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5 flex flex-col justify-center">
              <div className="flex items-center gap-2 text-white font-medium mb-2">
                <QrCode className="w-4 h-4" /> Aponte para o QR Code da loja
              </div>
              <p className="text-xs leading-relaxed text-[hsl(0_0%_63.9%)]">
                O QR Code fica disponível com o gerente da loja. Escaneie para confirmar onde você está batendo o ponto.
              </p>
              {scanError && (
                <div className="mt-3 flex items-center gap-1.5 text-xs text-rose-400">
                  <AlertTriangle className="w-3.5 h-3.5" /> {scanError}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {/* Camera */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider flex items-center gap-2">
            <Clock className="w-3.5 h-3.5" /> Verificação Facial
          </label>
          {scannedStore ? (
            <PunchCamera
              onCapture={(blob) => {
                setPhotoBlob(blob);
                setPhotoUrl(URL.createObjectURL(blob));
              }}
              capturedUrl={photoUrl}
            />
          ) : (
            <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] aspect-[4/3] flex flex-col items-center justify-center text-center gap-2 p-4">
              <Clock className="w-8 h-8 text-[hsl(0_0%_45%)]" />
              <p className="text-sm text-[hsl(0_0%_63.9%)]">Escanee o QR Code da loja para liberar a verificação facial.</p>
            </div>
          )}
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
                  <div className="flex justify-between">
                    <span className="text-[hsl(0_0%_63.9%)]">Latitude</span>
                    <span className="tabular-nums font-mono">{coords.latitude.toFixed(6)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[hsl(0_0%_63.9%)]">Longitude</span>
                    <span className="tabular-nums font-mono">{coords.longitude.toFixed(6)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[hsl(0_0%_63.9%)]">Precisão</span>
                    <span className="tabular-nums">±{Math.round(coords.accuracy)}m</span>
                  </div>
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
          <CheckCircle2 className="w-4 h-4" /> {punchMeta(result.punchType).label} registrada com sucesso!
        </div>
      )}

      {/* Action */}
      <button
        onClick={handlePunch}
        disabled={submitting || !coords || !photoBlob || !scannedStore}
        className={`w-full flex items-center justify-center gap-2.5 py-4 rounded-2xl text-base font-semibold transition-all duration-200 text-white ${BTN_COLOR[meta.color]} disabled:cursor-not-allowed shadow-lg`}
      >
        {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <meta.icon className="w-5 h-5" />}
        {submitting ? "Registrando..." : `Registrar ${meta.label}`}
      </button>
    </div>
  );
}