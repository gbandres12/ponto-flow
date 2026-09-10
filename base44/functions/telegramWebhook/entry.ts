import { createClientFromRequest } from "npm:@base44/sdk@0.8.44";
import { secrets } from "base44:runtime";
import { handleTelegramMessage } from "../../shared/telegramBot.ts";

// Webhook do Telegram: recebe as mensagens enviadas ao robô e repassa para o
// conversador compartilhado (código de vinculação + perguntas dos gestores).
// Sempre devolve 200 ao Telegram (senão ele fica reenviando).

export default async function (req) {
  try {
    const token = secrets.get("TELEGRAM_BOT_TOKEN");
    if (!token) return Response.json({ ok: true });

    // Autenticidade: token secreto registrado junto ao webhook, quando configurado.
    const webhookSecret = secrets.get("TELEGRAM_WEBHOOK_SECRET");
    if (webhookSecret) {
      const header = req.headers.get("x-telegram-bot-api-secret-token");
      if (header !== webhookSecret) return Response.json({ ok: true });
    }

    const body = await req.json();
    const msg = body.message || body.edited_message;
    if (!msg || !msg.chat || !msg.text) return Response.json({ ok: true });

    const base44 = createClientFromRequest(req);
    const result = await handleTelegramMessage(base44.asServiceRole, token, msg);
    return Response.json({ ok: true, intent: result.intent || null });
  } catch (error) {
    return Response.json({ ok: false, error: error.message });
  }
}