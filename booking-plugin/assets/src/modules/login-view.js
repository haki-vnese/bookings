function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function renderLoading(message = "Loading admin portal...") {
  const root = document.getElementById("spa-root");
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

export function renderLogin({ message = "", onSubmit, onForgotPassword } = {}) {
  const root = document.getElementById("spa-root");
  if (!root) {
    return;
  }

  root.innerHTML = `
    <main class="login-screen">
      <section class="login-panel" aria-labelledby="login-title">
        <div class="login-brand">
          <img src="https://v-spa.ca/wp-content/uploads/2026/04/Logoss-100x100-1.png" alt="Spa logo">
          <div>
            <p>Admin Portal</p>
            <h1 id="login-title">Spa Booking System</h1>
          </div>
        </div>
        <form class="login-form">
          <label class="login-field">
            <span>Email</span>
            <input class="login-input" type="email" name="email" autocomplete="email" required>
          </label>
          <label class="login-field">
            <span>Password</span>
            <input class="login-input" type="password" name="password" autocomplete="current-password" required>
          </label>
          <p class="login-error" ${message ? "" : "hidden"}>${escapeHtml(message)}</p>
          <button class="login-submit" type="submit">Sign in</button>
          <button class="login-link" type="button">Forgot password?</button>
        </form>
      </section>
    </main>
  `;

  const form = root.querySelector(".login-form");
  const button = root.querySelector(".login-submit");
  const forgotButton = root.querySelector(".login-link");
  const errorElement = root.querySelector(".login-error");

  function setError(errorMessage) {
    if (!errorElement) {
      return;
    }

    errorElement.hidden = !errorMessage;
    errorElement.textContent = errorMessage || "";
  }

  function setBusy(isBusy) {
    if (!button) {
      return;
    }

    button.disabled = isBusy;
    button.textContent = isBusy ? "Signing in..." : "Sign in";
  }

  form?.addEventListener("submit", async function (event) {
    event.preventDefault();

    const formData = new FormData(form);
    const email = String(formData.get("email") || "").trim();
    const password = String(formData.get("password") || "");

    if (!email || !password) {
      setError("Enter your email and password.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      await onSubmit?.({ email, password });
    } catch (error) {
      setError(error?.message || "Unable to sign in.");
      setBusy(false);
    }
  });

  forgotButton?.addEventListener("click", function () {
    onForgotPassword?.();
  });
}

export function renderForgotPassword({ message = "", onSubmit, onBackToLogin } = {}) {
  const root = document.getElementById("spa-root");
  if (!root) {
    return;
  }

  root.innerHTML = `
    <main class="login-screen">
      <section class="login-panel" aria-labelledby="forgot-password-title">
        <div class="login-brand">
          <img src="https://v-spa.ca/wp-content/uploads/2026/04/Logoss-100x100-1.png" alt="Spa logo">
          <div>
            <p>Admin Portal</p>
            <h1 id="forgot-password-title">Reset Password</h1>
          </div>
        </div>
        <form class="login-form">
          <label class="login-field">
            <span>Email</span>
            <input class="login-input" type="email" name="email" autocomplete="email" required>
          </label>
          <p class="login-error" ${message ? "" : "hidden"}>${escapeHtml(message)}</p>
          <button class="login-submit" type="submit">Send reset link</button>
          <button class="login-link" type="button">Back to sign in</button>
        </form>
      </section>
    </main>
  `;

  const form = root.querySelector(".login-form");
  const button = root.querySelector(".login-submit");
  const backButton = root.querySelector(".login-link");
  const errorElement = root.querySelector(".login-error");

  function setMessage(nextMessage) {
    if (!errorElement) {
      return;
    }

    errorElement.hidden = !nextMessage;
    errorElement.textContent = nextMessage || "";
  }

  function setBusy(isBusy) {
    if (!button) {
      return;
    }

    button.disabled = isBusy;
    button.textContent = isBusy ? "Sending..." : "Send reset link";
  }

  form?.addEventListener("submit", async function (event) {
    event.preventDefault();

    const formData = new FormData(form);
    const email = String(formData.get("email") || "").trim();

    if (!email) {
      setMessage("Enter your email.");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const result = await onSubmit?.({ email });
      setMessage(result?.message || "If that account exists, a reset link has been sent.");
    } catch (error) {
      setMessage(error?.message || "Unable to request password reset.");
    } finally {
      setBusy(false);
    }
  });

  backButton?.addEventListener("click", function () {
    onBackToLogin?.();
  });
}

export function renderResetPassword({ message = "", onSubmit } = {}) {
  const root = document.getElementById("spa-root");
  if (!root) {
    return;
  }

  root.innerHTML = `
    <main class="login-screen">
      <section class="login-panel" aria-labelledby="reset-password-title">
        <div class="login-brand">
          <img src="https://v-spa.ca/wp-content/uploads/2026/04/Logoss-100x100-1.png" alt="Spa logo">
          <div>
            <p>Admin Portal</p>
            <h1 id="reset-password-title">Set Password</h1>
          </div>
        </div>
        <form class="login-form">
          <label class="login-field">
            <span>New password</span>
            <input class="login-input" type="password" name="password" autocomplete="new-password" minlength="8" required>
          </label>
          <label class="login-field">
            <span>Confirm password</span>
            <input class="login-input" type="password" name="confirmPassword" autocomplete="new-password" minlength="8" required>
          </label>
          <p class="login-error" ${message ? "" : "hidden"}>${escapeHtml(message)}</p>
          <button class="login-submit" type="submit">Set password</button>
        </form>
      </section>
    </main>
  `;

  const form = root.querySelector(".login-form");
  const button = root.querySelector(".login-submit");
  const errorElement = root.querySelector(".login-error");

  function setError(errorMessage) {
    if (!errorElement) {
      return;
    }

    errorElement.hidden = !errorMessage;
    errorElement.textContent = errorMessage || "";
  }

  function setBusy(isBusy) {
    if (!button) {
      return;
    }

    button.disabled = isBusy;
    button.textContent = isBusy ? "Setting password..." : "Set password";
  }

  form?.addEventListener("submit", async function (event) {
    event.preventDefault();

    const formData = new FormData(form);
    const password = String(formData.get("password") || "");
    const confirmPassword = String(formData.get("confirmPassword") || "");

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      await onSubmit?.({ password });
    } catch (error) {
      setError(error?.message || "Unable to set password.");
      setBusy(false);
    }
  });
}
