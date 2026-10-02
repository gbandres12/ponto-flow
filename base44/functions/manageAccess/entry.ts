import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Mantém member_ids das lojas alinhado com store_ids do usuário (base do acesso às lojas).
async function syncMembers(base44, userId, storeIds) {
  const stores = await base44.asServiceRole.entities.Store.list('-created_date', 500);
  for (const s of stores) {
    const has = (s.member_ids || []).includes(userId);
    const should = storeIds.includes(s.id);
    if (has === should) continue;
    const next = should ? [...(s.member_ids || []), userId] : (s.member_ids || []).filter((id) => id !== userId);
    await base44.asServiceRole.entities.Store.update(s.id, { member_ids: next });
  }
}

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
    if (body.action === 'link' && myStoreIds.length === 0) {
      return Response.json({ error: 'Cadastre uma loja antes de vincular e-mails.' }, { status: 400 });
    }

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
      const { target_id, can_view_history, account_type, role, store_ids } = body;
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
        if (Array.isArray(store_ids)) patch.store_ids = store_ids;
      } else if (Array.isArray(store_ids)) {
        // Gerente so pode tocar lojas que ja possui; preserva as demais
        const keep = (target.store_ids || []).filter((id) => !myStoreIds.includes(id));
        const mine = store_ids.filter((id) => myStoreIds.includes(id));
        patch.store_ids = Array.from(new Set([...keep, ...mine]));
      }
      if (Object.keys(patch).length === 0) return Response.json({ error: 'Nada para atualizar' }, { status: 400 });
      await base44.asServiceRole.entities.User.update(target_id, patch);
      if (patch.store_ids) await syncMembers(base44, target_id, patch.store_ids);
      return Response.json({ ok: true });
    }

    if (body.action === 'link') {
      const { email, store_ids } = body;
      if (!email) return Response.json({ error: 'email obrigatorio' }, { status: 400 });
      const addIds = Array.isArray(store_ids) && store_ids.length
        ? store_ids.filter((id) => myStoreIds.includes(id))
        : myStoreIds;
      if (addIds.length === 0) return Response.json({ error: 'Selecione ao menos uma loja.' }, { status: 400 });
      const all = await base44.asServiceRole.entities.User.list('-created_date', 200);
      const target = all.find((u) => (u.email || '').toLowerCase() === String(email).toLowerCase());
      if (!target) return Response.json({ error: 'E-mail ainda nao cadastrado. Solicite o cadastro/convite antes de vincular.' }, { status: 404 });
      if (target.role === 'admin') return Response.json({ error: 'Nao e possivel vincular um admin.' }, { status: 400 });
      if (target.account_type === 'manager') return Response.json({ error: 'Nao e possivel vincular outro gerente.' }, { status: 400 });
      const existing = target.store_ids || [];
      const nextIds = Array.from(new Set([...existing, ...addIds]));
      await base44.asServiceRole.entities.User.update(target.id, { store_ids: nextIds, account_type: target.account_type || 'employee' });
      await syncMembers(base44, target.id, nextIds);
      return Response.json({ ok: true, user: { id: target.id, email: target.email, store_ids: nextIds } });
    }

    if (body.action === 'unlink') {
      const { target_id } = body;
      if (!target_id) return Response.json({ error: 'target_id obrigatorio' }, { status: 400 });
      const target = await base44.asServiceRole.entities.User.get(target_id);
      if (!target) return Response.json({ error: 'Usuario nao encontrado' }, { status: 404 });
      const overlap = (target.store_ids || []).some((id) => myStoreIds.includes(id));
      if (!overlap) return Response.json({ error: 'Sem permissao sobre este usuario' }, { status: 403 });
      const nextIds = (target.store_ids || []).filter((id) => !myStoreIds.includes(id));
      await base44.asServiceRole.entities.User.update(target_id, { store_ids: nextIds });
      await syncMembers(base44, target_id, nextIds);
      return Response.json({ ok: true });
    }

    if (body.action === 'whoami') {
      return Response.json({
        dataKeys: user.data ? Object.keys(user.data) : null,
        dataStoreIds: user.data?.store_ids,
        topStoreIds: user.store_ids,
        dataAccountType: user.data?.account_type,
        topAccountType: user.account_type,
        role: user.role,
        email: user.email,
      });
    }

    if (body.action === 'syncAll' && isAdmin) {
      const users = await base44.asServiceRole.entities.User.list('-created_date', 500);
      const stores = await base44.asServiceRole.entities.Store.list('-created_date', 500);
      for (const s of stores) {
        const ids = users.filter((u) => (u.store_ids || []).includes(s.id)).map((u) => u.id);
        await base44.asServiceRole.entities.Store.update(s.id, { member_ids: ids });
      }
      return Response.json({ ok: true, stores: stores.length });
    }

    return Response.json({ error: 'Acao invalida' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message || 'Erro interno' }, { status: 500 });
  }
}