import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Check, Loader2, X } from "lucide-react";
import { INVITE_VERSE, MOODS, MOOD_REASONS, moodMeta } from "@/lib/mood";
import MoodMascot from "@/components/MoodMascot";
import { resolveStoreTz, zonedDateStr } from "@/lib/timezone";

const QUESTIONS = {
  entry: "Como você chegou hoje?",
  exit: "Como foi seu dia?",
};

// Check de humor do ponto: aparece só na entrada e na saída, é opcional e
// salva com UM toque no rosto. O motivo/recado vem depois, se a pessoa quiser.
export default function MoodCheckPrompt({ employee, store, punchType }) {
  const show = punchType === "entry" || punchType === "exit";
  const date = zonedDateStr(new Date(), resolveStoreTz(store));
  const [loading, setLoading] = useState(true);
  const [already, setAlready] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [saving, setSaving] = useState("");
  const [saved, setSaved] = useState(null);
  const [editing, setEditing] = useState(false);
  const [reasons, setReasons] = useState([]);
  const [comment, setComment] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    if (!show || !employee?.id) return;
    let cancelled = false;
    setLoading(true);
    setDismissed(false);
    setSaved(null);
    setEditing(false);
    setReasons([]);
    setComment("");
    base44.entities.MoodCheck.filter(
      { employee_id: employee.id, date, punch_type: punchType },
      { limit: 1 }
    )
      .then((page) => { if (!cancelled) setAlready((page.items || []).length > 0); })
      .catch(() => { if (!cancelled) setAlready(false); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [employee?.id, punchType, date, show]);

  async function pick(mood) {
    setSaving(mood.key);
    try {
      const rec = await base44.entities.MoodCheck.create({
        employee_id: employee.id,
        employee_name: employee.full_name,
        store_id: employee.store_id || store?.id,
        store_name: store?.name || employee.store_name,
        date,
        punch_type: punchType,
        mood: mood.key,
        mood_score: mood.score,
        timestamp: new Date().toISOString(),
      });
      setSaved(rec);
      setEditing(mood.score <= 2);
    } catch (err) {
      toast({
        title: "Não foi possível registrar seu humor",
        description: err?.message || "Tente novamente.",
        variant: "destructive",
      });
    }
    setSaving("");
  }

  async function saveNote() {
    if (!saved) return;
    setSavingNote(true);
    try {
      await base44.entities.MoodCheck.update(saved.id, { reasons, comment: comment.trim() });
      setEditing(false);
      toast({ title: "Obrigado por contar" });
    } catch (err) {
      toast({
        title: "Não foi possível enviar",
        description: err?.message || "Tente novamente.",
        variant: "destructive",
      });
    }
    setSavingNote(false);
  }

  if (!show || loading || already || dismissed) return null;

  const meta = saved ? moodMeta(saved.mood) : null;
  const verse = meta?.verse || INVITE_VERSE;

  return (
    <div className="rounded-2xl border border-sky-500/40 bg-sky-500/5 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <MoodMascot mood={saved?.mood || "invite"} className="w-[78px] h-[72px] shrink-0 -mt-1" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-sky-200">
            {saved ? "Registrado — obrigado!" : QUESTIONS[punchType]}
          </div>
          <p className="text-xs text-sky-200/70 mt-0.5">
            {saved
              ? "Sua resposta ajuda a loja a cuidar melhor da equipe."
              : "Um toque só. É opcional e não interfere no ponto."}
          </p>
          <p className="mt-2 text-[11px] leading-relaxed italic text-sky-100/70">
            “{verse.text}”
            <span className="not-italic text-sky-300/80"> — {verse.ref}</span>
          </p>
        </div>
        <button
          onClick={() => setDismissed(true)}
          className="text-[hsl(0_0%_63.9%)] hover:text-white p-1.5 rounded-lg hover:bg-[hsl(0_0%_10%)] shrink-0"
          title="Agora não"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {!saved && (
        <div className="grid grid-cols-5 gap-1.5">
          {MOODS.map((m) => (
            <button
              key={m.key}
              onClick={() => pick(m)}
              disabled={!!saving}
              className="flex flex-col items-center gap-1 py-2.5 rounded-xl border border-[hsl(0_0%_16%)] bg-[hsl(0_0%_5%)] hover:border-sky-500 hover:bg-sky-500/10 disabled:opacity-50 transition-colors min-h-[64px]"
            >
              <span className="text-2xl leading-none">
                {saving === m.key ? <Loader2 className="w-5 h-5 animate-spin text-sky-400" /> : m.emoji}
              </span>
              <span className="text-[10px] text-[hsl(0_0%_63.9%)] leading-tight text-center">{m.label}</span>
            </button>
          ))}
        </div>
      )}

      {saved && (
        <div className="flex items-center gap-2 text-xs text-sky-200/80">
          <span className="text-lg leading-none">{meta.emoji}</span>
          <span>{meta.label} · {new Date(saved.timestamp).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
          {!editing && (
            <button
              onClick={() => setEditing(true)}
              className="ml-auto px-2.5 py-1.5 rounded-lg border border-sky-500/40 text-sky-200 hover:bg-sky-500/10 min-h-[36px]"
            >
              {saved.comment || (saved.reasons || []).length ? "Editar detalhe" : "Contar o motivo"}
            </button>
          )}
        </div>
      )}

      {saved && editing && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {MOOD_REASONS.map((r) => {
              const on = reasons.includes(r);
              return (
                <button
                  key={r}
                  onClick={() =>
                    setReasons((prev) => (on ? prev.filter((x) => x !== r) : [...prev, r]))
                  }
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] transition-colors min-h-[36px] ${
                    on
                      ? "border-sky-500 bg-sky-500/20 text-white"
                      : "border-[hsl(0_0%_16%)] text-[hsl(0_0%_80%)] hover:border-[hsl(0_0%_26%)]"
                  }`}
                >
                  {r}
                </button>
              );
            })}
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={2}
            maxLength={300}
            placeholder="Quer deixar um recado? (opcional)"
            className="w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_3.9%)] border border-[hsl(0_0%_14.9%)] text-sm placeholder:text-[hsl(0_0%_45%)] focus:outline-none focus:border-sky-500 resize-none"
          />
          <button
            onClick={saveNote}
            disabled={savingNote}
            className="flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl bg-sky-500 text-white text-sm font-medium hover:bg-sky-400 disabled:opacity-50 min-h-[44px]"
          >
            {savingNote ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            Enviar
          </button>
        </div>
      )}
    </div>
  );
}