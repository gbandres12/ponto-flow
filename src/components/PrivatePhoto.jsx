import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Image } from "@/components/ui/image";

// Fotos novas ficam privadas (guardamos o identificador); fotos antigas têm link direto.
export default function PrivatePhoto({ src, ...props }) {
  const isPublic = /^https?:/.test(src || "");
  const [url, setUrl] = useState(isPublic ? src : null);

  useEffect(() => {
    if (!src || isPublic) { setUrl(src); return; }
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: src, expires_in: 3600 })
      .then((r) => setUrl(r.signed_url)).catch(() => setUrl(null));
  }, [src, isPublic]);

  if (!url) return <div className={`${props.className || ""} bg-[hsl(0_0%_10%)]`} />;
  return <Image src={url} {...props} />;
}