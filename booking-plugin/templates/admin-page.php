<!DOCTYPE html>

<html>

<head>

  <?php wp_head(); ?>

</head>



<body style="margin:0;">



<div id="spa-root">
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
      <p class="login-muted">Loading admin portal...</p>
      <noscript>
        <p class="login-error">JavaScript is required to use this admin portal.</p>
      </noscript>
    </section>
  </main>
</div>



<?php wp_footer(); ?>

</body>

</html>
