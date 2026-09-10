import { createClientFromRequest } from "npm:@base44/sdk@0.8.44";
import { secrets } from "base44:runtime";
import { sendTelegramMessage } from "../../shared/telegram.ts";

// Webhook do Telegram: recebe as mensagens enviadas ao robô.
// Fluxo principal: o gestor gera um código de vinculação no app e envia
// ao robô no Telegram; aqui o código casa com a configuração pendente e
// vincula a conversa (chat_id) à conta do gestor.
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

    const text = msg.text.trim();
    const chatId = String(msg.chat.id);
    const fromName = msg.from
      ? [msg.from.first_name, msg.from.last_name].filter(Boolean).join(" ")
      : "";

    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;

    const HELP =
      "Olá! Sou o assistente de ponto das lojas. Para receber o resumo do fim do dia " +
      "(faltas, atrasos e batidas incompletas), abra o app em Configurações → Notificações Telegram, " +
      "clique em conectar e me envie o código que aparecer.";

    if (text === "/start") {
      await sendTelegramMessage(token, chatId, HELP);
      return Response.json({ ok: true });
    }

    const cfgs = await svc.entities.TelegramAlert.filter({ link_code: text });
    const cfg = cfgs && cfgs[0];

    if (cfg && cfg.chat_id) {
      await sendTelegramMessage(
        token,
        chatId,
        "Este código já está conectado. Você pode ajustar horário e tipos de aviso no app."
      );
      return Response.json({ ok: true });
    }

    if (cfg) {
      await svc.entities.TelegramAlert.update(cfg.id, {
        chat_id: chatId,
        chat_user_name: fromName || "Telegram",
      });
      await sendTelegramMessage(
        token,
        chatId,
        `Conectado${fromName ? ", " + fromName : ""}! A partir de agora você receberá o resumo do fim do dia ` +
          "das suas lojas. Horário e tipos de aviso você ajusta no app, em Configurações → Notificações Telegram."
      );
      return Response.json({ ok: true, linked: true });
    }

    await sendTelegramMessage(token, chatId, "Não reconheci esse código. " + HELP);
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ ok: false, error: error.message });
  }
}