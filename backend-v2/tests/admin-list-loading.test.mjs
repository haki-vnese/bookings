import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

// Exercise the real Supabase query builder without connecting to a live project.
Object.assign(process.env, {
  SUPABASE_URL: 'http://127.0.0.1:1',
  SUPABASE_KEY: 'admin-list-test-placeholder',
  DOTENV_CONFIG_QUIET: 'true'
});

const requests = [];
const salon = { id: 'salon-a', company_id: 'company-a', name: 'Salon A' };
const user = { id: 'user-a', full_name: 'An Nguyễn', email: 'an@example.test', status: 'active' };
const membership = { id: 'membership-a', user_id: user.id, salon_id: salon.id, role: 'staff' };
const staff = { id: 'staff-a', user_id: user.id, salon_id: salon.id, display_name: 'An' };
const assignment = { id: 'assignment-a', staff_id: staff.id, salon_id: salon.id, active: true };
const fixtures = {
  users: [user],
  user_memberships: [membership],
  user_membership_history: [{ id: 'history-a', user_id: user.id, to_salon_id: salon.id }],
  staff: [staff],
  staff_salon_assignments: [assignment],
  salons: [salon]
};

globalThis.fetch = async (input, init) => {
  const url = new URL(input);
  assert.equal(url.origin, process.env.SUPABASE_URL);
  const table = url.pathname.split('/').at(-1);
  const params = url.searchParams;
  requests.push({ table, params, method: init.method });
  assert.equal(init.method, 'GET');
  assert.ok(table in fixtures, 'Unexpected table ' + table);

  const rows = fixtures[table].filter((row) => {
    for (const [key, value] of params) {
      if (value.startsWith('eq.') && String(row[key]) !== value.slice(3)) return false;
      if (value.startsWith('in.(') && !key.includes('.') &&
          !value.slice(4, -1).split(',').includes(String(row[key]))) return false;
    }
    return true;
  });
  const objectResult = new Headers(init.headers).get('accept') === 'application/vnd.pgrst.object+json';
  return Response.json(objectResult ? rows[0] ?? null : rows);
};

const { getAllStaff, getStaffById, createStaff, updateStaff } = await import('../src/controllers/staffController.js');
const { getAllUsers, getUserById, lookupUsers } = await import('../src/controllers/usersController.js');
const { assertLinkableUser } = await import('../src/utils/userScope.js');

const companyAdmin = {
  effectiveRole: 'company_admin',
  companyIds: [salon.company_id],
  salonIds: [salon.id]
};

function request(overrides = {}) {
  return { query: {}, params: {}, header() {}, access: companyAdmin, ...overrides };
}

async function invoke(controller, req) {
  let payload;
  await controller(req, { json(data) { payload = data; } });
  return payload;
}

beforeEach(() => { requests.length = 0; });

test('light Staff lists keep the current link and skip assignment history', async (t) => {
  const full = await invoke(getAllStaff, request());
  const fullCalls = requests.length;
  assert.equal(full[0].assignmentHistory.length, 1);
  requests.length = 0;

  const light = await invoke(getAllStaff, request({ query: { includeHistory: 'false' } }));
  assert.deepEqual(light, [{ ...full[0], assignmentHistory: [] }]);
  assert.equal(requests.filter(({ table }) => table === 'staff_salon_assignments').length, 1);
  assert.equal(fullCalls - requests.length, 2);
  assert.ok(Buffer.byteLength(JSON.stringify(light)) < Buffer.byteLength(JSON.stringify(full)));
  t.diagnostic(`Staff controller: ${fullCalls} → ${requests.length} queries, ${Buffer.byteLength(JSON.stringify(full))} → ${Buffer.byteLength(JSON.stringify(light))} response bytes on this fixture`);
});

