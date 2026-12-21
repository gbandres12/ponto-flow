import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import {
  MapPin, Loader2, CheckCircle2, AlertTriangle, QrCode, Store as StoreIcon,
  UserCircle, RotateCcw, Camera, ArrowLeft, Search,
} from "lucide-react";
import PunchCamera from "@/components/PunchCamera";
import EmployeeDocumentPrompt from "@/components/EmployeeDocumentPrompt";
import MoodCheckPrompt from "@/components/MoodCheckPrompt";
import QrScanner from "@/components/QrScanner";
import { nextPunchType, punchMeta, BTN_COLOR, CHIP_COLOR } from "@/lib/punchTypes";
import { checkEpi } from "@/lib/epiCheck";
import { isNightShiftStore, NIGHT_MORNING_CUTOFF_MIN } from "@/lib/nightShift";
import { isAfternoonDay } from "@/lib/afternoonShift";
import { zonedClockStr, zonedDateLabel, addDaysStr, resolveStoreTz, zonedTimeStr, zonedTodayStr, loadAppTimezone } from "@/lib/timezone";

const STEPS = [
  { key: "qr", label: "QR Code" },
  { key: "employee", label: "Funcionário" },
  { key: "face", label: "Facial" },
];

export default function PunchWizard() {
  const [step, setStep] = useState("qr");
  const [employees, setEmployees] = useState([]);
  const [empStatus, setEmpStatus] = useState({});
  const [loadingEmps, setLoadingEmps] = useState(false);
  const [selectedStore, setSelectedStore] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  // Cadastro das lojas acessíveis pelo quiosque — cada uma pode ter fuso próprio.
  const [storesMap, setStoresMap] = useState({});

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
  const [empSearch, setEmpSearch] = useState("");
  const [todayRecords, setTodayRecords] = useState([]);
  // Data da jornada que a próxima batida continuará — em lojas com turno
  // noturno, batida de madrugada em jornada aberta continua na data de ontem.
  const [journeyDate, setJourneyDate] = useState(null);
  const [loadingToday, setLoadingToday] = useState(false);
  // Aviso anti-confusão no quiosque compartilhado: se a última marcação do
  // funcionário foi há menos de 1 minuto, pede confirmação antes de registrar
  // a próxima (evita que alguém "reaproveite" o aparelho logo em seguida).
  const MIN_GAP_MS = 60_000;
  const [confirmGap, setConfirmGap] = useState(null);
  // Trava de jornada por loja: se o funcionário já tem marcação hoje em outra
  // loja, o quiosque bloqueia a continuidade — o dia deve ser concluído onde
  // começou. Nenhum registro é criado.
  const [storeLock, setStoreLock] = useState(null);
  const [bootsOk, setBootsOk] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Garante que o quiosque use o fuso fixo configurado antes de registrar.
  useEffect(() => { loadAppTimezone(); }, []);

  function applyPosition(p) {
    setCoords({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy });
    setLocLoading(false);
    setLocError(null);
  }

  function handleGeoError(err) {
    // 1 = PERMISSION_DENIED, 2 = POSITION_UNAVAILABLE, 3 = TIMEOUT
    const code = err && typeof err.code === "number" ? err.code : 0;
    if (code === 1) {
      setLocError("Permita o acesso à localização para registrar o ponto.");
    } else {
      // timeout ou sinal indisponível — não é problema de permissão
      setLocError("Não foi possível obter sua localização. Tente novamente.");
    }
    setLocLoading(false);
  }

  function tryGetPosition(opts, onFail) {
    navigator.geolocation.getCurrentPosition(applyPosition, onFail, opts);
  }

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocError("Geolocalização não suportada neste dispositivo.");
      setLocLoading(false);
      return;
    }
    // Primeira tentativa: alta precisão. Se falhar por timeout/sinal, cai para
    // baixa precisão (rede/wifi) que responde rápido mesmo em ambientes internos.
    tryGetPosition(
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 },
      (err) => {
        if (err && err.code === 1) {
          handleGeoError(err); // permissão negada de fato
          return;
        }
        // Fallback de baixa precisão — mais rápido e tolerante a sinal fraco
        tryGetPosition(
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 30000 },
          (err2) => handleGeoError(err2)
        );
      }
    );
  }, []);

  // Fuso efetivo de uma loja (próprio ou padrão da operação).
  function tzOf(storeId) {
    return resolveStoreTz(storesMap[storeId] || null);
  }

  // Lojas que permitem ponto sem QR Code (escolhidas direto na tela) —
  // só aparecem para quem é vinculado a elas (ou admin), nunca no
  // quiosque de outras lojas.
  const [noQrStores, setNoQrStores] = useState([]);
  // Câmera do QR só abre quando a pessoa pede: em lojas com ponto sem QR Code
  // (ex.: CBA Mineração) a tela não pode parecer exigir o escaneamento.
  const [showScanner, setShowScanner] = useState(false);
  useEffect(() => {
    Promise.all([
      base44.auth.me(),
      base44.entities.Store.filter({ qr_optional: true }),
    ])
      .then(([me, stores]) => {
        const isAdmin = (me?.role || "") === "admin";
        setNoQrStores(
          stores.filter(
            (s) => isAdmin || s.created_by_id === me?.id || (s.member_ids || []).includes(me?.id)
          )
        );
      })
      .catch(() => setNoQrStores([]));
  }, []);

  async function handleQrScan(raw) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      setScanError("QR Code não reconhecido.");
      return;
    }
    if (data.v !== "vibepunch" || !data.sid) {
      setScanError("QR Code inválido.");
      return;
    }
    openStore(data.sid, data.sn);
  }

  async function openStore(sid, sn) {
    try {
      // Usa os dados embutidos no QR (id + nome) para nao depender do RLS da loja.
      const store = { id: sid, name: sn || "Loja" };
      const full = await base44.entities.Store.get(sid).catch(() => null);
      // Configuração completa da loja escaneada (turno noturno, fuso, EPI etc.)
      if (full) Object.assign(store, full);
      setSelectedStore(store);
      // A busca digitada pela pessoa anterior não pode continuar valendo: ela
      // filtrava a lista da próxima leitura do QR e escondia nomes.
      setEmpSearch("");
      setStoreLock(null);
      // Carrega os cadastros das lojas acessíveis para resolver o fuso de cada uma.
      const allStores = await base44.entities.Store.list("name").catch(() => []);
      const tzMap = {};
      (allStores || []).forEach((s) => { tzMap[s.id] = s; });
      if (full) tzMap[full.id] = full;
      setStoresMap(tzMap);
      setScanned(true);
      setScanError("");
      setStep("employee");
      setLoadingEmps(true);
      try {
        // Carrega todos os funcionários acessíveis ao usuário (RLS limita ao
        // store_ids). O quiosque mostra todos para que um funcionário
        // cadastrado em outra unidade do grupo consiga encontrar o próprio nome
        // e bater ponto onde está. A trava de jornada (storeLock) impede
        // concluir o dia em loja diferente da que começou.
        // O quadro da LOJA vem do servidor (quem está cadastrado na loja sempre
        // aparece no quiosque dela, independente das permissões do aparelho) e
        // é somado aos funcionários acessíveis ao gestor de outras unidades.
        const [allActive, roster] = await Promise.all([
          base44.entities.Employee.filter({ status: "active" }).catch(() => []),
          base44.functions.invoke("kioskRoster", { store_id: sid }).then((r) => r.data).catch(() => null),
        ]);
        const merged = new Map();
        [...(allActive || []), ...((roster && roster.employees) || [])].forEach((e) => {
          if (e && e.id) merged.set(e.id, e);
        });
        const emps = [...merged.values()];
        setEmployees(emps);
        // Marcações de hoje para mostrar o próximo passo de cada funcionário —
        // "hoje" no fuso da loja de cada um. Em loja com turno noturno, dentro
        // da janela da madrugada, também carrega o dia anterior: quem tem
        // jornada aberta de ontem continua nela (a batida é a saída de ontem).
        const inWindow = (() => {
          if (!isNightShiftStore(full)) return false;
          const [h, m] = zonedTimeStr(new Date().toISOString(), resolveStoreTz(full)).split(":").map(Number);
          return (h || 0) * 60 + (m || 0) < NIGHT_MORNING_CUTOFF_MIN;
        })();
        const dates = new Set(emps.map((e) => zonedTodayStr(tzOf(e.store_id))));
        if (inWindow) {
          emps.forEach((e) => dates.add(addDaysStr(zonedTodayStr(tzOf(e.store_id)), -1)));
        }
        const batches = await Promise.all(
          [...dates].map((d) => base44.entities.PunchRecord.filter({ work_date: d }).catch(() => []))
        );
        const punchMap = new Map();
        [...batches.flat(), ...((roster && roster.punches) || [])].forEach((r) => {
          if (r && r.id) punchMap.set(r.id, r);
        });
        const all = [...punchMap.values()];
        const map = {};
        emps.forEach((emp) => {
          const tz = tzOf(emp.store_id);
          const todayStr = zonedTodayStr(tz);
          const todays = all.filter((r) => r.employee_id === emp.id && r.work_date === todayStr);
          if (!inWindow) {
            if (todays.length) map[emp.id] = todays;
            return;
          }
          const yests = all.filter((r) => r.employee_id === emp.id && r.work_date === addDaysStr(todayStr, -1));
          if (yests.length > 0 && nextPunchType(yests, twoPunchFor(emp, yests)) !== "entry") {
            map[emp.id] = yests; // jornada aberta de ontem continua
          } else if (todays.length) {
            map[emp.id] = todays;
          }
        });
        setEmpStatus(map);
      } catch {
        setEmployees([]);
        setEmpStatus({});
      }
      setLoadingEmps(false);
    } catch {
      setScanError("QR Code não reconhecido.");
    }
  }

  function backToQr() {
    setSelectedStore(null);
    setSelectedEmployee(null);
    setEmployees([]);
    setScanned(false);
    setScanError("");
    setPhotoBlob(null);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(null);
    setResult(null);
    setTodayRecords([]);
    setJourneyDate(null);
    setLoadingToday(false);
    setEmpStatus({});
    setStoreLock(null);
    setShowScanner(false);
    setStep("qr");
  }

  function selectEmployee(emp) {
    setSelectedEmployee(emp);
    setPhotoBlob(null);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(null);
    setResult(null);
    // Reset do historico do dia ANTES de carregar o novo funcionario,
    // evita calcular a proxima marcacao com dados do funcionario anterior.
    setTodayRecords([]);
    setJourneyDate(null);
    setStoreLock(null);
    setBootsOk(false);
    setLoadingToday(true);
    // Marcações do funcionário vêm do servidor — não dependem das permissões do
    // aparelho e já trazem a janela do turno noturno resolvida no fuso da loja.
    base44.functions
      .invoke("kioskRoster", { store_id: selectedStore.id, employee_id: emp.id })
      .then((res) => {
        const ctx = res.data || {};
        const todayDate = ctx.window?.today || zonedTodayStr(tzOf(selectedStore.id));
        const yDate = ctx.window?.yesterday || addDaysStr(todayDate, -1);
        const all = ctx.punches || [];
        const recs = all.filter((r) => r.work_date === todayDate);
        // Trava por loja: qualquer marcação do dia em outra loja bloqueia a
        // continuidade da jornada aqui. Gerentes (Gerente, Sub Gerente,
        // Gerente de Loja, etc.) estão liberados: podem iniciar o dia em uma
        // loja e continuar marcando ponto em outras lojas do grupo.
        const isManagerRole = (emp.role || "").toLowerCase().includes("gerente");
        const other = isManagerRole ? null : recs.find((r) => r.store_id && r.store_id !== selectedStore.id);
        if (other) {
          setStoreLock({ employee: emp, storeName: other.store_name || "outra loja" });
          setSelectedEmployee(null);
          return;
        }
        let journeyRecs = recs;
        let jDate = todayDate;
        // Turno noturno: dentro da janela da madrugada (até 05:59), quem tem
        // jornada aberta de ontem continua nela — a batida de agora é a
        // saída (ou próxima marcação) da jornada de ontem, gravada em ontem.
        if (ctx.window?.inNightWindow) {
          const yRecs = all.filter((r) => r.work_date === yDate);
          if (yRecs.length > 0 && nextPunchType(yRecs, twoPunchFor(emp, yRecs)) !== "entry") {
            journeyRecs = yRecs;
            jDate = yDate;
          }
        }
        setJourneyDate(jDate);
        setTodayRecords(journeyRecs);
        setStep("face");
      })
      .catch(() => {
        setTodayRecords([]);
      })
      .finally(() => setLoadingToday(false));
  }

  function onCapture(blob) {
    setPhotoBlob(blob);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(URL.createObjectURL(blob));
  }

  // Turno único fixo do funcionário, ou dia em que ele chegou só à tarde.
  function twoPunchFor(emp, recs) {
    if (!emp) return false;
    if (emp.two_punch) return true;
    const tz = tzOf(emp.store_id);
    return isAfternoonDay(recs, storesMap[emp.store_id], zonedTodayStr(tz), tz);
  }
  const punchType = nextPunchType(todayRecords, twoPunchFor(selectedEmployee, todayRecords));
  const meta = punchMeta(punchType);
  const stepIdx = STEPS.findIndex((s) => s.key === step);
  const requireEpi = !!(selectedStore && storesMap[selectedStore.id]?.require_epi);

  function lastPunchOf(records) {
    if (!records || records.length === 0) return null;
    return [...records].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))[records.length - 1];
  }

  async function doPunch() {
    if (!selectedStore || !selectedEmployee || !coords || !photoBlob || !scanned) return;
    setSubmitting(true);
    setConfirmGap(null);
    try {
      const file = new File([photoBlob], `punch_${Date.now()}.jpg`, { type: "image/jpeg" });
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const epi = requireEpi ? await checkEpi(file_url, bootsOk) : {};
      const ts = new Date().toISOString();
      await base44.entities.PunchRecord.create({
        ...epi,
        employee_id: selectedEmployee.id,
        employee_name: selectedEmployee.full_name,
        store_id: selectedStore.id,
        store_name: selectedStore.name,
        punch_type: punchType,
        timestamp: ts,
        // Data de trabalho definida na seleção do funcionário: em lojas com
        // turno noturno, a batida de madrugada em jornada aberta de ontem é
        // gravada na data de ontem (journeyDate) — nunca como novo dia.
        work_date: journeyDate || zonedTodayStr(tzOf(selectedStore.id)),
        latitude: coords.latitude,
        longitude: coords.longitude,
        location_accuracy: coords.accuracy,
        photo_url: file_url,
        face_verified: true,
        status: "approved",
      });
      setResult({ success: true, punchType, epiMissing: epi.epi_missing || [] });
      setTodayRecords((prev) => [...prev, { punch_type: punchType, timestamp: ts }]);
    } catch {
      setResult({ error: "Falha ao registrar ponto. Tente novamente." });
    }
    setSubmitting(false);
  }

  async function handlePunch() {
    if (!selectedStore || !selectedEmployee || !coords || !photoBlob || !scanned) return;
    const last = lastPunchOf(todayRecords);
    if (last) {
      const gap = Date.now() - new Date(last.timestamp).getTime();
      if (gap < MIN_GAP_MS) {
        setConfirmGap({
          lastLabel: punchMeta(last.punch_type).label,
          lastTime: zonedTimeStr(last.timestamp, tzOf(selectedEmployee.store_id)),
          nextLabel: meta.label,
        });
        return;
      }
    }
    doPunch();
  }

  function fullRestart() {
    backToQr();
  }

  // Relógio do quiosque: no fuso da loja escaneada; antes disso, o do aparelho
  // (a região onde ele está) para não confundir com outra hora.
  const clockTz = selectedStore ? tzOf(selectedStore.id) : Intl.DateTimeFormat().resolvedOptions().timeZone;
  const fmt = (d) => zonedClockStr(d, clockTz);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Registrar Ponto</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Escaneie o QR Code da loja, selecione o seu nome e faça a verificação facial.</p>
      </div>

      {/* Live clock */}
      <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-gradient-to-br from-[hsl(0_0%_9%)] to-[hsl(0_0%_5%)] p-6 text-center">
        <div className="text-4xl font-display font-semibold tracking-tighter tabular-nums">{fmt(now)}</div>
        <div className="text-sm text-[hsl(0_0%_63.9%)] mt-1.5">
          {zonedDateLabel(now, clockTz)}
        </div>
        {!selectedStore && (
          <div className="text-[11px] text-[hsl(0_0%_45%)] mt-1">
            Hora do aparelho — ao escanear o QR Code (ou escolher a loja), o relógio passa para o fuso da loja.
          </div>
        )}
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
        {/* QR */}
        {step === "qr" && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-white font-medium">
              <QrCode className="w-4 h-4 text-indigo-400" />
              {noQrStores.length > 0 && !showScanner ? "Selecione a loja" : "Leitura do QR Code da loja"}
            </div>
            {scanned && selectedStore ? (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center"><CheckCircle2 className="w-5 h-5 text-emerald-400" /></div>
                <div>
                  <div className="text-sm font-medium text-emerald-300">Loja confirmada</div>
                  <div className="text-xs text-emerald-400/80">{selectedStore.name}</div>
                </div>
                <button onClick={backToQr} className="ml-auto flex items-center gap-1.5 text-xs text-[hsl(0_0%_63.9%)] hover:text-white px-2.5 py-2 rounded-lg hover:bg-[hsl(0_0%_10%)] min-h-[44px]">
                  <RotateCcw className="w-3.5 h-3.5" /> Trocar loja
                </button>
              </div>
            ) : (
              <>
                {noQrStores.length > 0 && !showScanner && (
                  <div className="space-y-2">
                    <div className="text-xs text-[hsl(0_0%_63.9%)]">Lojas com ponto sem QR Code:</div>
                    {noQrStores.map((s) => (
                      <button key={s.id} onClick={() => openStore(s.id, s.name)} className="w-full flex items-center gap-3 rounded-xl border border-[hsl(0_0%_14.9%)] hover:border-indigo-500 hover:bg-indigo-500/5 px-4 py-3 min-h-[52px] text-left text-sm font-medium transition-all">
                        <StoreIcon className="w-4 h-4 text-indigo-400 shrink-0" /> <span className="truncate">{s.name}</span>
                      </button>
                    ))}
                    <button
                      onClick={() => setShowScanner(true)}
                      className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-[hsl(0_0%_14.9%)] px-4 py-3 min-h-[52px] text-xs text-[hsl(0_0%_63.9%)] hover:text-white hover:border-indigo-500 transition-all"
                    >
                      <QrCode className="w-4 h-4" /> Escanear QR Code de outra loja
                    </button>
                  </div>
                )}
                {(showScanner || noQrStores.length === 0) && (
                  <>
                    <QrScanner onScan={handleQrScan} />
                    {showScanner && noQrStores.length > 0 && (
                      <button
                        onClick={() => setShowScanner(false)}
                        className="w-full text-xs text-[hsl(0_0%_63.9%)] hover:text-white py-2 min-h-[44px]"
                      >
                        Voltar para a seleção de loja
                      </button>
                    )}
                  </>
                )}
              </>
            )}
            {scanError && (
              <div className="flex items-center gap-1.5 text-xs text-rose-400"><AlertTriangle className="w-3.5 h-3.5" /> {scanError}</div>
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
              <button onClick={backToQr} className="flex items-center gap-1 text-xs text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-2 -mr-2 rounded-lg hover:bg-[hsl(0_0%_10%)] min-h-[44px]">
                <ArrowLeft className="w-3.5 h-3.5" /> Trocar loja
              </button>
            </div>
            {selectedStore && (
              <div className="text-xs text-[hsl(0_0%_63.9%)]">Ponto na loja: <span className="text-white font-medium">{selectedStore.name}</span></div>
            )}
            {storeLock && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/15 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-rose-400" />
                </div>
                <div>
                  <div className="text-sm font-medium text-rose-300">Jornada iniciada em outra loja</div>
                  <p className="text-xs text-rose-400/90 mt-1 leading-relaxed">
                    <span className="text-white font-medium">{storeLock.employee.full_name}</span> já registrou ponto hoje na loja{" "}
                    <span className="text-white font-medium">{storeLock.storeName}</span>. As marcações do dia devem ser concluídas na mesma loja.
                  </p>
                  <p className="text-[11px] text-[hsl(0_0%_63.9%)] mt-2">
                    Em caso de erro no registro, o gestor pode ajustar pelo painel.
                  </p>
                </div>
              </div>
            )}
            {loadingEmps ? (
              <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]"><Loader2 className="w-4 h-4 animate-spin" /> Carregando funcionários...</div>
            ) : employees.length === 0 ? (
              <p className="text-sm text-[hsl(0_0%_63.9%)]">Nenhum funcionário cadastrado no sistema.</p>
            ) : (
              <>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(0_0%_63.9%)]" />
                  <input
                    value={empSearch}
                    onChange={(e) => setEmpSearch(e.target.value)}
                    placeholder="Pesquisar funcionário..."
                    className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm placeholder:text-[hsl(0_0%_45%)] focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="grid gap-2">
                  {employees
                    .filter((e) => (e.full_name || "").toLowerCase().includes(empSearch.toLowerCase().trim()))
                    .sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "", "pt-BR"))
                    .map((e) => {
                      const nxt = punchMeta(nextPunchType(empStatus[e.id] || [], twoPunchFor(e, empStatus[e.id] || [])));
                      const NextIcon = nxt.icon;
                      return (
                        <button
                          key={e.id}
                          onClick={() => selectEmployee(e)}
                          className="text-left flex items-center gap-3 rounded-xl border border-[hsl(0_0%_14.9%)] hover:border-indigo-500 hover:bg-indigo-500/5 active:scale-[0.98] px-4 py-3.5 min-h-[56px] transition-all"
                        >
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500/20 to-violet-500/10 flex items-center justify-center text-xs font-semibold text-indigo-300">
                            {(e.full_name || "?").slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium truncate">{e.full_name}</div>
                            {e.role && <div className="text-xs text-[hsl(0_0%_63.9%)] truncate">{e.role}</div>}
                          </div>
                          <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-lg shrink-0 ${CHIP_COLOR[nxt.color]}`}>
                            <NextIcon className="w-3 h-3" /> {nxt.label}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </>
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
              <button onClick={() => setStep("employee")} className="flex items-center gap-1 text-xs text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-2 -mr-2 rounded-lg hover:bg-[hsl(0_0%_10%)] min-h-[44px]">
                <ArrowLeft className="w-3.5 h-3.5" /> Voltar
              </button>
            </div>
            {selectedEmployee && (
              <div className="text-xs text-[hsl(0_0%_63.9%)]">
                Olá, <span className="text-white font-medium">{selectedEmployee.full_name}</span> ·{" "}
                {loadingToday ? (
                  <span className="text-[hsl(0_0%_63.9%)]">verificando marcações de hoje…</span>
                ) : (
                  <>próxima marcação: <span className="text-indigo-400 font-medium">{meta.label}</span></>
                )}
              </div>
            )}
            {requireEpi && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
                <p className="text-xs text-amber-300">Unidade com EPI obrigatório: na foto devem aparecer o <b>capacete</b> e o <b>colete</b>.</p>
                <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
                  <input type="checkbox" checked={bootsOk} onChange={(e) => setBootsOk(e.target.checked)} className="w-5 h-5 accent-amber-500" />
                  <span className="text-sm">Declaro que estou usando bota de segurança</span>
                </label>
              </div>
            )}
            <PunchCamera onCapture={onCapture} capturedUrl={photoUrl} />
            {photoBlob && (
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-400">
                <CheckCircle2 className="w-4 h-4" /> Foto validada. Toque em "Registrar" para confirmar.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Documento pendente de assinatura — aparece logo após a batida */}
      {result?.success && selectedEmployee && (
        <EmployeeDocumentPrompt employee={selectedEmployee} />
      )}

      {/* Check de humor do ponto — 1 toque, opcional (entrada e saída) */}
      {result?.success && selectedEmployee && (
        <MoodCheckPrompt
          employee={selectedEmployee}
          store={selectedStore}
          punchType={result.punchType}
        />
      )}

      {/* Result */}
      {result?.error && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-sm text-rose-400">
          <AlertTriangle className="w-4 h-4" /> {result.error}
        </div>
      )}
      {result?.success && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-400">
          <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {punchMeta(result.punchType).label} registrada com sucesso!</span>
          <button onClick={fullRestart} className="text-xs text-emerald-300 hover:text-white px-2 py-2 rounded-lg hover:bg-[hsl(0_0%_10%)] min-h-[44px]">Novo registro</button>
        </div>
      )}
      {result?.success && result.epiMissing?.length > 0 && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-sm text-amber-300">
          <AlertTriangle className="w-4 h-4 shrink-0" /> EPI incompleto: {result.epiMissing.join(", ")}. O gestor será avisado.
        </div>
      )}

      {/* Confirmação anti-confusão (quiosque compartilhado) */}
      {confirmGap && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setConfirmGap(null)}>
          <div className="w-full max-w-sm rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 text-amber-400 mb-3">
              <AlertTriangle className="w-5 h-5" />
              <span className="font-medium">Aparelho em uso rápido</span>
            </div>
            <p className="text-sm text-[hsl(0_0%_80%)] leading-relaxed">
              A última marcação foi <span className="text-white font-medium">{confirmGap.lastLabel}</span> às {confirmGap.lastTime},
              há menos de 1 minuto. Confirma registrar <span className="text-white font-medium">{confirmGap.nextLabel}</span> agora?
            </p>
            <p className="text-xs text-[hsl(0_0%_63.9%)] mt-2">Se outra pessoa for usar o aparelho, ela deve selecionar o próprio nome no passo anterior.</p>
            <div className="flex items-center gap-2 mt-5">
              <button
                onClick={() => setConfirmGap(null)}
                className="flex-1 py-3 rounded-xl bg-[hsl(0_0%_10%)] text-sm text-[hsl(0_0%_80%)] hover:bg-[hsl(0_0%_14.9%)] min-h-[48px]"
              >
                Cancelar
              </button>
              <button
                onClick={doPunch}
                className="flex-1 py-3 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 min-h-[48px]"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Action */}
      <button
        onClick={handlePunch}
        disabled={submitting || loadingToday || !coords || !photoBlob || !scanned || !selectedStore || !selectedEmployee || !!result?.success}
        className={`w-full flex items-center justify-center gap-2.5 py-4 rounded-2xl text-base font-semibold transition-all duration-200 text-white ${BTN_COLOR[meta.color]} disabled:opacity-40 disabled:cursor-not-allowed shadow-lg`}
      >
        {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <meta.icon className="w-5 h-5" />}
        {submitting ? "Registrando..." : `Registrar ${meta.label}`}
      </button>
    </div>
  );
}