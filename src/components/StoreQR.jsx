import React from "react";
import { Download, Printer } from "lucide-react";

export default function StoreQR({ store }) {
  const payload = JSON.stringify({ v: "vibepunch", sid: store.id, sn: store.name });
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=12&data=${encodeURIComponent(payload)}`;

  async function download() {
    try {
      const res = await fetch(qrUrl);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `qrcode-${(store.name || "loja").replace(/\s+/g, "-").toLowerCase()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {}
  }

  function printQR() {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(
      `<html><head><title>QR Code — ${store.name}</title></head>
       <body style="font-family: sans-serif; text-align:center; padding: 40px;">
         <h2 style="margin-bottom: 4px;">${store.name}</h2>
         <p style="color:#555; margin: 0 0 20px;">Escaneie para bater o ponto</p>
         <img src="${qrUrl}" width="300" height="300" />
         <p style="color:#888; margin-top: 16px; font-size: 12px;">VibePunch</p>
       </body></html>`
    );
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 500);
  }

  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-white p-4 flex flex-col items-center gap-3">
      <img src={qrUrl} alt={`QR Code ${store.name}`} width={170} height={170} className="rounded-lg" />
      <div className="text-center">
        <div className="text-sm font-medium text-black">{store.name}</div>
        <div className="text-xs text-gray-500">QR Code da loja</div>
      </div>
      <div className="flex gap-2">
        <button
          onClick={download}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-gray-800"
        >
          <Download className="w-3.5 h-3.5" /> Baixar
        </button>
        <button
          onClick={printQR}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 text-black text-xs font-medium hover:bg-gray-100"
        >
          <Printer className="w-3.5 h-3.5" /> Imprimir
        </button>
      </div>
    </div>
  );
}