test('Staff edit can load history for the selected salon', async () => {
  const detail = await invoke(getStaffById, request({ params: { id: staff.id }, query: { salonId: salon.id } }));
  assert.equal(detail.assignmentHistory[0].salonName, salon.name);
  assert.ok(requests.some(({ table, params }) =>
    table === 'staff_salon_assignments' && params.get('salon_id') === 'in.(' + salon.id + ')'
  ));
});

test('light Users lists skip history, and detail queries memberships by user ID', async (t) => {
  const full = await invoke(getAllUsers, request());
  const fullCalls = requests.length;
  assert.equal(full[0].membershipHistory.length, 1);
  requests.length = 0;

  const light = await invoke(getAllUsers, request({ query: { includeHistory: 'false' } }));
  assert.deepEqual(light, [{ ...full[0], membershipHistory: [] }]);
  assert.equal(fullCalls - requests.length, 1);
  assert.ok(Buffer.byteLength(JSON.stringify(light)) < Buffer.byteLength(JSON.stringify(full)));
  assert.ok(!requests.some(({ table }) => table === 'user_membership_history'));
  t.diagnostic(`Users controller: ${fullCalls} → ${requests.length} queries, ${Buffer.byteLength(JSON.stringify(full))} → ${Buffer.byteLength(JSON.stringify(light))} response bytes on this fixture`);
  requests.length = 0;

  const detail = await invoke(getUserById, request({ params: { id: user.id } }));
  assert.equal(detail.membershipHistory.length, 1);
  const membershipRequests = requests.filter(({ table }) => table === 'user_memberships');
  assert.ok(membershipRequests.length > 0);
  assert.ok(membershipRequests.every(({ params }) => params.get('user_id') === 'eq.' + user.id));
});

test('lookup keeps the role scope, treats search punctuation literally, and requests at most 20 users', async () => {
  const result = await invoke(lookupUsers, request({ query: { q: '  An ("a.b")  ' } }));
  assert.deepEqual(result, [{ id: user.id, fullName: user.full_name, email: user.email }]);
  const [{ params }] = requests;
  assert.match(params.get('select'), /user_memberships!inner/);
  assert.equal(params.get('user_memberships.role'), 'in.(salon_admin,user,staff)');
  assert.equal(params.get('user_memberships.or'), '(company_id.in.(company-a),salon_id.in.(salon-a))');
  assert.equal(params.get('or'), String.raw`(full_name.imatch."An \\(\"a\\.b\"\\)",email.imatch."An \\(\"a\\.b\"\\)")`);
  assert.equal(params.get('limit'), '20');
  assert.equal(params.get('order'), 'full_name.asc,id.asc');

  const salonAdmin = { effectiveRole: 'salon_admin', salonIds: [salon.id] };
  await invoke(lookupUsers, request({ access: salonAdmin, query: { q: 'An' } }));
  assert.equal(requests[1].params.get('user_memberships.salon_id'), 'in.(salon-a)');
  assert.equal(requests[1].params.get('user_memberships.role'), 'in.(user,staff)');

  await invoke(lookupUsers, request({ access: { isSuperAdmin: true }, query: { q: 'An' } }));
  assert.equal(requests[2].params.get('select'), 'id,full_name,email');
  assert.deepEqual(await invoke(lookupUsers, request({ query: { q: 'x' } })), []);
  assert.deepEqual(await invoke(lookupUsers, request({ access: { effectiveRole: 'salon_admin' }, query: { q: 'An' } })), []);
  assert.equal(requests.length, 3);
});

test('creating and updating Staff reject a forbidden link before any write', async () => {
  await assertLinkableUser(request(), user.id);
  const req = request({
    params: { id: staff.id },
    body: { salonId: salon.id, userId: 'other-user', displayName: 'New', email: 'new@example.test', phone: '5550100' }
  });
  await assert.rejects(createStaff(req, {}), { status: 403 });
  await assert.rejects(updateStaff(req, {}), { status: 403 });
  assert.equal(requests.filter(({ table, params }) => table === 'users' && params.get('id') === 'eq.other-user').length, 2);
});
