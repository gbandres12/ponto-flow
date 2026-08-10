import React, { useRef, useEffect, useState } from "react";
import { Camera, Check, Loader2 } from "lucide-react";

export default function PunchCamera({ onCapture, capturedUrl }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    async function start() {
      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "user" },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          // Aguarda o primeiro frame real antes de liberar a captura (evita foto preta no mobile).
          const onFrame = () => {
            if (!active) return;
            if (video.videoWidth > 0) {
              setReady(true);
            }
          };
          video.addEventListener("loadeddata", onFrame);
          video.addEventListener("playing", onFrame);
          await video.play().catch(() => {});
        }
      } catch (e) {
        if (active) setError("Câmera indisponível. Verifique as permissões do navegador.");
      }
    }
    start();
    return () => {
      active = false;
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, [retryCount]);

  function retry() {
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    setError(null);
    setReady(false);
    setRetryCount((c) => c + 1);
  }

  async function handleCapture() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    // Garante que há um frame válido antes de capturar.
    if (video.readyState < 2 || !video.videoWidth) {
      setCapturing(true);
      const t = setInterval(() => {
        if (video.readyState >= 2 && video.videoWidth) {
          clearInterval(t);
          setCapturing(false);
          handleCapture();
        }
      }, 100);
      setTimeout(() => clearInterval(t), 3000);
      return;
    }
    setCapturing(true);
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0) {
          onCapture && onCapture(blob);
        }
        setCapturing(false);
      },
      "image/jpeg",
      0.85
    );
  }

  if (capturedUrl) {
    return (
      <div className="relative rounded-2xl overflow-hidden border border-[hsl(0_0%_14.9%)] bg-black aspect-[4/3] flex items-center justify-center">
        <img src={capturedUrl} alt="Foto de verificação" className="w-full h-full object-cover" />
        <div className="absolute top-3 right-3 w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center">
          <Check className="w-4 h-4 text-white" />
        </div>
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl overflow-hidden border border-[hsl(0_0%_14.9%)] bg-black aspect-[4/3]">
      <video ref={videoRef} className={`w-full h-full object-cover ${ready ? "" : "opacity-0"}`} muted playsInline />
      <canvas ref={canvasRef} className="hidden" />
      {!ready && !error && (
        <div className="absolute inset-0 flex items-center justify-center text-[hsl(0_0%_63.9%)]">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center gap-3">
          <p className="text-sm text-rose-400 max-w-xs">{error}</p>
          <button onClick={retry} className="px-4 py-2 rounded-lg bg-indigo-500 text-white text-xs font-medium hover:bg-indigo-400 transition-colors min-h-[40px]">
            Tentar novamente
          </button>
        </div>
      )}
      {ready && (
        <>
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute inset-x-8 inset-y-6 border-2 border-white/30 rounded-3xl" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 border-2 border-indigo-400/60 rounded-full" />
          </div>
          <button
            onClick={handleCapture}
            disabled={capturing}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 px-6 py-3.5 rounded-full bg-white text-black text-base font-medium hover:bg-white/90 disabled:opacity-60 active:scale-95 transition-all shadow-lg min-h-[48px]"
          >
            {capturing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />}
            {capturing ? "Capturando..." : "Verificar rosto"}
          </button>
        </>
      )}
    </div>
  );
}