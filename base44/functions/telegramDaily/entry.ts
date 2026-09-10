import { createClientFromRequest } from "npm:@base44/sdk@0.8.44";
import { secrets } from "base44:runtime";
import { sendTelegramMessage, callTelegram } from "../../shared/telegram.ts";
import { zonedToday } from "../../shared/pontoFacts.ts";
import {
  fmtDate, loadTimezone, loadDayData, collectAlerts, composeStructuredText,
  collectMonthReview, composeReviewText, resolveManagerScope,
} from "../../shared/telegramDigest.ts";
import { handleTelegramMessage } from "../../shared/telegramBot.ts";

// Avisos diários e conversa do robô no Telegram.
//
// Ações:
//  - bot_info: dados do robô (para o painel de configuração)
//  - setup_webhook: registra o webhook no Telegram (admin)
//  - test: envia agora o resumo do dia ao gestor logado (não marca o dia como enviado)
//  - bot_simulate: mostra o que o robô responderia a uma mensagem (admin, sem enviar)
//  - digest: disparado pelo workflow a cada 15 min — processa os gestores que
//    chegaram ao horário do aviso deles, no fuso da operação, sem repetir no mesmo dia
//    A partir do dia 21, junto do aviso diário, envia também o aviso de fechamento:
//    funcionários com batidas incompletas ou faltas sem justificar no mês (1x/mês)
//
// A composição das mensagens (formato fixo, sem IA) vive em shared/telegramDigest.ts;
// as perguntas que o gestor faz ao robô são tratadas em shared/telegramBot.ts.

// Apura e envia o resumo de um gestor. Multi-tenant: sem lojas vinculadas e
// sem ser admin, o gestor não recebe nada; com lojas, só as dele.
async function runDigestForConfig(svc, cfg, data, tz, dateStr, hour, token, force) {
  const scope = await resolveManagerScope(svc, cfg);
  if (scope.skipped) return { skipped: scope.skipped };

  const alerts = collectAlerts(cfg, data, dateStr, tz, scope.storeIds);
  const text = composeStructuredText(alerts, hour, fmtDate(dateStr));
  const sent = await sendTelegramMessage(token, cfg.chat_id, text);

  if (!force) {
    await svc.entities.TelegramAlert.update(cfg.id, { last_sent_date: dateStr });
  }

  // Aviso de fechamento: a partir do dia 21, uma vez por mês, junto do aviso
  // diário — lista quem ainda precisa de ajuste antes de fechar a folha.
  let review = null;
  const day = Number(dateStr.slice(8, 10));
  const ym = dateStr.slice(0, 7);
  if (day >= 21 || force) {
    if (force || cfg.review_sent_month !== ym) {
      const reviewAlerts = collectMonthReview(data, dateStr, tz, scope.storeIds);
      if (reviewAlerts.length > 0 || force) {
        review = composeReviewText(reviewAlerts, dateStr);
        if (!force) {
          await sendTelegramMessage(token, cfg.chat_id, review);
          await svc.entities.TelegramAlert.update(cfg.id, { review_sent_month: ym });
        }
      }
    }
  }
  return { sent: !!(sent && sent.ok), error: sent && !sent.ok ? sent.description || "falha no envio" : null, text, review };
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
      if (r.sent) return Response.json({ ok: true, message: r.text, review: r.review || null });
      return Response.json({ ok: false, error: r.error || r.skipped || "Falha no envio.", message: r.text, review: r.review || null });
    }

    if (action === "bot_simulate") {
      const user = await base44.auth.me();
      if (!user || user.role !== "admin") {
        return Response.json({ error: "Apenas administradores." }, { status: 403 });
      }
      if (!args.text) return Response.json({ error: "Informe a mensagem em text." }, { status: 400 });
      const msg = {
        text: args.text,
        chat: { id: String(args.chat_id || "simulacao") },
        from: { first_name: user.full_name || "" },
      };
      const result = await handleTelegramMessage(svc, token, msg, { dryRun: true });
      return Response.json({ ok: true, intent: result.intent || null, reply: result.reply || null });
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