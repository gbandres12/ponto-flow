import { createClientFromRequest } from "npm:@base44/sdk@0.8.44";
import { secrets } from "base44:runtime";
import { sendTelegramMessage, callTelegram } from "../../shared/telegram.ts";
import { zonedToday, dayFactsForEmployee } from "../../shared/pontoFacts.ts";

// Avisos diários do Telegram.
//
// Ações:
//  - bot_info: dados do robô (para o painel de configuração)
//  - setup_webhook: registra o webhook no Telegram (admin)
//  - test: envia agora o resumo do dia ao gestor logado (não marca o dia como enviado)
//  - digest: disparado pelo workflow a cada 15 min — processa os gestores que
//    chegaram ao horário do aviso deles, no fuso da operação, sem repetir no mesmo dia
//
// Os fatos (faltas, atrasos, batidas incompletas) vêm de pontoFacts.ts, que
// espelha as regras do motor de banco de horas. A IA apenas redige a mensagem
// em linguagem natural — nunca calcula. O envio usa o fuso fixo da operação.

const DEFAULT_TZ = "America/Sao_Paulo";

function fmtDate(dateStr) {
  const [y, m, d] = String(dateStr || "").split("-");
  return `${d}/${m}/${y}`;
}

async function loadTimezone(svc) {
  try {
    const recs = await svc.entities.AppSetting.filter({ key: "timezone" });
    const v = recs && recs[0] && recs[0].value;
    if (v) return v;
  } catch {}
  return DEFAULT_TZ;
}

async function loadDayData(svc, dateStr) {
  const [stores, employees, punches, absences, adjustments, vacations, holidays] = await Promise.all([
    svc.entities.Store.list("name", 500),
    svc.entities.Employee.list("-created_date", 500),
    svc.entities.PunchRecord.list("-timestamp", 3000),
    svc.entities.Absence.filter({ date: dateStr }, "-created_date", 1000),
    svc.entities.DayAdjustment.filter({ date: dateStr }, "-created_date", 1000),
    svc.entities.Vacation.list("-created_date", 1000),
    svc.entities.Holiday.list("date", 1000),
  ]);
  return { stores, employees, punches, absences, adjustments, vacations, holidays };
}

// Pendências do dia, agrupadas por loja, já filtradas pelos avisos que o
// gestor escolheu receber. storeIds = null significa todas as lojas (dono).
function collectAlerts(cfg, data, dateStr, tz, storeIds) {
  const byStore = {};
  data.employees.forEach((emp) => {
    if (emp.status === "terminated") return;
    if (storeIds && !storeIds.includes(emp.store_id)) return;
    const store = data.stores.find((s) => s.id === emp.store_id);
    if (!store) return;
    const f = dayFactsForEmployee({
      employee: emp, store,
      punches: data.punches, absences: data.absences, vacations: data.vacations,
      adjustments: data.adjustments, holidays: data.holidays,
      dateStr, tz,
    });
    if (!f || f.skip) return;

    let entry;
    if (f.falta) {
      if (!cfg.alert_faltas) return;
      entry = { nome: emp.full_name, pendencia: "nao_bateu_ponto" };
    } else {
      const lateMin = cfg.alert_atrasos ? f.lateMin : 0;
      const missing = cfg.alert_incompletas ? f.missing : [];
      if (lateMin <= 0 && missing.length === 0) return;
      entry = { nome: emp.full_name, entrada: f.entryTime, atraso_min: lateMin, batidas_faltantes: missing };
    }
    const key = store.name || store.id;
    (byStore[key] = byStore[key] || []).push(entry);
  });
  return Object.entries(byStore).map(([loja, funcionarios]) => ({ loja, funcionarios }));
}

function fallbackText(payload, hour) {
  const greet = hour >= 18 ? "Boa noite" : hour >= 12 ? "Boa tarde" : "Bom dia";
  const lines = [];
  (payload.lojas || []).forEach((l) => {
    l.funcionarios.forEach((f) => {
      if (f.pendencia === "nao_bateu_ponto") {
        lines.push(`${f.nome} (${l.loja}): não bateu ponto hoje.`);
      } else {
        const bits = [];
        if (f.atraso_min > 0) bits.push(`entrou às ${f.entrada}, ${f.atraso_min} min de atraso`);
        if (f.batidas_faltantes && f.batidas_faltantes.length > 0) {
          bits.push(`sem registrar ${f.batidas_faltantes.join(", ")}`);
        }
        lines.push(`${f.nome} (${l.loja}): ${bits.join("; ")}.`);
      }
    });
  });
  if (lines.length === 0) {
    return `${greet}! Resumo de ${payload.data}: dia sem pendências — todas as batidas em ordem. Bom descanso!`;
  }
  return `${greet}! Resumo de ${payload.data}:\n${lines.join("\n")}`;
}

