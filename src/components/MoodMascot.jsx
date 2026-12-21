import React from "react";

// Mascote cachorro em SVG: a expressão muda conforme o humor escolhido.
// Animações em SMIL (rabinho, cabeça, brilhos e lágrima) — sem dependências.

const FACES = {
  invite: { eyes: "happy", mouth: "smile", droop: 0, tail: "up", bob: true, wag: "slow" },
  great: { eyes: "happy", mouth: "open", droop: 0, tail: "up", bob: true, wag: "fast", sparkles: true },
  good: { eyes: "open", mouth: "smile", droop: 0, tail: "up", bob: true, wag: "slow" },
  neutral: { eyes: "open", mouth: "flat", droop: 3, tail: "up", bob: true, wag: "slow" },
  low: { eyes: "open", mouth: "frown", droop: 9, tail: "down", bob: false, wag: false },
  bad: { eyes: "sad", mouth: "sad", droop: 15, tail: "down", bob: false, wag: false, tear: true },
};

const WAG_DUR = { fast: "0.7s", slow: "1.6s" };

const FUR = "#e0a35c";
const FUR_DARK = "#b97b3c";
const CREAM = "#f7e6cf";
const DARK = "#2a1e14";
const PINK = "#f08a8a";

export default function MoodMascot({ mood, className = "w-20 h-20" }) {
  const f = FACES[mood] || FACES.invite;
  const tailD =
    f.tail === "up"
      ? "M166 160 C 192 150, 202 130, 190 116"
      : "M166 174 C 190 182, 198 196, 188 208";

  return (
    <svg
      viewBox="0 0 240 220"
      className={className}
      role="img"
      aria-label="Mascote do humor"
    >
      {/* Rabinho */}
      <g>
        <path d={tailD} stroke={FUR_DARK} strokeWidth="14" strokeLinecap="round" fill="none" />
        {f.wag && (
          <animateTransform
            attributeName="transform"
            type="rotate"
            values="-8 168 162; 12 168 162; -8 168 162"
            dur={WAG_DUR[f.wag]}
            repeatCount="indefinite"
          />
        )}
      </g>

      {/* Corpo, barriga e patas */}
      <ellipse cx="120" cy="166" rx="54" ry="44" fill={FUR} />
      <ellipse cx="120" cy="176" rx="33" ry="29" fill={CREAM} />
      <rect x="86" y="186" width="26" height="20" rx="10" fill={CREAM} />
      <rect x="128" y="186" width="26" height="20" rx="10" fill={CREAM} />

      {/* Cabeça (sobe e desce devagar quando o humor é bom) */}
      <g>
        {f.bob && (
          <animateTransform
            attributeName="transform"
            type="translate"
            values="0 0; 0 -4; 0 0"
            dur="2.4s"
            repeatCount="indefinite"
          />
        )}

        {/* Orelhas */}
        <ellipse
          cx="64"
          cy="104"
          rx="16"
          ry="32"
          fill={FUR_DARK}
          transform={`rotate(${16 + f.droop} 70 84)`}
        />
        <ellipse
          cx="176"
          cy="104"
          rx="16"
          ry="32"
          fill={FUR_DARK}
          transform={`rotate(${-16 - f.droop} 170 84)`}
        />

        {/* Rosto */}
        <circle cx="120" cy="90" r="50" fill={FUR} />

        {/* Bochechas */}
        <ellipse cx="84" cy="102" rx="9" ry="6" fill={PINK} opacity="0.45" />
        <ellipse cx="156" cy="102" rx="9" ry="6" fill={PINK} opacity="0.45" />

        {/* Olhos */}
        {f.eyes === "happy" && (
          <>
            <path d="M93 84 Q101 76 109 84" stroke={DARK} strokeWidth="5.5" fill="none" strokeLinecap="round" />
            <path d="M131 84 Q139 76 147 84" stroke={DARK} strokeWidth="5.5" fill="none" strokeLinecap="round" />
          </>
        )}
        {f.eyes === "open" && (
          <>
            <circle cx="101" cy="82" r="6.5" fill={DARK} />
            <circle cx="139" cy="82" r="6.5" fill={DARK} />
            <circle cx="103" cy="79.5" r="2.1" fill="#ffffff" opacity="0.9" />
            <circle cx="141" cy="79.5" r="2.1" fill="#ffffff" opacity="0.9" />
          </>
        )}
        {f.eyes === "sad" && (
          <>
            <circle cx="101" cy="84" r="6.5" fill={DARK} />
            <circle cx="139" cy="84" r="6.5" fill={DARK} />
            <circle cx="103" cy="81.5" r="2.1" fill="#ffffff" opacity="0.9" />
            <circle cx="141" cy="81.5" r="2.1" fill="#ffffff" opacity="0.9" />
            <path d="M90 72 L106 78" stroke={DARK} strokeWidth="4.5" strokeLinecap="round" />
            <path d="M150 72 L134 78" stroke={DARK} strokeWidth="4.5" strokeLinecap="round" />
          </>
        )}

        {/* Focinho */}
        <ellipse cx="120" cy="112" rx="32" ry="24" fill={CREAM} />
        <ellipse cx="120" cy="104" rx="11" ry="8.5" fill={DARK} />
        <ellipse cx="116" cy="101" rx="3" ry="2" fill="#ffffff" opacity="0.5" />

        {/* Boca */}
        {f.mouth === "smile" && (
          <>
            <path d="M120 112 v6" stroke={DARK} strokeWidth="4" strokeLinecap="round" />
            <path d="M120 118 q -10 10 -17 1" stroke={DARK} strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M120 118 q 10 10 17 1" stroke={DARK} strokeWidth="4" fill="none" strokeLinecap="round" />
          </>
        )}
        {f.mouth === "open" && (
          <>
            <path d="M107 114 Q120 134 133 114 Z" fill="#5b3a24" />
            <path d="M113 123 Q120 137 127 123 Z" fill="#f4737d" />
          </>
        )}
        {f.mouth === "flat" && (
          <path d="M108 122 h24" stroke={DARK} strokeWidth="4" strokeLinecap="round" />
        )}
        {f.mouth === "frown" && (
          <path d="M108 126 q 12 -11 24 0" stroke={DARK} strokeWidth="4" fill="none" strokeLinecap="round" />
        )}
        {f.mouth === "sad" && (
          <path d="M110 129 q 10 -10 20 0" stroke={DARK} strokeWidth="4" fill="none" strokeLinecap="round" />
        )}

        {/* Coleira e plaquinha */}
        <rect x="82" y="138" width="76" height="13" rx="6.5" fill="#38bdf8" />
        <circle cx="120" cy="155" r="7" fill="#fbbf24" />
      </g>

      {/* Lágrima */}
      {f.tear && (
        <g>
          <ellipse cx="99" cy="98" rx="4.5" ry="6.5" fill="#7dd3fc">
            <animate attributeName="cy" values="96;118;96" dur="2.4s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="1;0.15;1" dur="2.4s" repeatCount="indefinite" />
          </ellipse>
        </g>
      )}

      {/* Brilhos */}
      {f.sparkles && (
        <>
          <g>
            <path d="M50 40 l4 9 9 4 -9 4 -4 9 -4 -9 -9 -4 9 -4 z" fill="#fbbf24">
              <animate attributeName="opacity" values="0.2;1;0.2" dur="1.6s" repeatCount="indefinite" />
            </path>
          </g>
          <g>
            <path d="M196 60 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" fill="#fbbf24">
              <animate attributeName="opacity" values="1;0.2;1" dur="1.6s" repeatCount="indefinite" />
            </path>
          </g>
        </>
      )}
    </svg>
  );
}