import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { ShieldCheck, UserCog, Briefcase, Mail, Loader2, Plus, X, Crown, History, Clock, UserPlus, UserMinus, Building2 } from "lucide-react";

const inputCls =
  "w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500";

function classify(u) {
  if (u.role === "admin") return "admin";
  if (u.account_type === "manager") return "manager";
  return "employee";
}

const GROUPS = [
  { key: "admin", label: "Admin do sistema", icon: ShieldCheck, color: "violet", desc: "Acesso total: lojas, usuários, configurações." },
  { key: "manager", label: "Gerentes de loja", icon: UserCog, color: "indigo", desc: "Gestão de funcionários, escalas e QR Codes das suas lojas." },
  { key: "employee", label: "Funcionários / Quiosques", icon: Briefcase, color: "emerald", desc: "Cada e-mail de ponto pode ser 'só ponto' ou 'ponto + histórico'." },
];

const colorMap = {
  violet: { ring: "from-violet-500/20 to-violet-500/5", icon: "text-violet-400", chip: "bg-violet-500/10 text-violet-300" },
  indigo: { ring: "from-indigo-500/20 to-indigo-500/5", icon: "text-indigo-400", chip: "bg-indigo-500/10 text-indigo-300" },
  emerald: { ring: "from-emerald-500/20 to-emerald-500/5", icon: "text-emerald-400", chip: "bg-emerald-500/10 text-emerald-300" },
};

function errMsg(err) {
  return err?.data?.error || err?.response?.data?.error || err?.message || "Falha.";
}

