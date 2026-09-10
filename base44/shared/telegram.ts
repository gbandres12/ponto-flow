// Envio de mensagens pela API do Telegram (Bot API).
// O token vem do segredo TELEGRAM_BOT_TOKEN — nunca gravado em código.

export async function callTelegram(token, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload || {}),
  });
  return res.json();
}

export function sendTelegramMessage(token, chatId, text) {
  return callTelegram(token, "sendMessage", {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
  });
}