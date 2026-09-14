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

// Divide mensagens acima do limite do Telegram (4096 caracteres) em partes,
// cortando nos blocos (linhas em branco) para não quebrar uma pendência no meio.
export function splitTelegramText(text, limit = 3800) {
  if (String(text).length <= limit) return [text];
  const blocks = String(text).split(/\n\n/);
  const parts = [];
  let current = blocks.shift() || "";
  for (const block of blocks) {
    if ((current + "\n\n" + block).length > limit && current) {
      parts.push(current);
      current = block;
    } else {
      current = current ? current + "\n\n" + block : block;
    }
  }
  if (current) parts.push(current);
  // Um bloco único maior que o limite ainda é fatiado por linhas.
  return parts.flatMap((p) => {
    if (p.length <= limit) return [p];
    const lines = p.split("\n");
    const chunks = [];
    let chunk = "";
    for (const line of lines) {
      if ((chunk + "\n" + line).length > limit && chunk) {
        chunks.push(chunk);
        chunk = line;
      } else {
        chunk = chunk ? chunk + "\n" + line : line;
      }
    }
    if (chunk) chunks.push(chunk);
    return chunks;
  });
}

export async function sendTelegramMessage(token, chatId, text) {
  const parts = splitTelegramText(text);
  let last = null;
  for (const part of parts) {
    last = await callTelegram(token, "sendMessage", {
      chat_id: chatId,
      text: part,
      disable_web_page_preview: true,
    });
    if (!last || !last.ok) return last;
  }
  return last;
}