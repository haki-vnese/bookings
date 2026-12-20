import { getApiRoot } from "./api-runtime.js";

const STORAGE_KEY = "sb-spa-admin-auth-token";
const pendingRefreshes = new Map();
let sessionQueue = Promise.resolve();

export function storedSession() {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
  } catch (_) {
    return {};
  }
}

function withSessionLock(work) {
  // Refresh rotates the token, so tabs sharing localStorage must take turns.
  if (window.navigator?.locks) return window.navigator.locks.request(STORAGE_KEY, work);

  const result = sessionQueue.then(work);
  sessionQueue = result.catch(() => {});
  return result;
}

export function hasStoredSession() {
  const injectedToken = window.SPA_API_CONFIG?.authToken || "";
  return Boolean(injectedToken || storedSession()?.access_token);
}

export function saveSession(session) {
  if (!session?.access_token) {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch (_) {
  }
}

export function clearSession() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch (_) {
  }
}

function errorMessageFromResponse(data, fallback) {
  return data?.message || data?.error || fallback;
}

export async function loginWithPassword(email, password) {
  const response = await fetch(`${getApiRoot()}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email,
      password
    })
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(errorMessageFromResponse(data, "Login failed."));
  }

  if (!data?.access_token) {
    throw new Error("Login succeeded but no access token was returned.");
  }

  saveSession(data);
  return data;
}

export function refreshSession(previousSession) {
  const previousToken = previousSession.refresh_token;
  const pending = pendingRefreshes.get(previousToken);
  if (pending) return pending;

  const refresh = withSessionLock(async function () {
    const currentSession = storedSession();
    const refreshToken = currentSession?.refresh_token;
    if (!refreshToken) return null;

    if (refreshToken !== previousToken) {
      const sameUser = currentSession.user?.id && currentSession.user.id === previousSession.user?.id;
      return sameUser && currentSession.access_token ? currentSession : null;
    }

    const response = await fetch(`${getApiRoot()}/auth/refresh`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        refresh_token: refreshToken
      })
    });

    const data = await response.json().catch(() => ({}));
    if (storedSession()?.refresh_token !== refreshToken) return null;

    if (response.status === 401 || response.status === 403) {
      clearSession();
      window.dispatchEvent(new Event("spa-session-expired"));
      throw new Error("Your session has expired. Please sign in again.");
    }
    if (!response.ok || !data?.access_token || !data?.refresh_token) {
      throw new Error(errorMessageFromResponse(data, "Unable to refresh your session. Please try again."));
    }

    saveSession(data);
    return data;
  }).finally(function () {
    pendingRefreshes.delete(previousToken);
  });
  pendingRefreshes.set(previousToken, refresh);
  return refresh;
}

export async function requestPasswordReset(email) {
  const response = await fetch(`${getApiRoot()}/auth/request-password-reset`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(errorMessageFromResponse(data, "Unable to request password reset."));
  }

  return data;
}

export async function resetPassword(token, password) {
  const response = await fetch(`${getApiRoot()}/auth/reset-password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      token,
      password
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(errorMessageFromResponse(data, "Unable to set password."));
  }

  return data;
}

export async function logoutSession() {
  const refreshToken = await withSessionLock(function () {
    const token = storedSession()?.refresh_token;
    clearSession();
    return token;
  });

  if (!refreshToken) {
    return;
  }

  try {
    await fetch(`${getApiRoot()}/auth/logout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        refresh_token: refreshToken
      })
    });
  } catch (_) {
  }
}
