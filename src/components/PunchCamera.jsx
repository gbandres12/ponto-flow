import React, { useRef, useEffect, useState } from "react";
import { Camera, Check, Loader2 } from "lucide-react";

export default function PunchCamera({ onCapture, capturedUrl }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: 480, height: 360 },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setReady(true);
      } catch (e) {
        setError("Câmera indisponível. Verifique as permissões do navegador.");
      }
    }
    start();
    return () => {
      active = false;
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function handleCapture() {
    if (!videoRef.current || !canvasRef.current) return;
    setCapturing(true);
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = 480;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        onCapture && onCapture(blob);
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
        <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-rose-400">
          {error}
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