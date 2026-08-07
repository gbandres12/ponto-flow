import React, { useRef, useEffect, useState } from "react";
import jsQR from "jsqr";
import { Loader2, ScanLine, CameraOff } from "lucide-react";

export default function QrScanner({ onScan }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const [status, setStatus] = useState("starting");
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let live = true;

    async function getStream() {
      // Tenta a câmera traseira primeiro; se falhar, usa qualquer câmera disponível.
      const tries = [
        { video: { facingMode: { exact: "environment" } }, audio: false },
        { video: { facingMode: "environment" }, audio: false },
        { video: true, audio: false },
      ];
      for (const opts of tries) {
        try {
          return await navigator.mediaDevices.getUserMedia(opts);
        } catch (e) {
          if (opts === tries[tries.length - 1]) throw e;
        }
      }
    }

    async function start() {
      // Aguarda a câmera frontal (facial) ser liberada antes de solicitar a traseira.
      await new Promise((r) => setTimeout(r, 500));
      if (!live) return;
      try {
        const stream = await getStream();
        if (!live) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setStatus("scanning");
        const canvas = canvasRef.current || document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });

        const tick = () => {
          if (!live) return;
          const video = videoRef.current;
          if (video && video.readyState === video.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;
            if (w && h) {
              canvas.width = w;
              canvas.height = h;
              ctx.drawImage(video, 0, 0, w, h);
              try {
                const imageData = ctx.getImageData(0, 0, w, h);
                const code = jsQR(imageData.data, w, h, {
                  inversionAttempts: "dontInvert",
                });
                if (code && code.data) {
                  if (onScan) onScan(code.data);
                  return;
                }
              } catch {}
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch (e) {
        setStatus("error");
        setError("Não foi possível acessar a câmera. Verifique as permissões do navegador.");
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