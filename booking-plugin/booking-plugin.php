<?php
/**
 * Plugin Name: Spa SaaS Booking Admin
 */

if (!defined('ABSPATH')) exit;

define('SPA_BOOKING_ADMIN_REWRITE_VERSION', '2026-09-21-auth-reset-routes');

/**
 * START HERE (server side):
 * - This file wires the `/spa-admin` route and enqueues frontend assets.
 * - Frontend entry is `assets/src/main.js` (built by Vite into `assets/dist`).
 * - If `assets/dist/.vite/manifest.json` is missing, legacy assets are loaded as fallback.
 */

function spa_booking_admin_template_path() {
    $preferred_template = plugin_dir_path(__FILE__) . 'templates/admin-page.php';
    if (file_exists($preferred_template)) {
        return $preferred_template;
    }

    return plugin_dir_path(__FILE__) . 'templates/admin_template.php';
}

function spa_booking_frontend_config_scripts() {
    $base_path = plugin_dir_path(__FILE__);
    $plugin_config = [
        'assetsSrcUrl' => plugin_dir_url(__FILE__) . 'assets/src/',
        'assetVersion' => file_exists($base_path . 'assets/src/main.js') ? filemtime($base_path . 'assets/src/main.js') : time(),
    ];
    $api_config = [
        'baseUrl' => '',
        'salonId' => '',
        'authToken' => '',
    ];

    if (defined('SPA_API_BASE_URL')) {
        $api_config['baseUrl'] = SPA_API_BASE_URL;
    } else {
        $api_config['baseUrl'] = getenv('SPA_API_BASE_URL') ?: 'https://bookings-3mtq.onrender.com/api';
    }

    if (defined('SPA_SALON_ID')) {
        $api_config['salonId'] = SPA_SALON_ID;
    } else {
        $api_config['salonId'] = getenv('SPA_SALON_ID') ?: '62ed5632-2644-4a52-ab1b-3e094796435e';
    }

    if (defined('SPA_AUTH_TOKEN')) {
        $api_config['authToken'] = SPA_AUTH_TOKEN;
    } else {
        $api_config['authToken'] = getenv('SPA_AUTH_TOKEN') ?: '';
    }

    return 'window.SPA_PLUGIN_CONFIG = ' . wp_json_encode($plugin_config) . ";\n"
        . 'window.SPA_API_CONFIG = ' . wp_json_encode($api_config) . ';';
}

add_action('init', function () {
    add_rewrite_tag('%spa_admin%', '1');
    add_rewrite_rule('^spa-admin(?:/.*)?$', 'index.php?spa_admin=1', 'top');

    if (get_option('spa_booking_admin_rewrite_version') !== SPA_BOOKING_ADMIN_REWRITE_VERSION) {
        flush_rewrite_rules(false);
        update_option('spa_booking_admin_rewrite_version', SPA_BOOKING_ADMIN_REWRITE_VERSION);
    }
});

add_filter('query_vars', function ($vars) {
    $vars[] = 'spa_admin';
    return $vars;
});

register_activation_hook(__FILE__, function () {
    add_rewrite_tag('%spa_admin%', '1');
    add_rewrite_rule('^spa-admin(?:/.*)?$', 'index.php?spa_admin=1', 'top');
    flush_rewrite_rules();
});

register_deactivation_hook(__FILE__, function () {
    flush_rewrite_rules();
});

add_filter('template_include', function ($template) {
    if ((int) get_query_var('spa_admin') !== 1) {
        return $template;
    }

    $plugin_template = spa_booking_admin_template_path();
    return file_exists($plugin_template) ? $plugin_template : $template;
});

add_action('wp_head', function () {
    if ((int) get_query_var('spa_admin') !== 1) {
        return;
    }

    echo '<script>' . spa_booking_frontend_config_scripts() . '</script>';
}, 1);

add_action('wp_enqueue_scripts', function () {

    if (get_query_var('spa_admin') != 1) return;

    $base_path = plugin_dir_path(__FILE__);
    $base_url = plugin_dir_url(__FILE__);

    $asset_ver = function ($relative_path) use ($base_path) {
        $full_path = $base_path . $relative_path;
        return file_exists($full_path) ? filemtime($full_path) : null;
    };
    // FullCalendar CSS
    wp_enqueue_style(
        'spa-fc-css',
        $base_url . 'assets/fullcalendar/main.css',
        [],
        $asset_ver('assets/fullcalendar/main.css')
    );

    // FullCalendar JS
    wp_enqueue_script(
        'spa-fc-js',
        $base_url . 'assets/fullcalendar/main.js',
        [],
        $asset_ver('assets/fullcalendar/main.js'),
        true
    );

    // FullCalendar global build (if present)
    wp_enqueue_script(
        'spa-fc-dist-js',
        $base_url . 'assets/fullcalendar/dist/index.global.js',
        [],
        $asset_ver('assets/fullcalendar/dist/index.global.js'),
        true
    );

    // App CSS (serve directly from source)
    wp_enqueue_style(
        'spa-app-css',
        $base_url . 'assets/app.css',
        ['spa-fc-css'],
        $asset_ver('assets/app.css')
    );

    // Register and enqueue the source module entry (ES module). This allows
    // updating `assets/src/` directly via FTP/FileZilla without running a build.
    wp_register_script(
        'spa-src-module',
        $base_url . 'assets/src/main.js',
        ['spa-fc-dist-js'],
        $asset_ver('assets/src/main.js'),
        true
    );

    add_filter('script_loader_tag', function ($tag, $handle, $src) {
        if ($handle === 'spa-src-module') {
            return '<script defer src="' . esc_url($src) . '"></script>';
        }
        return $tag;
    }, 10, 3);

    wp_enqueue_script('spa-src-module');

});

// add_action('rest_api_init', function () {

  // register_rest_route('spa/v1', '/settings', [
    // 'methods' => 'GET',
    // 'callback' => function () {
      // return get_option('spa_settings', []);
    // }
  // ]);

  // register_rest_route('spa/v1', '/settings', [
    // 'methods' => 'POST',
    // 'callback' => function ($req) {
      // update_option('spa_settings', $req->get_json_params());
      // return ['success' => true];
    // }
  // ]);

// });
