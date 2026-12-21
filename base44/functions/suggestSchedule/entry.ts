import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const WEEK_DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_LABELS = {
  sunday: "domingo",
  monday: "segunda",
  tuesday: "terça",
  wednesday: "quarta",
  thursday: "quinta",
  friday: "sexta",
  saturday: "sábado",
};

// Resume a jornada semanal da loja em texto ("segunda: 08:30-17:00 (almoço 12:00-13:00)").
function summarizeWeek(ws) {
  if (!ws || typeof ws !== "object") return "não configurada";
  return WEEK_DAYS.map((d) => {
    const cfg = ws[d];
    if (!cfg) return `${DAY_LABELS[d]}: não configurado`;
    if (!cfg.workday) return `${DAY_LABELS[d]}: folga`;
    const shifts = (cfg.shifts || [])
      .filter((s) => s && s.start && s.end)
      .map((s) => {
        const brk = s.break_start && s.break_end ? ` (almoço ${s.break_start}-${s.break_end})` : "";
        return `${s.start}-${s.end}${brk}`;
      });
    return `${DAY_LABELS[d]}: ${shifts.length ? shifts.join(" + ") : "sem turno"}`;
  }).join("; ");
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const storeIds = Array.isArray(body.store_ids)
      ? body.store_ids.filter((id) => typeof id === "string").slice(0, 50)
      : [];
    if (!storeIds.length) {
      return Response.json({ error: "Selecione ao menos uma loja." }, { status: 400 });
    }

    const [stores, employees] = await Promise.all([
      base44.entities.Store.filter({ id: { $in: storeIds } }).catch(() => []),
      base44.entities.Employee.filter({ status: "active" }).catch(() => []),
    ]);

    const counts = {};
    (employees || []).forEach((e) => {
      if (storeIds.includes(e.store_id)) counts[e.store_id] = (counts[e.store_id] || 0) + 1;
    });

    const storeInfo = (stores || []).map((s) => ({
      nome: s.name,
      fuso: s.timezone || "padrão da operação",
      funciona_sabado: !!s.works_saturday,
      turno_noturno: !!s.night_shift_enabled,
      jornada_semanal_atual: summarizeWeek(s.weekly_schedule),
      funcionarios_ativos: counts[s.id] || 0,
    }));

    const prompt = `Você é especialista em escala de trabalho no varejo brasileiro. Recomende UMA escala 5x2 (5 dias trabalhados e 2 dias de folga) para as lojas abaixo.

Regras obrigatórias:
- No máximo 8 horas por dia e 44 horas por semana (CLT).
- Jornada acima de 6 horas exige intervalo de almoço de no mínimo 1 hora.
- A mesma grade vale para todos os funcionários das lojas selecionadas.
- Escolha os 2 dias de folga que causem menos impacto operacional. Prefira domingo quando a loja não abre aos domingos e, se a loja funciona no sábado, avalie manter sábado como dia trabalhado.
- Use como referência os horários de abertura/fechamento já cadastrados na jornada semanal de cada loja. Se houver turno noturno, mantenha o horário coerente com a jornada existente.
- Horários no formato 24h "HH:MM".
- Se o sábado for dia de trabalho, informe o horário específico do sábado (normalmente mais curto) no campo "saturday".
- Seja estratégico: evite dois dias de folga seguidos se isso deixar a loja sem equipe em dia de maior movimento; concentre folgas nos dias mais fracos.

Lojas (dados reais):
${JSON.stringify(storeInfo, null, 2)}

Responda em português do Brasil, com justificativa curta e objetiva voltada ao dono do negócio.`;

    const suggestion = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: {
        type: "object",
        properties: {
          days_off: {
            type: "array",
            description: "Os dois dias de folga da escala 5x2",
            items: { type: "string", enum: WEEK_DAYS },
          },
          start: { type: "string", description: "Entrada HH:MM" },
          end: { type: "string", description: "Saída HH:MM" },
          break_start: { type: "string", description: "Início do almoço HH:MM" },
          break_end: { type: "string", description: "Fim do almoço HH:MM" },
          saturday: {
            type: "object",
            description: "Horário específico do sábado, quando o sábado for dia de trabalho",
            properties: {
              start: { type: "string" },
              end: { type: "string" },
              break_start: { type: "string" },
              break_end: { type: "string" },
            },
          },
          weekly_hours: { type: "number", description: "Carga semanal total em horas" },
          rationale: { type: "string", description: "Justificativa estratégica em 2 a 4 frases" },
          notes: {
            type: "array",
            description: "Até 3 observações práticas para o gestor",
            items: { type: "string" },
          },
        },
        required: ["days_off", "start", "end", "break_start", "break_end", "rationale"],
      },
    });

    return Response.json({ suggestion, stores: storeInfo });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}