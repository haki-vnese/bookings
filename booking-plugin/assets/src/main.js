// START HERE (frontend):
// - Classic-safe bootstrap loaded by the WordPress plugin.
// - It avoids static imports so a script-tag/module mismatch cannot leave
//   `#spa-root` blank before the login UI has a chance to render.
(function () {
  const ADMIN_ROOT_PATH = "/spa-admin";
  const DEFAULT_ASSETS_SRC_URL = "/wp-content/plugins/booking-plugin/assets/src/";
  const currentScriptSrc = document.currentScript?.src || new URL(DEFAULT_ASSETS_SRC_URL, window.location.origin).href;
  const assetsSrcUrl = String(
    window.SPA_PLUGIN_CONFIG?.assetsSrcUrl ||
    new URL("./", currentScriptSrc).href
  );

  const boot = {
    clearSession: null,
    fetchCurrentUserContext: null,
    hasStoredSession: null,
    loginWithPassword: null,
    logoutSession: null,
    requestPasswordReset: null,
    resetPassword: null,
    renderLoading: renderFallbackLoading,
    renderForgotPassword: null,
    renderLogin: null,
    renderResetPassword: null
  };

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function spaRoot() {
    const root = document.getElementById("spa-root");
    if (root) {
      return root;
    }

    const legacyRoot = document.getElementById("spa-admin-root");
    if (legacyRoot) {
      legacyRoot.id = "spa-root";
      return legacyRoot;
    }

    const createdRoot = document.createElement("div");
    createdRoot.id = "spa-root";
    document.body.prepend(createdRoot);
    return createdRoot;
  }

  function moduleUrl(relativePath) {
    const url = new URL(relativePath, assetsSrcUrl);
    const assetVersion = window.SPA_PLUGIN_CONFIG?.assetVersion || "";
    if (assetVersion) {
      url.searchParams.set("v", assetVersion);
    }
    return url.href;
  }

  function isResetPasswordPath() {
    const hash = window.location.hash.replace(/^#/, "");
    return window.location.pathname.replace(/\/+$/, "") === ADMIN_ROOT_PATH + "/reset-password" ||
      hash.startsWith("reset-password") ||
      Boolean(resetTokenFromUrl());
  }

  function isForgotPasswordPath() {
    return window.location.pathname.replace(/\/+$/, "") === ADMIN_ROOT_PATH + "/forgot-password";
  }

  function resetTokenFromUrl() {
    const queryToken = new URLSearchParams(window.location.search).get("token") || "";
    if (queryToken) {
      return queryToken;
    }

    const hash = window.location.hash.replace(/^#/, "");
    return new URLSearchParams(hash).get("token") || "";
  }

  function resetToAdminRoot() {
    const currentPath = window.location.pathname !== "/"
      ? window.location.pathname.replace(/\/+$/, "")
      : "/";

    if (currentPath !== ADMIN_ROOT_PATH) {
      window.history.replaceState({ page: "calendar" }, "", ADMIN_ROOT_PATH);
    }
  }

  function renderFallbackLoading(message = "Loading admin portal...") {
    const root = spaRoot();
    if (!root) {
      return;
    }

    root.innerHTML = `
      <main class="login-screen login-screen-loading">
        <section class="login-panel" aria-live="polite">
          <div class="login-brand">
            <img src="https://v-spa.ca/wp-content/uploads/2026/04/Logoss-100x100-1.png" alt="Spa logo">
            <div>
              <p>Admin Portal</p>
              <h1>Spa Booking System</h1>
            </div>
          </div>
          <div class="login-loader" aria-hidden="true"></div>
          <p class="login-muted">${escapeHtml(message)}</p>
        </section>
      </main>
    `;
  }

  function renderFallbackError(error) {
    const root = spaRoot();
    if (!root) {
      return;
    }

    root.innerHTML = `
      <main class="login-screen login-screen-loading">
        <section class="login-panel" aria-live="polite">
          <p class="login-error">${escapeHtml(error?.message || "Failed to load admin portal.")}</p>
        </section>
      </main>
    `;
  }

  function showLoginError(error, fallbackMessage = "Failed to load admin session.") {
    boot.clearSession?.();

    if (boot.renderLogin) {
      renderLoginScreen(error?.message || fallbackMessage);
      return;
    }

    renderFallbackError(error);
  }

  async function loadCoreModules() {
    renderFallbackLoading("Loading login portal...");

    const [
      currentUserService,
      sessionService,
      loginView
    ] = await Promise.all([
      import(moduleUrl("modules/current-user-service.js")),
      import(new URL("modules/session-service.js", assetsSrcUrl).href),
      import(moduleUrl("modules/login-view.js"))
    ]);

    boot.clearSession = sessionService.clearSession;
    boot.fetchCurrentUserContext = currentUserService.fetchCurrentUserContext;
    boot.hasStoredSession = sessionService.hasStoredSession;
    boot.loginWithPassword = sessionService.loginWithPassword;
    boot.logoutSession = sessionService.logoutSession;
    boot.requestPasswordReset = sessionService.requestPasswordReset;
    boot.resetPassword = sessionService.resetPassword;
    boot.renderLoading = loginView.renderLoading;
    boot.renderForgotPassword = loginView.renderForgotPassword;
    boot.renderLogin = loginView.renderLogin;
    boot.renderResetPassword = loginView.renderResetPassword;
  }

  function renderLoginScreen(message = "") {
    resetToAdminRoot();
    boot.renderLogin({
      message,
      onSubmit: handleLoginSubmit,
      onForgotPassword: showForgotPassword
    });
  }

  async function loadAdminApp() {
    boot.renderLoading("Checking admin access...");

    const appContext = await boot.fetchCurrentUserContext();

    if (!appContext.permissions?.canUseAdmin) {
      throw new Error("This account cannot access admin pages.");
    }

    boot.renderLoading("Loading admin workspace...");
    const [
      layoutModule,
      routerModule,
      categoryModule
    ] = await Promise.all([
      import(moduleUrl("modules/layout.js")),
      import(moduleUrl("modules/router.js")),
      import(moduleUrl("modules/category.js"))
    ]);

    window.openCategoryform = categoryModule.openCategoryForm;
    window.closeCategoryform = categoryModule.closeCategoryForm;
    window.SPA_APP_CONTEXT = appContext;
    resetToAdminRoot();
    layoutModule.renderLayout(appContext);
    routerModule.initRouter(appContext);
    bindLogout();
  }

  function bindLogout() {
    document.querySelector("[data-action='spa-logout']")?.addEventListener("click", async function () {
      boot.renderLoading("Signing out...");
      await boot.logoutSession();
      window.SPA_APP_CONTEXT = null;
      renderLoginScreen("You have signed out.");
    });
  }

  window.addEventListener("spa-session-expired", function () {
    if (window.SPA_APP_CONTEXT) {
      window.SPA_APP_CONTEXT = null;
      renderLoginScreen("Your session has expired. Please sign in again.");
    }
  });

  async function handleLoginSubmit({ email, password }) {
    await boot.loginWithPassword(email, password);

    try {
      await loadAdminApp();
    } catch (error) {
      showLoginError(error, "Unable to load admin access.");
    }
  }

  function showForgotPassword() {
    window.history.replaceState({ page: "forgot-password" }, "", ADMIN_ROOT_PATH + "/forgot-password");
    boot.renderForgotPassword({
      onSubmit: handleForgotPasswordSubmit,
      onBackToLogin: function () {
        renderLoginScreen();
      }
    });
  }

  async function handleForgotPasswordSubmit({ email }) {
    return boot.requestPasswordReset(email);
  }

  async function handleResetPasswordSubmit({ password }) {
    const token = resetTokenFromUrl();
    if (!token) {
      throw new Error("Password reset link is missing a token.");
    }

    await boot.resetPassword(token, password);
    boot.clearSession?.();
    renderLoginScreen("Password set. Sign in with your new password.");
  }

  async function start() {
    try {
      await loadCoreModules();

      if (isResetPasswordPath()) {
        boot.clearSession?.();
        boot.renderResetPassword({
          onSubmit: handleResetPasswordSubmit
        });
        return;
      }

      if (isForgotPasswordPath()) {
        boot.clearSession?.();
        showForgotPassword();
        return;
      }

      if (!boot.hasStoredSession()) {
        renderLoginScreen();
        return;
      }

      await loadAdminApp();
    } catch (error) {
      showLoginError(error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
