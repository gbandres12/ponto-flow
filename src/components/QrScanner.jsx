import React, { useRef, useEffect, useState } from "react";
import { Loader2, ScanLine, CameraOff } from "lucide-react";

export default function QrScanner({ onScan }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const [status, setStatus] = useState("starting");
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    if (!("BarcodeDetector" in window)) {
      setStatus("unsupported");
      return;
    }

    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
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
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        const tick = async () => {
          if (!live) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes && codes.length && codes[0].rawValue) {
              onScan && onScan(codes[0].rawValue);
              return;
            }
          } catch {}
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
  }, []);

  if (status === "unsupported") {
    return (
      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-6 flex flex-col items-center text-center gap-2 min-h-[225px] justify-center">
        <CameraOff className="w-8 h-8 text-amber-400" />
        <p className="text-sm font-medium text-amber-300">Leitor não suportado</p>
        <p className="text-xs text-[hsl(0_0%_63.9%)]">Use o Google Chrome ou Microsoft Edge no celular para escanear o QR Code da loja.</p>
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl overflow-hidden border border-[hsl(0_0%_14.9%)] bg-black aspect-[4/3]">
      <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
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
        <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center gap-2">
          <CameraOff className="w-8 h-8 text-rose-400" />
          <p className="text-sm text-rose-400">{error}</p>
        </div>
      )}
    </div>
  );
}