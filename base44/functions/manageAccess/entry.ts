import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const isAdmin = user.role === 'admin';
    const accountType = user.account_type || (user.data && user.data.account_type);
    const isManager = accountType === 'manager';
    if (!isAdmin && !isManager) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const myStoreIds = user.store_ids || (user.data && user.data.store_ids) || [];
    const body = await req.json().catch(() => ({}));

    if (body.action === 'list') {
      const all = await base44.asServiceRole.entities.User.list('-created_date', 200);
      const scoped = isAdmin
        ? all
        : all.filter((u) => (u.store_ids || []).some((id) => myStoreIds.includes(id)));
      const users = scoped.map((u) => ({
        id: u.id,
        email: u.email,
        full_name: u.full_name,
        role: u.role,
        account_type: u.account_type || null,
        store_ids: u.store_ids || [],
        can_view_history: !!u.can_view_history,
      }));
      return Response.json({ users });
    }

    if (body.action === 'update') {
      const { target_id, can_view_history, account_type, role } = body;
      if (!target_id) return Response.json({ error: 'target_id obrigatorio' }, { status: 400 });
      const target = await base44.asServiceRole.entities.User.get(target_id);
      if (!target) return Response.json({ error: 'Usuario nao encontrado' }, { status: 404 });

      if (!isAdmin) {
        const overlap = (target.store_ids || []).some((id) => myStoreIds.includes(id));
        if (!overlap) return Response.json({ error: 'Sem permissao sobre este usuario' }, { status: 403 });
      }

      const patch = {};
      if (typeof can_view_history === 'boolean') patch.can_view_history = can_view_history;
      if (isAdmin) {
        if (account_type) patch.account_type = account_type;
        if (role) patch.role = role;
      }
      if (Object.keys(patch).length === 0) return Response.json({ error: 'Nada para atualizar' }, { status: 400 });
      await base44.asServiceRole.entities.User.update(target_id, patch);
      return Response.json({ ok: true });
    }

    return Response.json({ error: 'Acao invalida' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message || 'Erro interno' }, { status: 500 });
  }
}