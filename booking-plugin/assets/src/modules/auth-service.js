import { getApiRoot } from "./api-runtime.js";
import { authenticatedFetch } from "./authenticated-fetch.js";

/**
 * Normalize `/api/me` response into a stable frontend shape.
 *
 * Input:
 * - data: raw JSON from backend.
 *
 * Output:
 * - Object with user, effectiveRole, permissions, memberships and scope.
 */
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

/**
 * Load current signed-in context from backend.
 *
 * Input:
 * - None; uses the configured API root and authenticated request helper.
 *
 * Output:
 * - Promise resolving normalized app context.
 *
 * Errors:
 * - Throws if token is missing/invalid/expired or backend returns an error.
 */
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
