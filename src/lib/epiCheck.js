import { base44 } from "@/api/base44Client";

// Analisa a foto da batida: capacete e colete pela imagem; bota por declaração.
export async function checkEpi(photoUrl, bootsDeclared) {
  let helmet = false, vest = false;
  try {
    const r = await base44.integrations.Core.InvokeLLM({
      prompt:
        "Analise a foto de um trabalhador de mineração tirada no registro de ponto. " +
        "Responda se ele está visivelmente usando CAPACETE de segurança na cabeça e COLETE de segurança (refletivo/alta visibilidade) no tronco. " +
        "Só responda true quando o item estiver claramente visível na foto.",
      file_urls: [photoUrl],
      response_json_schema: {
        type: "object",
        properties: { capacete: { type: "boolean" }, colete: { type: "boolean" } },
      },
    });
    helmet = !!r?.capacete;
    vest = !!r?.colete;
  } catch {}
  const missing = [];
  if (!helmet) missing.push("capacete");
  if (!vest) missing.push("colete");
  if (!bootsDeclared) missing.push("bota");
  return { epi_checked: true, epi_helmet: helmet, epi_vest: vest, epi_boots_declared: !!bootsDeclared, epi_missing: missing };
}

// Resumo do EPI de um dia a partir das batidas: "Completo" ou "Falta: ...".
export function epiDayLabel(dayPunches) {
  const checked = (dayPunches || []).filter((p) => p.epi_checked);
  if (checked.length === 0) return "";
  const miss = new Set();
  checked.forEach((p) => (p.epi_missing || []).forEach((m) => miss.add(m)));
  return miss.size === 0 ? "Completo" : `Falta: ${[...miss].join(", ")}`;
}