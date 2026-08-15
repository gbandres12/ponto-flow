import React, { useRef, useEffect, useState } from "react";
import jsQR from "jsqr";
import { Loader2, ScanLine, CameraOff } from "lucide-react";

export default function QrScanner({ onScan }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const onScanRef = useRef(onScan);
  const [status, setStatus] = useState("starting");
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let live = true;

    function isFrontStream(stream) {
      const track = stream.getVideoTracks()[0];
      const fm = track && track.getSettings && track.getSettings().facingMode;
      return fm === "user";
    }

    async function tryConstraints(opts) {
      try {
        const s = await navigator.mediaDevices.getUserMedia(opts);
        return s;
      } catch {
        return null;
      }
    }

    async function getStream() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("unsupported");
      }
      // 1) Forca a traseira (exact). Em alguns Android o "ideal" e ignorado e
      //    a frontal abre no lugar — o exact obriga a tras, se existir.
      let s = await tryConstraints({ video: { facingMode: { exact: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (s && !isFrontStream(s)) return s;
      if (s) { s.getTracks().forEach((t) => t.stop()); s = null; }

      // 2) Preferencia pela traseira (ideal) — dispositivos que rejeitam o exact.
      s = await tryConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (s && !isFrontStream(s)) return s;
      if (s) { s.getTracks().forEach((t) => t.stop()); s = null; }

      // 3) Enumera dispositivos e escolhe a tras pelo label (alguns Android nao
      //    respeitam facingMode, mas respeitam deviceId).
      try {
        const devs = await navigator.mediaDevices.enumerateDevices();
        const cams = devs.filter((d) => d.kind === "videoinput" && d.deviceId);
        const back = cams.find((d) => /back|rear|traseira|environment|traseir/i.test(d.label) && !/front|frente|selfie|frontal/i.test(d.label))
          || cams.find((d) => !/front|frente|selfie|frontal/i.test(d.label));
        if (back) {
          s = await tryConstraints({ video: { deviceId: { exact: back.deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
          if (s) return s;
        }
      } catch {}

      // 4) Ultima alternativa: qualquer camera.
      s = await tryConstraints({ video: true, audio: false });
      if (s) return s;
      throw new Error("no_camera");
    }

    async function start() {
      try {
        const stream = await getStream();
        if (!live) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.setAttribute("playsinline", "true");
        await video.play().catch(() => {});
        setStatus("scanning");

        const canvas = canvasRef.current || document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        let lastScan = 0;

        const tick = () => {
          if (!live) return;
          rafRef.current = requestAnimationFrame(tick);
          const now = performance.now();
          if (now - lastScan < 200) return; // throttle ~5x/seg
          if (!video || video.readyState !== video.HAVE_ENOUGH_DATA) return;

          const vw = video.videoWidth;
          const vh = video.videoHeight;
          if (!vw || !vh) return;

          // Limita o canvas para o jsQR nao processar frames gigantes no mobile
          const maxSide = 640;
          const scale = Math.min(1, maxSide / Math.max(vw, vh));
          const cw = Math.round(vw * scale);
          const ch = Math.round(vh * scale);
          canvas.width = cw;
          canvas.height = ch;
          ctx.drawImage(video, 0, 0, cw, ch);
          try {
            const imageData = ctx.getImageData(0, 0, cw, ch);
            const code = jsQR(imageData.data, cw, ch, { inversionAttempts: "dontInvert" });
            if (code && code.data) {
              lastScan = now;
              if (onScanRef.current) onScanRef.current(code.data);
              return;
            }
          } catch {}
          lastScan = now;
        };
        tick();
      } catch (e) {
        if (!live) return;
        setStatus("error");
        if (e && e.message === "unsupported") {
          setError("Este navegador não suporta câmera. Acesse via HTTPS em um celular atualizado.");
        } else if (e && (e.name === "NotAllowedError" || e.name === "PermissionDeniedError")) {
          setError("Permissão de câmera negada. Autorize o acesso nas configurações do navegador.");
        } else if (e && (e.name === "NotFoundError" || e.name === "DevicesNotFoundError")) {
          setError("Nenhuma câmera encontrada neste dispositivo.");
        } else {
          setError("Não foi possível acessar a câmera. Verifique as permissões do navegador.");
        }
      }
    }
    start();
    return () => {
      live = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, [retryCount]);

  function retry() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    setError("");
    setStatus("starting");
    setRetryCount((c) => c + 1);
  }

  return (
    <div className="relative rounded-2xl overflow-hidden border border-[hsl(0_0%_14.9%)] bg-black aspect-[4/3]">
      <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
      <canvas ref={canvasRef} className="hidden" />
      {status === "scanning" && (
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-x-6 inset-y-8 border-2 border-white/40 rounded-2xl" />
          <ScanLine className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 text-indigo-400 animate-pulse" />
        </div>
      )}
      {status === "starting" && (
        <div className="absolute inset-0 flex items-center justify-center text-[hsl(0_0%_63.9%)]">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      )}
      {status === "error" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center gap-3">
          <CameraOff className="w-8 h-8 text-rose-400" />
          <p className="text-sm text-rose-400 max-w-xs">{error}</p>
          <button onClick={retry} className="mt-1 px-4 py-2 rounded-lg bg-indigo-500 text-white text-xs font-medium hover:bg-indigo-400 transition-colors min-h-[40px]">
            Tentar novamente
          </button>
        </div>
      )}
    </div>
  );
}