import { getApiRoot } from "./api-runtime.js";
import { authenticatedFetch } from "./authenticated-fetch.js";

async function request(path = "", options = {}) {
  const response = await authenticatedFetch(`${getApiRoot()}/users${path}`, options);

  if (!response.ok) {
    let message = `Request failed: ${response.status}`;
    try {
      const error = await response.json();
      message = error?.message || error?.error || message;
    } catch (_) {
    }
    throw new Error(message);
  }

  if (response.status === 204) return null;
  return response.json();
}

function toViewUser(user) {
  const membership = user.membership || {};
  return {
    id: user.id,
    fullName: user.fullName || "",
    email: user.email || "",
    phone: user.phone || "",
    status: user.status || "active",
    membershipId: membership.id || "",
    role: membership.role || "user",
    companyId: membership.companyId || "",
    companyName: membership.companyName || "",
    salonId: membership.salonId || "",
    salonName: membership.salonName || "",
    memberships: Array.isArray(user.memberships) ? user.memberships : [],
    membershipHistory: Array.isArray(user.membershipHistory) ? user.membershipHistory : [],
    createdAt: user.createdAt || "",
    updatedAt: user.updatedAt || ""
  };
}

export async function fetchUsers({ includeHistory = true } = {}) {
  const data = await request(includeHistory ? "/" : "/?includeHistory=false");
  return Array.isArray(data) ? data.map(toViewUser) : [];
}

export async function fetchUser(id, { signal } = {}) {
  return toViewUser(await request(`/${encodeURIComponent(id)}`, { signal }));
}

export async function lookupUsers(term, { signal } = {}) {
  return request(`/lookup?${new URLSearchParams({ q: term })}`, { signal });
}

export async function createUser(input) {
  const created = await request("/", {
    method: "POST",
    body: JSON.stringify(input)
  });

  return toViewUser(created);
}

export async function updateUser(id, patch) {
  const updated = await request(`/${id}`, {
    method: "PUT",
    body: JSON.stringify(patch)
  });

  return toViewUser(updated);
}

export async function deleteUser(id) {
  return request(`/${id}`, { method: "DELETE" });
}