export default function AccessControl() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("user");
  const [inviting, setInviting] = useState(false);
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkEmail, setLinkEmail] = useState("");
  const [linking, setLinking] = useState(false);
  const [stores, setStores] = useState([]);
  const [linkStores, setLinkStores] = useState([]);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState(null);
  const [assignStores, setAssignStores] = useState([]);
  const [assigning, setAssigning] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [res, sts] = await Promise.all([
        base44.functions.invoke("manageAccess", { action: "list" }),
        base44.entities.Store.list("-created_date", 200).catch(() => []),
      ]);
      setUsers(res.data?.users || []);
      setStores(sts);
    } catch (err) {
      setMsg({ ok: false, text: errMsg(err) });
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function invite(e) {
    e.preventDefault();
    if (!email) return;
    setInviting(true);
    setMsg(null);
    try {
      await base44.users.inviteUser(email, inviteRole);
      setMsg({ ok: true, text: `Convite enviado para ${email}.` });
      setEmail("");
      setInviteOpen(false);
      await load();
    } catch (err) {
      setMsg({ ok: false, text: errMsg(err) });
    }
    setInviting(false);
  }

  async function updateAccess(u, patch) {
    setBusy(u.id);
    setMsg(null);
    try {
      await base44.functions.invoke("manageAccess", { action: "update", target_id: u.id, ...patch });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: errMsg(err) });
    }
    setBusy(null);
  }

  async function handleLink(e) {
    e.preventDefault();
    if (!linkEmail) return;
    setLinking(true);
    setMsg(null);
    try {
      await base44.functions.invoke("manageAccess", { action: "link", email: linkEmail.trim(), store_ids: linkStores });
      setMsg({ ok: true, text: `E-mail ${linkEmail} vinculado às suas lojas.` });
      setLinkEmail("");
      setLinkOpen(false);
      await load();
    } catch (err) {
      setMsg({ ok: false, text: errMsg(err) });
    }
    setLinking(false);
  }

  async function unlinkUser(u) {
    if (!confirm(`Remover ${u.email} das suas lojas? Ele deixará de bater ponto nas suas lojas.`)) return;
    setBusy(u.id);
    setMsg(null);
    try {
      await base44.functions.invoke("manageAccess", { action: "unlink", target_id: u.id });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: errMsg(err) });
    }
    setBusy(null);
  }

  function openAssign(u) {
    setAssignTarget(u);
    setAssignStores(u.store_ids || []);
    setAssignOpen(true);
  }

  async function handleAssign(e) {
    e.preventDefault();
    if (!assignTarget) return;
    setAssigning(true);
    setMsg(null);
    try {
      await base44.functions.invoke("manageAccess", { action: "update", target_id: assignTarget.id, store_ids: assignStores });
      setMsg({ ok: true, text: `Lojas atualizadas para ${assignTarget.email}.` });
      setAssignOpen(false);
      await load();
    } catch (err) {
      setMsg({ ok: false, text: errMsg(err) });
    }
    setAssigning(false);
  }

  const myStoreIds = user?.data?.store_ids || [];
  const grouped = {
    admin: users.filter((u) => classify(u) === "admin"),
    manager: users.filter((u) => classify(u) === "manager"),
    employee: users.filter((u) => classify(u) === "employee"),
  };
  const groups = isAdmin ? GROUPS : GROUPS.filter((g) => g.key === "employee");

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Organização de Acessos</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">
            {isAdmin
              ? "Gerencie admin, gerentes e o acesso de cada e-mail de ponto."
              : "Defina se cada e-mail de ponto da sua loja só bate ponto ou também analisa o histórico."}
          </p>
        </div>
        {isAdmin ? (
          <button
            onClick={() => setInviteOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors min-h-[44px]"
          >
            <Plus className="w-4 h-4" /> Convidar
          </button>
        ) : (
          <button
            onClick={() => { setLinkStores(stores.map((s) => s.id)); setLinkOpen(true); }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors min-h-[44px]"
          >
            <UserPlus className="w-4 h-4" /> Vincular e-mail
          </button>
        )}
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm ${
            msg.ok ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400" : "bg-rose-500/10 border border-rose-500/20 text-rose-400"
          }`}
        >
          {msg.text}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando usuários...
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => {
            const c = colorMap[g.color];
            const Icon = g.icon;
            const list = grouped[g.key];
            return (
              <section key={g.key} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
                <div className="flex items-center gap-3 mb-4">
                  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${c.ring} flex items-center justify-center`}>
                    <Icon className={`w-5 h-5 ${c.icon}`} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="font-display font-semibold">{g.label}</h2>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full ${c.chip}`}>{list.length}</span>
                    </div>
                    <p className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">{g.desc}</p>
                  </div>
                </div>

                {list.length === 0 ? (
                  <div className="px-1 py-2">
                    <p className="text-xs text-[hsl(0_0%_45%)]">
                      {g.key === "employee"
                        ? "Nenhum e-mail de ponto vinculado às suas lojas. Toque em \"Vincular e-mail\" para liberar um acesso."
                        : "Nenhum usuário neste grupo."}
                    </p>
                    {g.key === "employee" && !isAdmin && (
                      <button
                        onClick={() => { setLinkStores(stores.map((s) => s.id)); setLinkOpen(true); }}
                        className="mt-3 flex items-center gap-2 px-3 py-2 rounded-lg bg-indigo-500/15 text-indigo-300 text-xs font-medium hover:bg-indigo-500/25 transition-colors min-h-[40px]"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Vincular e-mail
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {list.map((u) => {
                      const isMe = u.id === user?.id;
                      return (
                        <div key={u.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[hsl(0_0%_10%)] bg-[hsl(0_0%_5%)] px-3 py-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500/20 to-violet-500/10 flex items-center justify-center text-xs font-semibold text-indigo-300 shrink-0">
                              {(u.full_name || u.email || "?").slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-medium truncate flex items-center gap-1.5">
                                {u.email}
                                {isMe && <span className="text-[10px] text-[hsl(0_0%_63.9%)]">(você)</span>}
                                {u.role === "admin" && <Crown className="w-3 h-3 text-violet-400" />}
                              </div>
                              <div className="text-[11px] text-[hsl(0_0%_63.9%)] truncate">
                                {u.account_type === "manager"
                                  ? "Gerente"
                                  : u.can_view_history
                                  ? "Ponto + Histórico"
                                  : "Só ponto"}
                              </div>
                              {(() => {
                                const names = (u.store_ids || [])
                                  .map((id) => stores.find((s) => s.id === id))
                                  .filter(Boolean)
                                  .map((s) => (s.code ? `${s.code} — ${s.name}` : s.name));
                                if (!names.length) return null;
                                return (
                                  <div className="flex flex-wrap gap-1 mt-1.5">
                                    {names.map((n, i) => (
                                      <span key={i} className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md bg-[hsl(0_0%_14.9%)] text-[hsl(0_0%_78%)]">
                                        <Building2 className="w-2.5 h-2.5" /> {n}
                                      </span>
                                    ))}
                                  </div>
                                );
                              })()}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {busy === u.id && <Loader2 className="w-4 h-4 animate-spin text-[hsl(0_0%_63.9%)]" />}
                            {g.key === "employee" && (
                              <div className="flex items-center rounded-lg border border-[hsl(0_0%_14.9%)] overflow-hidden">
                                <button
                                  onClick={() => updateAccess(u, { can_view_history: false })}
                                  className={`flex items-center gap-1 px-2.5 py-2 text-[11px] font-medium min-h-[40px] ${
                                    !u.can_view_history ? "bg-emerald-500/15 text-emerald-300" : "text-[hsl(0_0%_63.9%)] hover:bg-[hsl(0_0%_10%)]"
                                  }`}
                                >
                                  <Clock className="w-3.5 h-3.5" /> Só ponto
                                </button>
                                <button
                                  onClick={() => updateAccess(u, { can_view_history: true })}
                                  className={`flex items-center gap-1 px-2.5 py-2 text-[11px] font-medium min-h-[40px] border-l border-[hsl(0_0%_14.9%)] ${
                                    u.can_view_history ? "bg-indigo-500/15 text-indigo-300" : "text-[hsl(0_0%_63.9%)] hover:bg-[hsl(0_0%_10%)]"
                                  }`}
                                >
                                  <History className="w-3.5 h-3.5" /> + Histórico
                                </button>
                              </div>
                            )}
                            {!isAdmin && g.key === "employee" && (
                              <button
                                onClick={() => unlinkUser(u)}
                                title="Remover das suas lojas"
                                className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] hover:text-rose-300 px-2.5 py-2 rounded-lg hover:bg-rose-500/10 transition-colors min-h-[40px]"
                              >
                                <UserMinus className="w-3.5 h-3.5" /> Remover
                              </button>
                            )}
                            {isAdmin && !isMe && g.key !== "admin" && (
                              <button
                                onClick={() => updateAccess(u, { role: u.role === "admin" ? "user" : "admin" })}
                                title="Tornar admin do sistema"
                                className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] hover:text-violet-300 px-2.5 py-2 rounded-lg hover:bg-violet-500/10 transition-colors min-h-[40px]"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" /> Admin
                              </button>
                            )}
                            {isAdmin && !isMe && g.key !== "manager" && (
                              <button
                                onClick={() => updateAccess(u, { account_type: "manager" })}
                                title="Promover a gerente de loja"
                                className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] hover:text-indigo-300 px-2.5 py-2 rounded-lg hover:bg-indigo-500/10 transition-colors min-h-[40px]"
                              >
                                <UserCog className="w-3.5 h-3.5" /> Gerente
                              </button>
                            )}
                            {isAdmin && !isMe && g.key !== "employee" && (
                              <button
                                onClick={() => updateAccess(u, { account_type: "employee" })}
                                title="Definir como funcionário"
                                className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] hover:text-emerald-300 px-2.5 py-2 rounded-lg hover:bg-emerald-500/10 transition-colors min-h-[40px]"
                              >
                                <Briefcase className="w-3.5 h-3.5" /> Funcionário
                              </button>
                            )}
                            {isAdmin && !isMe && (g.key === "manager" || g.key === "admin") && (
                              <button
                                onClick={() => openAssign(u)}
                                title="Lojas que esse usuário acessa e recebe avisos"
                                className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] hover:text-indigo-300 px-2.5 py-2 rounded-lg hover:bg-indigo-500/10 transition-colors min-h-[40px]"
                              >
                                <Building2 className="w-3.5 h-3.5" /> Lojas
                              </button>
                            )}
                            {g.key === "employee" && (
                              <button
                                onClick={() => openAssign(u)}
                                title="Lojas onde este e-mail pode bater ponto"
                                className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] hover:text-indigo-300 px-2.5 py-2 rounded-lg hover:bg-indigo-500/10 transition-colors min-h-[40px]"
                              >
                                <Building2 className="w-3.5 h-3.5" /> Lojas
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setInviteOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-lg font-display font-semibold">Convidar usuário</h2>
                <p className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">O acesso (admin/gerente/funcionário) pode ser ajustado depois.</p>
              </div>
              <button onClick={() => setInviteOpen(false)} className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={invite} className="space-y-4">
              <label className="block">
                <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">E-mail</span>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(0_0%_63.9%)]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nome@email.com"
                    className={`${inputCls} pl-9`}
                  />
                </div>
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Convite como</span>
                <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)} className={inputCls}>
                  <option value="user">Usuário (ajustar depois)</option>
                  <option value="admin">Admin do sistema</option>
                </select>
              </label>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setInviteOpen(false)} className="flex-1 py-2.5 rounded-xl border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_10%)] transition-colors min-h-[44px]">
                  Cancelar
                </button>
                <button type="submit" disabled={inviting} className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-60 transition-colors min-h-[44px]">
                  {inviting && <Loader2 className="w-4 h-4 animate-spin" />} Enviar convite
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {linkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setLinkOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-display font-semibold">Vincular e-mail de ponto</h2>
              <button onClick={() => setLinkOpen(false)} className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[hsl(0_0%_63.9%)] mb-4">
              Informe o e-mail já cadastrado no VibePunch. Ele será liberado para bater ponto nas suas lojas e poderá analisar histórico se você ativar abaixo.
            </p>
            <form onSubmit={handleLink} className="space-y-4">
              <label className="block">
                <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">E-mail do funcionário / quiosque</span>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(0_0%_63.9%)]" />
                  <input
                    type="email"
                    required
                    value={linkEmail}
                    onChange={(e) => setLinkEmail(e.target.value)}
                    placeholder="nome@email.com"
                    className={`${inputCls} pl-9`}
                  />
                </div>
              </label>
              <div>
                <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Lojas para liberar o ponto</span>
                {stores.length === 0 ? (
                  <p className="text-[11px] text-[hsl(0_0%_45%)]">Cadastre uma loja antes de vincular e-mails.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-1.5 max-h-44 overflow-y-auto pr-1">
                    {stores.map((s) => {
                      const on = linkStores.includes(s.id);
                      return (
                        <button
                          type="button"
                          key={s.id}
                          onClick={() => setLinkStores((prev) => (on ? prev.filter((id) => id !== s.id) : [...prev, s.id]))}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm transition-colors min-h-[44px] ${on ? "bg-indigo-500/15 text-indigo-200 border border-indigo-500/30" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"}`}
                        >
                          {s.name}
                          <span className={`w-4 h-4 rounded flex items-center justify-center text-[10px] ${on ? "bg-indigo-500 text-white" : "border border-[hsl(0_0%_20%)]"}`}>{on ? "✓" : ""}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setLinkOpen(false)} className="flex-1 py-2.5 rounded-xl border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_10%)] transition-colors min-h-[44px]">
                  Cancelar
                </button>
                <button type="submit" disabled={linking || linkStores.length === 0} className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-60 transition-colors min-h-[44px]">
                  {linking && <Loader2 className="w-4 h-4 animate-spin" />} Vincular
                </button>
              </div>
              <p className="text-[11px] text-[hsl(0_0%_45%)]">Se o e-mail ainda não tem conta, peça para a pessoa se cadastrar no app ou solicite um convite do admin.</p>
            </form>
          </div>
        </div>
      )}

      {assignOpen && assignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setAssignOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="text-lg font-display font-semibold">{assignTarget.account_type === "manager" || assignTarget.role === "admin" ? "Lojas do usuário" : "Lojas do ponto"}</h2>
                <p className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">{assignTarget.email}</p>
              </div>
              <button onClick={() => setAssignOpen(false)} className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[hsl(0_0%_63.9%)] mb-4">{assignTarget.account_type === "manager" || assignTarget.role === "admin" ? "Selecione as lojas que este usuário acessa e recebe avisos no Telegram. Ele verá funcionários, escalas e pontos apenas das lojas selecionadas." : "Selecione em quais lojas este e-mail pode bater ponto. Apenas suas lojas aparecem na lista."}</p>
            <form onSubmit={handleAssign} className="space-y-4">
              <div>
                {(() => {
                  const visibleStores = isAdmin ? stores : stores.filter((s) => myStoreIds.includes(s.id));
                  if (visibleStores.length === 0) return <p className="text-[11px] text-[hsl(0_0%_45%)]">{isAdmin ? "Nenhuma loja cadastrada no sistema." : "Você não tem lojas cadastradas."}</p>;
                  return (
                    <div className="grid grid-cols-1 gap-1.5 max-h-64 overflow-y-auto pr-1">
                      {visibleStores.map((s) => {
                        const on = assignStores.includes(s.id);
                        return (
                          <button
                            type="button"
                            key={s.id}
                            onClick={() => setAssignStores((prev) => (on ? prev.filter((id) => id !== s.id) : [...prev, s.id]))}
                            className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm transition-colors min-h-[44px] ${on ? "bg-indigo-500/15 text-indigo-200 border border-indigo-500/30" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"}`}
                          >
                            <span className="truncate">{s.code ? `${s.code} — ` : ""}{s.name}</span>
                            <span className={`w-4 h-4 rounded flex items-center justify-center text-[10px] shrink-0 ${on ? "bg-indigo-500 text-white" : "border border-[hsl(0_0%_20%)]"}`}>{on ? "✓" : ""}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setAssignOpen(false)} className="flex-1 py-2.5 rounded-xl border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_10%)] transition-colors min-h-[44px]">
                  Cancelar
                </button>
                <button type="submit" disabled={assigning} className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-60 transition-colors min-h-[44px]">
                  {assigning && <Loader2 className="w-4 h-4 animate-spin" />} Salvar lojas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}