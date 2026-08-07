import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { ShieldCheck, UserCog, Briefcase, Mail, Loader2, Plus, X, Crown, ArrowUpDown } from "lucide-react";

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
  { key: "employee", label: "Funcionários", icon: Briefcase, color: "emerald", desc: "Batem ponto via QR Code e acompanham o banco de horas." },
];

const colorMap = {
  violet: { ring: "from-violet-500/20 to-violet-500/5", icon: "text-violet-400", chip: "bg-violet-500/10 text-violet-300" },
  indigo: { ring: "from-indigo-500/20 to-indigo-500/5", icon: "text-indigo-400", chip: "bg-indigo-500/10 text-indigo-300" },
  emerald: { ring: "from-emerald-500/20 to-emerald-500/5", icon: "text-emerald-400", chip: "bg-emerald-500/10 text-emerald-300" },
};

export default function AccessControl() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("user");
  const [inviting, setInviting] = useState(false);
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);

  async function load() {
    setLoading(true);
    try {
      setUsers(await base44.entities.User.list("-created_date", 200));
    } catch {}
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
      setMsg({ ok: false, text: err.message || "Falha ao enviar convite." });
    }
    setInviting(false);
  }

  async function changeRole(u, accountType) {
    setBusy(u.id);
    setMsg(null);
    try {
      await base44.entities.User.update(u.id, { account_type: accountType, role: "user" });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: err.message || "Falha ao alterar o acesso." });
    }
    setBusy(null);
  }

  async function toggleAdmin(u) {
    setBusy(u.id);
    setMsg(null);
    try {
      const newRole = u.role === "admin" ? "user" : "admin";
      await base44.entities.User.update(u.id, { role: newRole });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: err.message || "Falha ao alterar o acesso." });
    }
    setBusy(null);
  }

  const grouped = {
    admin: users.filter((u) => classify(u) === "admin"),
    manager: users.filter((u) => classify(u) === "manager"),
    employee: users.filter((u) => classify(u) === "employee"),
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Organização de Acessos</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Gerencie quem é admin, gerente de loja ou funcionário.</p>
        </div>
        <button
          onClick={() => setInviteOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors min-h-[44px]"
        >
          <Plus className="w-4 h-4" /> Convidar
        </button>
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
          {GROUPS.map((g) => {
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
                  <p className="text-xs text-[hsl(0_0%_45%)] px-1">Nenhum usuário neste grupo.</p>
                ) : (
                  <div className="space-y-2">
                    {list.map((u) => {
                      const isMe = u.id === user?.id;
                      return (
                        <div key={u.id} className="flex items-center justify-between gap-3 rounded-xl border border-[hsl(0_0%_10%)] bg-[hsl(0_0%_5%)] px-3 py-2.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500/20 to-violet-500/10 flex items-center justify-center text-xs font-semibold text-indigo-300 shrink-0">
                              {(u.full_name || u.email || "?").slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-medium truncate flex items-center gap-1.5">
                                {u.full_name || u.email}
                                {isMe && <span className="text-[10px] text-[hsl(0_0%_63.9%)]">(você)</span>}
                                {u.role === "admin" && <Crown className="w-3 h-3 text-violet-400" />}
                              </div>
                              <div className="text-[11px] text-[hsl(0_0%_63.9%)] truncate">{u.email}</div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {busy === u.id && <Loader2 className="w-4 h-4 animate-spin text-[hsl(0_0%_63.9%)]" />}
                            {!isMe && g.key !== "admin" && (
                              <button
                                onClick={() => toggleAdmin(u)}
                                title="Tornar admin do sistema"
                                className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] hover:text-violet-300 px-2.5 py-2 rounded-lg hover:bg-violet-500/10 transition-colors min-h-[40px]"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" /> Admin
                              </button>
                            )}
                            {!isMe && g.key !== "manager" && (
                              <button
                                onClick={() => changeRole(u, "manager")}
                                title="Promover a gerente de loja"
                                className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] hover:text-indigo-300 px-2.5 py-2 rounded-lg hover:bg-indigo-500/10 transition-colors min-h-[40px]"
                              >
                                <UserCog className="w-3.5 h-3.5" /> Gerente
                              </button>
                            )}
                            {!isMe && g.key !== "employee" && (
                              <button
                                onClick={() => changeRole(u, "employee")}
                                title="Definir como funcionário"
                                className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] hover:text-emerald-300 px-2.5 py-2 rounded-lg hover:bg-emerald-500/10 transition-colors min-h-[40px]"
                              >
                                <Briefcase className="w-3.5 h-3.5" /> Funcionário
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
    </div>
  );
}