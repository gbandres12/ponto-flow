// Escala de humor usada no check rápido do ponto (1 toque).
// Nota: 5 = muito bem, 1 = mal. "low" e "bad" disparam o pedido de motivo
// e entram nos alertas do painel de clima.

export const MOODS = [
  { key: "great", score: 5, emoji: "😄", label: "Muito bem" },
  { key: "good", score: 4, emoji: "🙂", label: "Bem" },
  { key: "neutral", score: 3, emoji: "😐", label: "Neutro" },
  { key: "low", score: 2, emoji: "😕", label: "Para baixo" },
  { key: "bad", score: 1, emoji: "😞", label: "Mal" },
];

export const MOOD_BY_KEY = MOODS.reduce((acc, m) => ({ ...acc, [m.key]: m }), {});

export function moodMeta(key) {
  return MOOD_BY_KEY[key] || { key, score: 3, emoji: "😐", label: "—" };
}

export const LOW_MOOD_SCORE = 2;

export function isLowMood(key) {
  return (MOOD_BY_KEY[key]?.score ?? 5) <= LOW_MOOD_SCORE;
}

// Motivos sugeridos quando o humor é baixo.
export const MOOD_REASONS = [
  "Cansaço",
  "Carga de trabalho",
  "Problema pessoal",
  "Falta de reconhecimento",
  "Estrutura da loja",
  "Relacionamento com a equipe",
];