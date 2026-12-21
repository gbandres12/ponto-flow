// Escala de humor usada no check rápido do ponto (1 toque).
// Nota: 5 = muito bem, 1 = mal. "low" e "bad" disparam o pedido de motivo
// e entram nos alertas do painel de clima.

export const MOODS = [
  {
    key: "great",
    score: 5,
    emoji: "😄",
    label: "Muito bem",
    verse: {
      text: "Este é o dia que o Senhor fez; regozijemo-nos e alegremo-nos nele.",
      ref: "Salmos 118:24",
    },
  },
  {
    key: "good",
    score: 4,
    emoji: "🙂",
    label: "Bem",
    verse: {
      text: "O Senhor é a minha força e o meu escudo; nele confiou o meu coração, e fui socorrido.",
      ref: "Salmos 28:7",
    },
  },
  {
    key: "neutral",
    score: 3,
    emoji: "😐",
    label: "Neutro",
    verse: {
      text: "Confia no Senhor de todo o teu coração e não te estribes no teu próprio entendimento.",
      ref: "Provérbios 3:5",
    },
  },
  {
    key: "low",
    score: 2,
    emoji: "😕",
    label: "Para baixo",
    verse: {
      text: "Vinde a mim, todos os que estais cansados e oprimidos, e eu vos aliviarei.",
      ref: "Mateus 11:28",
    },
  },
  {
    key: "bad",
    score: 1,
    emoji: "😞",
    label: "Mal",
    verse: {
      text: "O Senhor está perto dos que têm o coração quebrantado e salva os de espírito oprimido.",
      ref: "Salmos 34:18",
    },
  },
];

// Versículo mostrado antes de a pessoa escolher o humor.
export const INVITE_VERSE = {
  text: "Tudo posso naquele que me fortalece.",
  ref: "Filipenses 4:13",
};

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