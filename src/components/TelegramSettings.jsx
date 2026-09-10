import React, { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Send, Loader2, RefreshCw, Trash2, ExternalLink, Check } from "lucide-react";

// Painel de Notificações Telegram: vinculação por código, horário do aviso
// e tipos de alerta (faltas, atrasos, batidas incompletas) — por gestor.

function genCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  for (let i = 0; i < 6; i++) c += chars[Math.floor(Math.random() * chars.length)];
  return c;
}

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => h);

function fmtDate(dateStr) {
  const [y, m, d] = (dateStr || "").split("-");
  return `${d}/${m}/${y}`;
}

export default function TelegramSettings() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [loading, setLoading] = useState(true);
  const [cfg, setCfg] = useState(null);
  const [bot, setBot] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState("");
  const pollRef = useRef(null);

  async function load() {
    setLoading(true);
    try {
      const recs = await base44.entities.TelegramAlert.list("-created_date", 50);
      setCfg(recs.find((r) => r.user_id === user.id) || null);
      const res = await base44.functions.invoke("telegramDaily", { action: "bot_info" });
      setBot(res.data || null);
    } catch {
      setBot(null);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (user?.id) load();
    else setLoading(false);
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Enquanto a vinculação está pendente, consulta o registro até o chat_id aparecer.
  useEffect(() => {
    if (!cfg || cfg.chat_id || !cfg.id) return undefined;
    pollRef.current = setInterval(async () => {
      try {
        const rec = await base44.entities.TelegramAlert.get(cfg.id);
        if (rec && rec.chat_id) {
          setCfg(rec);
          setMessage("Telegram conectado! Você passará a receber o resumo diário.");
        }
      } catch {}
    }, 5000);
    return () => clearInterval(pollRef.current);
  }, [cfg?.id, cfg?.chat_id]);

  async function connect() {
    setSaving(true);
    setMessage("");
    try {
      const created = await base44.entities.TelegramAlert.create({
        user_id: user.id,
        user_name: user.full_name || "",
        link_code: genCode(),
        notify_hour: 20,
        alert_faltas: true,
        alert_atrasos: true,
        alert_incompletas: true,
        enabled: true,
      });
      setCfg(created);
    } catch {
      setMessage("Não foi possível iniciar a vinculação.");
    }
    setSaving(false);
  }

  async function save(partial) {
    if (!cfg) return;
    setCfg({ ...cfg, ...partial });
    try {
      await base44.entities.TelegramAlert.update(cfg.id, partial);
    } catch {
      setMessage("Não foi possível salvar a configuração.");
    }
  }

  async function sendTest() {
    setTesting(true);
    setMessage("");
    try {
      const res = await base44.functions.invoke("telegramDaily", { action: "test" });
      if (res.data?.ok) setMessage("Mensagem de teste enviada ao seu Telegram.");
      else setMessage(res.data?.error || "Não foi possível enviar o teste.");
    } catch {
      setMessage("Não foi possível enviar o teste — verifique se o robô está configurado.");
    }
    setTesting(false);
  }

  async function unlink() {
    try {
      await base44.entities.TelegramAlert.delete(cfg.id);
      setCfg(null);
      setMessage("Telegram desvinculado.");
    } catch {
      setMessage("Não foi possível desvincular.");
    }
  }

  async function registerWebhook() {
    setSaving(true);
    setMessage("");
    try {
      const res = await base44.functions.invoke("telegramDaily", { action: "setup_webhook" });
      setMessage(res.data?.ok ? "Robô ativado no Telegram." : res.data?.error || res.data?.description || "Falha ao ativar o robô.");
    } catch {
      setMessage("Falha ao ativar o robô.");
    }
    setSaving(false);
  }

  const inputCls =
    "w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-sky-500 min-h-[44px]";
  const botUrl = bot?.username ? `https://t.me/${bot.username}` : null;

  return (
    <section className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-sky-500/15 flex items-center justify-center shrink-0">
          <Send className="w-4 h-4 text-sky-400" />
        </div>
        <div>
          <h2 className="text-base font-display font-semibold">Notificações Telegram</h2>
          <p className="text-xs text-[hsl(0_0%_63.9%)]">
            Resumo do fim do dia no seu Telegram: faltas, atrasos e batidas incompletas das suas lojas.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-[hsl(0_0%_63.9%)] mt-4">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Carregando...
        </div>
      ) : (
        <>
          {(!bot || !bot.configured) && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-3">
              <p className="text-xs text-amber-300 flex-1 min-w-[200px]">
                O robô do Telegram ainda não está ativo neste app. Salve o token do robô (criado no BotFather) nas
                configurações do app e depois ative.
              </p>
              {isAdmin && (
                <button
                  onClick={registerWebhook}
                  disabled={saving}
                  className="px-3 py-2 rounded-xl bg-sky-500 text-white text-xs font-medium hover:bg-sky-400 disabled:opacity-50 transition-colors min-h-[40px]"
                >
                  Ativar robô
                </button>
              )}
            </div>
          )}

          {bot?.configured && (
            <div className="mt-4 flex items-center gap-2 flex-wrap text-xs">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-lg border bg-sky-500/10 text-sky-400 border-sky-500/20">
                Robô {bot.name ? `“${bot.name}”` : ""} {bot.username ? `· @${bot.username}` : ""}
              </span>
              {isAdmin && (
                <button
                  onClick={registerWebhook}
                  disabled={saving}
                  className="text-[11px] text-[hsl(0_0%_63.9%)] hover:text-white px-2 py-1 rounded-lg hover:bg-[hsl(0_0%_14.9%)] transition-colors min-h-[32px]"
                >
                  Reativar robô
                </button>
              )}
            </div>
          )}

          {!cfg ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[hsl(0_0%_63.9%)]">
                Conecte seu Telegram para receber o resumo diário no horário que você escolher.
              </p>
              <button
                onClick={connect}
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 text-white text-sm font-medium hover:bg-sky-400 disabled:opacity-50 transition-colors min-h-[44px]"
              >
                <Send className="w-4 h-4" /> Conectar meu Telegram
              </button>
            </div>
          ) : !cfg.chat_id ? (
            <div className="mt-4 rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_10%)] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs text-[hsl(0_0%_63.9%)]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Aguardando você enviar o código no Telegram...
              </div>
              <div className="text-center">
                <div className="text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1">SEU CÓDIGO DE VINCULAÇÃO</div>
                <div className="text-3xl font-display font-semibold tracking-[0.3em] text-sky-300">{cfg.link_code}</div>
              </div>
              <ol className="text-xs text-[hsl(0_0%_63.9%)] space-y-1 list-decimal list-inside">
                <li>
                  Abra o Telegram e converse com o robô{" "}
                  {botUrl ? (
                    <a href={botUrl} target="_blank" rel="noreferrer" className="text-sky-400 hover:underline inline-flex items-center gap-0.5">
                      @{bot.username} <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    "criado no BotFather"
                  )}
                  .
                </li>
                <li>Envie o código acima como mensagem para ele.</li>
                <li>Pronto — o status aqui muda para “Conectado”.</li>
              </ol>
              <button
                onClick={() => save({ link_code: genCode() })}
                className="flex items-center gap-1.5 text-xs text-[hsl(0_0%_63.9%)] hover:text-white transition-colors min-h-[32px]"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Gerar novo código
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-lg border bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                  Conectado · {cfg.chat_user_name || "Telegram"}
                </span>
                {cfg.last_sent_date && (
                  <span className="text-[11px] text-[hsl(0_0%_45%)]">Último aviso enviado em {fmtDate(cfg.last_sent_date)}</span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                <label className="block">
                  <span className="block text-[10px] font-medium text-[hsl(0_0%_45%)] mb-1">Horário do aviso</span>
                  <select
                    value={cfg.notify_hour}
                    onChange={(e) => save({ notify_hour: Number(e.target.value) })}
                    className={inputCls}
                  >
                    {HOUR_OPTIONS.map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, "0")}:00
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 px-1 pb-3 text-xs text-[hsl(0_0%_63.9%)] min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={!!cfg.enabled}
                    onChange={(e) => save({ enabled: e.target.checked })}
                    className="w-4 h-4 accent-sky-500"
                  />
                  Avisos ativos
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <ToggleChip checked={!!cfg.alert_faltas} onChange={(v) => save({ alert_faltas: v })} label="Faltas do dia" />
                <ToggleChip checked={!!cfg.alert_atrasos} onChange={(v) => save({ alert_atrasos: v })} label="Atrasos na entrada" />
                <ToggleChip checked={!!cfg.alert_incompletas} onChange={(v) => save({ alert_incompletas: v })} label="Batidas incompletas" />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={sendTest}
                  disabled={testing}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 text-white text-sm font-medium hover:bg-sky-400 disabled:opacity-50 transition-colors min-h-[44px]"
                >
                  {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Enviar teste
                </button>
                <button
                  onClick={unlink}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 text-sm font-medium hover:bg-rose-500/20 transition-colors min-h-[44px]"
                >
                  <Trash2 className="w-4 h-4" /> Desvincular
                </button>
              </div>
            </div>
          )}

          {message && <p className="text-xs text-[hsl(0_0%_63.9%)] mt-2">{message}</p>}
        </>
      )}
    </section>
  );
}

function ToggleChip({ checked, onChange, label }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors min-h-[40px] ${
        checked
          ? "bg-sky-500 text-white"
          : "bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"
      }`}
    >
      {checked && <Check className="w-3.5 h-3.5" />} {label}
    </button>
  );
}