import { getApiHeaders } from "./api-runtime.js";
import { refreshSession, storedSession } from "./session-service.js";

export async function authenticatedFetch(url, options = {}) {
  const session = storedSession();
  const headers = await getApiHeaders(options.headers);
  const response = await fetch(url, { ...options, headers });

  // Admin routes reject an invalid bearer token before running the action.
  if (response.status !== 401 || !session?.refresh_token ||
      headers.Authorization !== `Bearer ${session.access_token}`) {
    return response;
  }

  const refreshed = await refreshSession(session);
  if (!refreshed || storedSession()?.refresh_token !== refreshed.refresh_token) {
    return response;
  }

  return fetch(url, {
    ...options,
    headers: { ...headers, Authorization: `Bearer ${refreshed.access_token}` }
  });
}