// A IA só redige a partir dos fatos já calculados — nunca calcula nada.
async function composeMessage(svc, alerts, hour, dateLabel) {
  const greet = hour >= 18 ? "Boa noite" : hour >= 12 ? "Boa tarde" : "Bom dia";
  const payload = { data: dateLabel, horario: `${greet}!`, lojas: alerts };
  try {
    const res = await svc.integrations.Core.InvokeLLM({
      prompt:
        "Você é o assistente de ponto de uma rede de lojas, escrevendo ao gestor/dono no fim do dia, pelo Telegram. " +
        "Escreva a mensagem completa em português do Brasil, linguagem natural e cordial, como um funcionário prestativo " +
        "reportando o dia: sem emojis, sem markdown, no máximo 120 palavras. " +
        `Comece exatamente com "${greet}!". ` +
        "Cite cada pendência com o nome do funcionário e da loja; para atrasos, informe os minutos; para batidas faltantes, " +
        "diga quais faltaram. Se não houver pendências, dê um resumo breve e positivo. Não invente fatos ou números fora do JSON. " +
        "Responda somente com o texto da mensagem.\n\nFatos apurados (JSON):\n" +
        JSON.stringify(payload),
    });
    const text = typeof res === "string" ? res : (res && (res.response || res.text || res.message)) || "";
    if (text && text.trim()) return text.trim();
  } catch {}
  return fallbackText(payload, hour);
}

// Apura e envia o resumo de um gestor. Multi-tenant: sem lojas vinculadas e
// sem ser admin, o gestor não recebe nada; com lojas, só as dele.
async function runDigestForConfig(svc, cfg, data, tz, dateStr, hour, token, force) {
  const user = await svc.entities.User.get(cfg.user_id);
  if (!user) return { skipped: "usuario_inexistente" };

  const accountType = user.account_type || (user.data && user.data.account_type);
  if (accountType !== "manager" && user.role !== "admin") return { skipped: "sem_permissao" };

  let storeIds = user.store_ids || (user.data && user.data.store_ids) || [];
  if (!Array.isArray(storeIds)) storeIds = [];
  let scoped = null;
  if (storeIds.length > 0) {
    scoped = storeIds;
  } else if (user.role !== "admin") {
    return { skipped: "sem_lojas" };
  }

  const alerts = collectAlerts(cfg, data, dateStr, tz, scoped);
  const text = await composeMessage(svc, alerts, hour, fmtDate(dateStr));
  const sent = await sendTelegramMessage(token, cfg.chat_id, text);

  if (!force) {
    await svc.entities.TelegramAlert.update(cfg.id, { last_sent_date: dateStr });
  }
  return { sent: !!(sent && sent.ok), error: sent && !sent.ok ? sent.description || "falha no envio" : null, text };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;
    const token = secrets.get("TELEGRAM_BOT_TOKEN");

    let args = {};
    try { args = (await req.json()) || {}; } catch {}
    const action = args.action || "digest";

    if (!token) {
      return Response.json({ error: "Robô do Telegram não configurado (token ausente)." }, { status: 500 });
    }

    if (action === "bot_info") {
      const me = await callTelegram(token, "getMe", {});
      return Response.json({
        configured: !!(me && me.ok),
        username: (me && me.result && me.result.username) || null,
        name: (me && me.result && me.result.first_name) || null,
        error: (me && !me.ok && me.description) || null,
      });
    }

    if (action === "setup_webhook") {
      const user = await base44.auth.me();
      if (!user || user.role !== "admin") {
        return Response.json({ error: "Apenas administradores podem ativar o robô." }, { status: 403 });
      }
      const webhookSecret = secrets.get("TELEGRAM_WEBHOOK_SECRET");
      const payload = {
        url: "https://pontolojas.base44.app/functions/telegramWebhook",
        allowed_updates: ["message"],
      };
      if (webhookSecret) payload.secret_token = webhookSecret;
      const r = await callTelegram(token, "setWebhook", payload);
      return Response.json({ ok: !!(r && r.ok), description: (r && r.description) || null });
    }

    if (action === "test") {
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Não autenticado." }, { status: 401 });
      const cfgs = await base44.entities.TelegramAlert.filter({ user_id: user.id });
      const cfg = cfgs && cfgs[0];
      if (!cfg || !cfg.chat_id) {
        return Response.json({ error: "Vincule o Telegram antes de testar." }, { status: 400 });
      }
      const tz = await loadTimezone(svc);
      const now = zonedToday(tz);
      const data = await loadDayData(svc, now.date);
      const r = await runDigestForConfig(svc, cfg, data, tz, now.date, now.hour, token, true);
      if (r.sent) return Response.json({ ok: true, message: r.text });
      return Response.json({ ok: false, error: r.error || r.skipped || "Falha no envio." });
    }

    // ---- digest: disparo agendado (workflow) ou manual de admin/gerente ----
    try {
      const u = await base44.auth.me();
      if (u && u.role !== "admin" && (u.data && u.data.account_type) !== "manager") {
        return Response.json({ error: "Sem permissão." }, { status: 403 });
      }
    } catch {}

    const tz = await loadTimezone(svc);
    const now = zonedToday(tz);
    const cfgs = await svc.entities.TelegramAlert.filter({ enabled: true }, "-created_date", 500);
    const due = (cfgs || []).filter(
      (c) => c.chat_id && c.notify_hour === now.hour && c.last_sent_date !== now.date
    );
    const data = due.length > 0 ? await loadDayData(svc, now.date) : null;

    const results = [];
    for (const cfg of due) {
      try {
        results.push(await runDigestForConfig(svc, cfg, data, tz, now.date, now.hour, token, false));
      } catch (e) {
        results.push({ error: e.message });
      }
    }
    return Response.json({ ok: true, date: now.date, hour: now.hour, due: due.length, results });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}