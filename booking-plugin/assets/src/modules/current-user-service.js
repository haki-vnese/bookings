import { getApiRoot } from "./api-runtime.js";
import { authenticatedFetch } from "./authenticated-fetch.js";

function toViewMe(data) {
  return {
    user: data.user || null,
    effectiveRole: data.effectiveRole || "",
    permissions: data.permissions || {},
    memberships: Array.isArray(data.memberships) ? data.memberships : [],
    scope: {
      companyIds: data.scope?.companyIds || null,
      salonIds: data.scope?.salonIds || null,
      companies: Array.isArray(data.scope?.companies) ? data.scope.companies : [],
      salons: Array.isArray(data.scope?.salons) ? data.scope.salons : []
    }
  };
}

export async function fetchCurrentUserContext() {
  const response = await authenticatedFetch(`${getApiRoot()}/me`);

  if (!response.ok) {
    let message = `Request failed: ${response.status}`;
    try {
      const error = await response.json();
      message = error?.message || error?.error || message;
    } catch (_) {
    }
    throw new Error(message);
  }

  return toViewMe(await response.json());
}
