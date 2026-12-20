import supabase from '../db/supabase.js';
import ApiError from './ApiError.js';

const VISIBLE_ROLES = {
  company_admin: ['salon_admin', 'user', 'staff'],
  salon_admin: ['user', 'staff']
};

export function userMembershipScope(req) {
  return {
    roles: VISIBLE_ROLES[req.access.effectiveRole] || [],
    companyIds: req.access.companyIds || [],
    salonIds: req.access.salonIds || []
  };
}

function visibleUsersQuery(req) {
  const fields = 'id, full_name, email';
  if (req.access.isSuperAdmin) return supabase.from('users').select(fields);

  const { roles, companyIds, salonIds } = userMembershipScope(req);
  if (!roles.length || (!companyIds.length && !salonIds.length)) return null;

  const query = supabase
    .from('users')
    .select(fields + ', user_memberships!inner(id)')
    .in('user_memberships.role', roles)
    .limit(1, { referencedTable: 'user_memberships' });

  if (companyIds.length && salonIds.length) {
    return query.or('company_id.in.(' + companyIds.join(',') + '),salon_id.in.(' + salonIds.join(',') + ')', {
      referencedTable: 'user_memberships'
    });
  }
  return companyIds.length
    ? query.in('user_memberships.company_id', companyIds)
    : query.in('user_memberships.salon_id', salonIds);
}

export async function findVisibleUsers(req, term) {
  const query = visibleUsersQuery(req);
  if (!query) return [];

  // Escape both the PostgreSQL pattern and the quoted PostgREST filter value.
  const literal = term.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
  const pattern = '"' + literal.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  const { data, error } = await query
    .or('full_name.imatch.' + pattern + ',email.imatch.' + pattern)
    .order('full_name', { ascending: true })
    .order('id', { ascending: true })
    .limit(20);

  if (error) throw new ApiError(500, 'Failed to search users', { details: error });
  return (data || []).map((user) => ({ id: user.id, fullName: user.full_name, email: user.email }));
}

export async function assertLinkableUser(req, userId) {
  const query = visibleUsersQuery(req);
  if (query) {
    const { data, error } = await query.eq('id', userId).maybeSingle();
    if (error?.code === '22P02') {
      throw new ApiError(400, 'Invalid linked user ID', { expose: true });
    }
    if (error) throw new ApiError(500, 'Failed to verify the linked user', { details: error });
    if (data) return;
  }
  throw new ApiError(403, 'You do not have permission to link this user', { expose: true });
}
