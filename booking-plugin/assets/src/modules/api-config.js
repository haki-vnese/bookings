const DEFAULT_API_ROOT = "https://bookings-3mtq.onrender.com/api";
const SPA_AUTH_STORAGE_KEY = "sb-spa-admin-auth-token";

function trimTrailingSlash(value) {
  return String(value || "").replace(/\/+$/, "");
}

function configuredApiBase() {
  const runtimeConfig = window.SPA_API_CONFIG || {};
  return trimTrailingSlash(runtimeConfig.baseUrl);
}

function tokenFromAuthStorage() {
  try {
    const portalSession = JSON.parse(window.localStorage.getItem(SPA_AUTH_STORAGE_KEY) || "{}");
    if (portalSession?.access_token) {
      return portalSession.access_token;
    }

    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!key || !key.startsWith("sb-") || !key.endsWith("-auth-token")) {
        continue;
      }

      const session = JSON.parse(window.localStorage.getItem(key) || "{}");
      if (session?.access_token) {
        return session.access_token;
      }
    }
  } catch (_) {
  }

  return "";
}

export function getApiRoot() {
  const configuredBase = configuredApiBase() || DEFAULT_API_ROOT;

  if (configuredBase.endsWith("/categories")) {
    return configuredBase.slice(0, -"/categories".length);
  }

  return configuredBase;
}

export function getCategoryApiBase() {
  const configuredBase = configuredApiBase();

  if (configuredBase.endsWith("/categories")) {
    return configuredBase;
  }

  return getApiRoot() + "/categories";
}

export function getSalonId() {
  const runtimeConfig = window.SPA_API_CONFIG || {};
  return runtimeConfig.salonId || "";
}

export async function getApiHeaders(extraHeaders = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...extraHeaders
  };
  const runtimeConfig = window.SPA_API_CONFIG || {};
  const token = runtimeConfig.authToken || tokenFromAuthStorage();

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
}
