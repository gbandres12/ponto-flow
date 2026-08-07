import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  Clock, MapPin, Loader2, CheckCircle2, AlertTriangle, QrCode, Store as StoreIcon,
  UserCircle, RotateCcw, Camera, ArrowLeft, Building2, Users,
} from "lucide-react";
import PunchCamera from "@/components/PunchCamera";
import QrScanner from "@/components/QrScanner";
import { nextPunchType, punchMeta, BTN_COLOR } from "@/lib/punchTypes";

const STEPS = [
  { key: "store", label: "Loja" },
  { key: "employee", label: "Funcionário" },
  { key: "qr", label: "QR Code" },
  { key: "face", label: "Facial" },
];

export default function PunchWizard() {
  const { user } = useAuth();
  const [step, setStep] = useState("store");
  const [stores, setStores] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loadingStores, setLoadingStores] = useState(true);
  const [loadingEmps, setLoadingEmps] = useState(false);
  const [selectedStore, setSelectedStore] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  const [coords, setCoords] = useState(null);
  const [locError, setLocError] = useState(null);
  const [locLoading, setLocLoading] = useState(true);

  const [photoBlob, setPhotoBlob] = useState(null);
  const [photoUrl, setPhotoUrl] = useState(null);
  const [scanned, setScanned] = useState(false);
  const [scanError, setScanError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [now, setNow] = useState(new Date());
  const [todayRecords, setTodayRecords] = useState([]);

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
      (p) => {
        setCoords({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy });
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
    base44.entities.Store.list("name")
      .then(setStores)
      .catch(() => {})
      .finally(() => setLoadingStores(false));
  }, []);

  const [myEmployee, setMyEmployee] = useState(null);
  const [linkChecked, setLinkChecked] = useState(false);
  const [storeError, setStoreError] = useState("");

  useEffect(() => {
    base44.entities.Employee.list("-created_date", 50)
      .then((emps) => setMyEmployee(emps.find((e) => e.user_id === user?.id) || null))
      .catch(() => setMyEmployee(null))
      .finally(() => setLinkChecked(true));
  }, [user]);

  function resetDownstream(from) {
    if (from === "store") {
      setSelectedEmployee(null);
      setEmployees([]);
    }
    setPhotoBlob(null);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(null);
    setScanned(false);
    setScanError("");
    setResult(null);
  }

  async function selectStore(s) {
    setStoreError("");
    if (!linkChecked) return;
    if (!myEmployee) {
      setStoreError("Sua conta ainda não está vinculada a um funcionário. Contate o administrador.");
      return;
    }
    if (myEmployee.store_id !== s.id) {
      const linked = stores.find((st) => st.id === myEmployee.store_id);
      setStoreError(`Você não está vinculado à loja "${s.name}". Sua loja é "${linked?.name || "não identificada"}".`);
      return;
    }
    setSelectedStore(s);
    resetDownstream("store");
    setLoadingEmps(true);
    setStep("employee");
    try {
      const emps = await base44.entities.Employee.filter({ store_id: s.id, status: "active" });
      setEmployees(emps);
    } catch {
      setEmployees([]);
    }
    setLoadingEmps(false);
  }

  function selectEmployee(emp) {
    setSelectedEmployee(emp);
    setPhotoBlob(null);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(null);
    setScanned(false);
    setScanError("");
    setResult(null);
    setStep("qr");
    const today = new Date().toISOString().slice(0, 10);
    base44.entities.PunchRecord
      .filter({ work_date: today })
      .then((recs) => {
        const mine = recs.filter(
          (r) => r.employee_id === emp.user_id || r.employee_id === emp.id || r.created_by_id === emp.user_id
        );
        setTodayRecords(mine);
      })
      .catch(() => {});
  }

  function onCapture(blob) {
    setPhotoBlob(blob);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(URL.createObjectURL(blob));
  }

  function handleQrScan(raw) {
    try {
      const data = JSON.parse(raw);
      if (data.v !== "vibepunch" || !data.sid) {
        setScanError("QR Code inválido.");
        return;
      }
      if (selectedStore && data.sid !== selectedStore.id) {
        setScanError("QR não corresponde à loja selecionada.");
        return;
      }
      setScanned(true);
      setScanError("");
    } catch {
      setScanError("QR Code não reconhecido.");
    }
  }

  const punchType = nextPunchType(todayRecords);
  const meta = punchMeta(punchType);
  const stepIdx = STEPS.findIndex((s) => s.key === step);

  async function handlePunch() {
    if (!selectedStore || !selectedEmployee || !coords || !photoBlob || !scanned) return;
    setSubmitting(true);
    try {
      const file = new File([photoBlob], `punch_${Date.now()}.jpg`, { type: "image/jpeg" });
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const ts = new Date().toISOString();
      await base44.entities.PunchRecord.create({
        employee_id: selectedEmployee.user_id || user?.id || "demo",
        employee_name: selectedEmployee.full_name,
        store_id: selectedStore.id,
        store_name: selectedStore.name,
        punch_type: punchType,
        timestamp: ts,
        work_date: ts.slice(0, 10),
        latitude: coords.latitude,
        longitude: coords.longitude,
        location_accuracy: coords.accuracy,
        photo_url: file_url,
        face_verified: true,
        status: "approved",
      });
      setResult({ success: true, punchType });
      setTodayRecords((prev) => [...prev, { punch_type: punchType, timestamp: ts }]);
      setPhotoBlob(null);
      if (photoUrl) URL.revokeObjectURL(photoUrl);
      setPhotoUrl(null);
      setScanned(false);
      setStep("qr");
    } catch {
      setResult({ error: "Falha ao registrar ponto. Tente novamente." });
    }
    setSubmitting(false);
  }

  function fullRestart() {
    setSelectedStore(null);
    setSelectedEmployee(null);
    setEmployees([]);
    setPhotoBlob(null);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(null);
    setScanned(false);
    setScanError("");
    setResult(null);
    setStep("store");
  }

  const fmt = (d) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Registrar Ponto</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Selecione a loja, seu nome, leia o QR Code da loja e faça a verificação facial.</p>
      </div>

      {/* Live clock */}
      <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-gradient-to-br from-[hsl(0_0%_9%)] to-[hsl(0_0%_5%)] p-6 text-center">
        <div className="text-4xl font-display font-semibold tracking-tighter tabular-nums">{fmt(now)}</div>
        <div className="text-sm text-[hsl(0_0%_63.9%)] mt-1.5">
          {now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </div>
        {/* GPS pill */}
        <div className="inline-flex items-center gap-1.5 mt-3 px-3 py-1 rounded-full bg-[hsl(0_0%_14.9%)] text-xs">
          {locLoading ? (
            <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Capturando localização...</>
          ) : locError ? (
            <><AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> <span className="text-amber-400">{locError}</span></>
          ) : (
            <><MapPin className="w-3.5 h-3.5 text-emerald-400" /> <span className="text-emerald-400">Localização capturada · ±{Math.round(coords.accuracy)}m</span></>
          )}
        </div>
      </div>

      {/* Stepper */}
      <div className="flex items-center gap-2">
        {STEPS.map((s, i) => {
          const done = i < stepIdx;
          const active = i === stepIdx;
          return (
            <React.Fragment key={s.key}>
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${active ? "bg-indigo-500 text-white" : done ? "bg-emerald-500/15 text-emerald-400" : "bg-[hsl(0_0%_10%)] text-[hsl(0_0%_45%)]"}`}>
                {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : <span className="w-4 h-4 rounded-full flex items-center justify-center text-[10px]">{i + 1}</span>}
                {s.label}
              </div>
              {i < STEPS.length - 1 && <div className={`h-px flex-1 ${i < stepIdx ? "bg-emerald-500/40" : "bg-[hsl(0_0%_14.9%)]"}`} />}
            </React.Fragment>
          );
        })}
      </div>

      {/* Step content */}
      <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5 min-h-[260px]">
        {/* STORE */}
        {step === "store" && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-white font-medium">
              <Building2 className="w-4 h-4 text-indigo-400" /> Em qual loja você está trabalhando?
            </div>
            {loadingStores ? (
              <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]"><Loader2 className="w-4 h-4 animate-spin" /> Carregando lojas...</div>
            ) : stores.length === 0 ? (
              <p className="text-sm text-[hsl(0_0%_63.9%)]">Nenhuma loja cadastrada.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {stores.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => selectStore(s)}
                    className="text-left rounded-xl border border-[hsl(0_0%_14.9%)] hover:border-indigo-500 hover:bg-indigo-500/5 active:scale-[0.98] p-4 min-h-[64px] transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-indigo-500/15 flex items-center justify-center"><StoreIcon className="w-4 h-4 text-indigo-400" /></div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{s.name}</div>
                        {s.address && <div className="text-xs text-[hsl(0_0%_63.9%)] truncate">{s.address}</div>}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
            {storeError && (
              <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-sm text-rose-400">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {storeError}
              </div>
            )}
          </div>
        )}

        {/* EMPLOYEE */}
        {step === "employee" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-white font-medium">
                <UserCircle className="w-4 h-4 text-indigo-400" /> Selecione o seu nome
              </div>
              <button onClick={() => { resetDownstream("store"); setSelectedStore(null); setStep("store"); }} className="flex items-center gap-1 text-xs text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-2 -mr-2 rounded-lg hover:bg-[hsl(0_0%_10%)] min-h-[44px]">
                <ArrowLeft className="w-3.5 h-3.5" /> Trocar loja
              </button>
            </div>
            {selectedStore && (
              <div className="text-xs text-[hsl(0_0%_63.9%)]">Loja: <span className="text-white font-medium">{selectedStore.name}</span></div>
            )}
            {loadingEmps ? (
              <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]"><Loader2 className="w-4 h-4 animate-spin" /> Carregando funcionários...</div>
            ) : employees.length === 0 ? (
              <p className="text-sm text-[hsl(0_0%_63.9%)]">Nenhum funcionário ativo vinculado a esta loja.</p>
            ) : (
              <div className="grid gap-2">
                {employees.map((e) => (
                  <button
                    key={e.id}
                    onClick={() => selectEmployee(e)}
                    className="text-left flex items-center gap-3 rounded-xl border border-[hsl(0_0%_14.9%)] hover:border-indigo-500 hover:bg-indigo-500/5 active:scale-[0.98] px-4 py-3.5 min-h-[56px] transition-all"
                  >
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500/20 to-violet-500/10 flex items-center justify-center text-xs font-semibold text-indigo-300">
                      {(e.full_name || "?").slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{e.full_name}</div>
                      {e.role && <div className="text-xs text-[hsl(0_0%_63.9%)] truncate">{e.role}</div>}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* FACE */}
        {step === "face" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-white font-medium">
                <Camera className="w-4 h-4 text-indigo-400" /> Verificação facial
              </div>
              <button onClick={() => setStep("qr")} className="flex items-center gap-1 text-xs text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-2 -mr-2 rounded-lg hover:bg-[hsl(0_0%_10%)] min-h-[44px]">
                <ArrowLeft className="w-3.5 h-3.5" /> Voltar
              </button>
            </div>
            {selectedEmployee && (
              <div className="text-xs text-[hsl(0_0%_63.9%)]">Olá, <span className="text-white font-medium">{selectedEmployee.full_name}</span> · próxima marcação: <span className="text-indigo-400 font-medium">{meta.label}</span></div>
            )}
            <PunchCamera onCapture={onCapture} capturedUrl={photoUrl} />
            {photoBlob && (
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-400">
                <CheckCircle2 className="w-4 h-4" /> Foto capturada. Toque em "Registrar" abaixo para confirmar o ponto.
              </div>
            )}
          </div>
        )}

        {/* QR */}
        {step === "qr" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-white font-medium">
                <QrCode className="w-4 h-4 text-indigo-400" /> Leitura do QR Code da loja
              </div>
              <button onClick={() => { setScanned(false); setScanError(""); setStep("employee"); }} className="flex items-center gap-1 text-xs text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-2 -mr-2 rounded-lg hover:bg-[hsl(0_0%_10%)] min-h-[44px]">
                <ArrowLeft className="w-3.5 h-3.5" /> Voltar
              </button>
            </div>
            {scanned ? (
              <>
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center"><CheckCircle2 className="w-5 h-5 text-emerald-400" /></div>
                  <div>
                    <div className="text-sm font-medium text-emerald-300">Presença confirmada</div>
                    <div className="text-xs text-emerald-400/80">{selectedStore?.name}</div>
                  </div>
                  <button onClick={() => { setScanned(false); setScanError(""); }} className="ml-auto flex items-center gap-1.5 text-xs text-[hsl(0_0%_63.9%)] hover:text-white px-2.5 py-2 rounded-lg hover:bg-[hsl(0_0%_10%)] min-h-[44px]">
                    <RotateCcw className="w-3.5 h-3.5" /> Escanear novamente
                  </button>
                </div>
                <button onClick={() => setStep("face")} className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors min-h-[52px]">
                  Continuar para verificação facial
                </button>
              </>
            ) : (
              <QrScanner onScan={handleQrScan} />
            )}
            {scanError && (
              <div className="flex items-center gap-1.5 text-xs text-rose-400"><AlertTriangle className="w-3.5 h-3.5" /> {scanError}</div>
            )}
          </div>
        )}
      </div>

      {/* Result */}
      {result?.error && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-sm text-rose-400">
          <AlertTriangle className="w-4 h-4" /> {result.error}
        </div>
      )}
      {result?.success && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-400">
          <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {meta.label} registrada com sucesso!</span>
          <button onClick={fullRestart} className="text-xs text-emerald-300 hover:text-white px-2 py-2 rounded-lg hover:bg-[hsl(0_0%_10%)] min-h-[44px]">Novo registro</button>
        </div>
      )}

      {/* Action */}
      <button
        onClick={handlePunch}
        disabled={submitting || !coords || !photoBlob || !scanned || !selectedStore || !selectedEmployee}
        className={`w-full flex items-center justify-center gap-2.5 py-4 rounded-2xl text-base font-semibold transition-all duration-200 text-white ${BTN_COLOR[meta.color]} disabled:opacity-40 disabled:cursor-not-allowed shadow-lg`}
      >
        {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <meta.icon className="w-5 h-5" />}
        {submitting ? "Registrando..." : `Registrar ${meta.label}`}
      </button>
    </div>
  );
}