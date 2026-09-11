import { sendTelegramMessage } from "./telegram.ts";
import { zonedToday } from "./pontoFacts.ts";
import {
  fmtDate, loadTimezone, loadDayData, collectAlerts, composeStructuredText,
  collectMonthReview, composeReviewText, resolveManagerScope,
} from "./telegramDigest.ts";

// Conversa com o robô no Telegram: usada pelo webhook (mensagens reais) e
// pela simulação de administradores (telegramDaily, ação bot_simulate).
//
// Fluxos:
//  1. Código de vinculação enviado pelo gestor → conecta a conversa à conta dele.
//  2. Perguntas de um gestor conectado → resposta na hora com o resumo do dia
//     (faltas, atrasos, batidas incompletas) ou o fechamento do mês.
//
// dryRun = true apenas devolve a resposta — não envia nada e não altera nada.

const HELP =
  "Olá! Sou o assistente de ponto das lojas. Para consultar e receber o resumo do fim do dia " +
  "(faltas, atrasos e batidas incompletas), abra o app em Configurações → Notificações Telegram, " +
  "clique em conectar e me envie o código que aparecer.";

const LINKED_HELP =
  'Posso te responder na hora:\n\n' +
  '• "resumo" ou "quem não bateu o ponto" — faltas, atrasos e batidas incompletas de hoje\n' +
  '• "fechamento" ou "horas em aberto" — quem precisa de ajuste antes de fechar a folha do mês\n\n' +
  'O resumo de todo dia continua chegando no horário que você escolheu no app.';

function normalize(t) {
  return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function isGreeting(t) {
  const s = normalize(t);
  return s === "/start" || /^(oi|ola|opa|e ai|eae|alo|bom dia|boa tarde|boa noite|tudo bem)([!. ]|$)/.test(s);
}

function isHelp(t) {
  const s = normalize(t);
  return ["/ajuda", "ajuda", "help", "/help", "/commands", "comandos", "o que voce faz", "o que voce sabe"].includes(s);
}

// Intenção da mensagem: "daily" (situação de hoje) ou "month" (fechamento do mês).
function detectIntent(t) {
  const s = normalize(t);
  if (/^\/?(resumo|hoje)$/.test(s)) return "daily";
  if (/^\/?fechamento$/.test(s)) return "month";
  if (/fechamento|horas? em aberto|aberto no mes|fechar (a )?folha|folha do mes/.test(s)) return "month";
  if (/resumo|pendenc|nao bateu|nao bateram|nao bat|nao marc|nao registr|falt|atras|incomplet|quem|ponto|situac|batida/.test(s)) return "daily";
  return null;
}

export async function handleTelegramMessage(svc, token, msg, opts = {}) {
  const dryRun = !!opts.dryRun;
  const send = async (chatId, text) => {
    if (dryRun) return { ok: true };
    return sendTelegramMessage(token, chatId, text);
  };
  const text = String(msg.text || "").trim();
  const chatId = String(msg.chat.id);
  const fromName = msg.from
    ? [msg.from.first_name, msg.from.last_name].filter(Boolean).join(" ")
    : "";

  // 1. Código de vinculação: texto que casa com um código pendente conecta a conversa.
  const cfgs = await svc.entities.TelegramAlert.filter({ link_code: text });
  const cfg = cfgs && cfgs[0];
  if (cfg && cfg.chat_id) {
    const reply = "Este código já está conectado. Você pode ajustar horário e tipos de aviso no app.";
    await send(chatId, reply);
    return { reply };
  }
  if (cfg) {
    if (!dryRun) {
      await svc.entities.TelegramAlert.update(cfg.id, {
        chat_id: chatId,
        chat_user_name: fromName || "Telegram",
      });
    }
    const reply =
      `Conectado${fromName ? ", " + fromName : ""}! A partir de agora você receberá o resumo do fim do dia ` +
      "das suas lojas. Horário e tipos de aviso você ajusta no app, em Configurações → Notificações Telegram.";
    await send(chatId, reply);
    return { linked: !dryRun, reply };
  }

  // 2. Conversa: saudações, perguntas e comandos.
  const mine = await svc.entities.TelegramAlert.filter({ chat_id: chatId });
  const myCfg = mine && mine[0];

  if (isGreeting(text) || isHelp(text)) {
    const reply = myCfg ? `Oi${myCfg.chat_user_name ? ", " + myCfg.chat_user_name : ""}! ${LINKED_HELP}` : HELP;
    await send(chatId, reply);
    return { reply };
  }

  const intent = detectIntent(text);
  if (!intent) {
    const reply = myCfg ? "Não entendi. " + LINKED_HELP : "Não reconheci esse código. " + HELP;
    await send(chatId, reply);
    return { reply };
  }
  if (!myCfg) {
    const reply = "Você ainda não está conectado. " + HELP;
    await send(chatId, reply);
    return { reply, intent };
  }

  const globalTz = await loadTimezone(svc);
  const scope = await resolveManagerScope(svc, myCfg, globalTz);
  if (scope.skipped) {
    const reply = "Sua conta não tem lojas vinculadas para consultar — verifique os acessos no app.";
    await send(chatId, reply);
    return { reply, intent, skipped: scope.skipped };
  }

  // "Hoje" no fuso das lojas do gestor — pode diferir do padrão da operação.
  const now = zonedToday(scope.tz);
  const data = await loadDayData(svc, now.date);

  let reply;
  if (intent === "month") {
    reply = composeReviewText(collectMonthReview(data, now.date, scope.tz, scope.storeIds), now.date);
  } else {
    reply = composeStructuredText(collectAlerts(myCfg, data, now.date, scope.tz, scope.storeIds), now.hour, fmtDate(now.date));
  }
  await send(chatId, reply);
  return { reply, intent };
}